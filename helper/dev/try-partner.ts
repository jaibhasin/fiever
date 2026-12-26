/**
 * Lets the real model take part in a widget, with the real page in a real browser, and tells what it did.
 *
 *   cd panel && node dev/serve.mjs &
 *   cd helper && node dev/try-partner.ts <folder> <step> <step> ...
 *
 * The folder holds the widget between two runs, so you can look at what the model wrote and then use it:
 *   "say: Make me ..."     a question by voice, in a conversation of its own
 *   "ask: Delete Milk"     the same, but the next step doesn't wait for the answer: you change things meanwhile
 *   "press: Add"           press a button with these words, or "press: 3 of ·" for the third one called so
 *   "type: Milk"           type into the first text field. "type 2: Milk" for the second
 *   "wait"                 until Fiever has done its part
 *   "hide", "show"         as the ✕ and the list in the notch do. Between "press" and "wait", Fiever is still thinking
 *   "restart"              a new helper with only the saved file
 *   "shot: name"           a picture, <folder>/name.png
 *   "code"                 print the program
 *
 * After each step it prints what is in the widget, and each request to the model with its time and its cost.
 * Always GPT-6 Luna. Needs OPENAI_API_KEY in ../.env, and Playwright with Chromium in panel.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { createAbilities } from "../src/abilities/index.ts";
import { createModel } from "../src/models/catalog.ts";
import type { HelperMessage } from "../src/protocol.ts";
import { TurnRunner } from "../src/turn.ts";
import { WidgetKeeper } from "../src/widgets/keeper.ts";
import { WidgetStore } from "../src/widgets/store.ts";

const MODEL = "gpt-6-luna";
/** Dollars for a million tokens (OpenAI's price list, 26 December 2026). `written` is input that is kept for the next time. */
const PRICE = { input: 0.1, cached: 0.01, written: 0.125, output: 0.5 };

const [folder, ...steps] = process.argv.slice(2);
if (!folder || steps.length === 0) throw new Error("Say which folder, and what to do in it. See the top of this file.");
const envFile = new URL("../../.env", import.meta.url);
const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
mkdirSync(folder, { recursive: true });

let answers = "";
/** How often the helper was started. One that is gone hears no answers any more. */
let life = 0;
/** Every request goes through here, to time it and to count what it costs. */
const counting: typeof fetch = async (url, init) => {
  const [start, mine] = [performance.now(), life];
  const response = await fetch(url, init);
  if (mine !== life) return new Promise(() => {});
  if (!response.ok) console.log(`    HTTP ${response.status}: ${(await response.clone().text()).slice(0, 200)}`);
  void response.clone().text().then((text) => {
    const events = text.split("\n").filter((line) => line.startsWith("data: {")).map((line) => JSON.parse(line.slice(6)));
    const usage = events.map((event) => event.response?.usage).filter(Boolean).at(-1) ?? {};
    const cached = usage.input_tokens_details?.cached_tokens ?? 0;
    const written = usage.input_tokens_details?.cache_write_tokens ?? 0;
    const cost = ((usage.input_tokens - cached - written) * PRICE.input + cached * PRICE.cached + written * PRICE.written + usage.output_tokens * PRICE.output) / 1e6;
    const effort = (JSON.parse(String(init?.body)) as { reasoning?: { effort?: string } }).reasoning?.effort;
    console.log(`    request: ${((performance.now() - start) / 1000).toFixed(1)} s, ${usage.input_tokens} in (${cached} cached), ${usage.output_tokens} out, effort ${effort}, $${cost.toFixed(5)}`);
    answers = events.flatMap((event) => (event.type === "response.output_text.delta" ? [event.delta as string] : [])).join("");
    for (const { item } of events.filter((event) => event.type === "response.output_item.done" && event.item?.type === "function_call")) console.log(`      ${item.name} ${item.arguments}`);
    if (answers) console.log(answers.trim().replace(/^/gm, "      | "));
  });
  return response;
};
const model = () => createModel(MODEL, { openai: env.OPENAI_API_KEY }, { fetch: counting });

// ---- the pretend Mac ----

const { chromium } = await import(new URL("../../panel/node_modules/playwright/index.mjs", import.meta.url).href);
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 500, height: 900 }, deviceScaleFactor: 2 });
await page.goto("http://127.0.0.1:5211/widget-desk.html");
page.on("pageerror", (error: Error) => console.log(`    page: ${error.message}`));

/** Messages reach the page one after the other, as in the app. */
let toPage: Promise<unknown> = Promise.resolve();
let words = "";
let said = "";
const send = (message: HelperMessage) => {
  if (message.type === "widget.show") {
    const { name, program, state = null, writing, waiting = null } = message;
    toPage = toPage.then(() => page.evaluate(`desk.show(${JSON.stringify({ name, program, state, writing, waiting })})`)).catch((error: Error) => console.log(`    page: ${error.message}`));
  } else if (message.type === "widget.hide") toPage = toPage.then(() => page.evaluate(`desk.hide(${JSON.stringify(widget()?.name)})`));
  else if (message.type === "turn.failed") console.log(`    failed: ${message.message}`);
};

let keeper: WidgetKeeper;
let runner: TurnRunner;
/** A helper that knows only what is on the disk. */
function start(): void {
  life++;
  keeper = new WidgetKeeper({
    store: new WidgetStore(join(folder!, "widgets")), send,
    partner: { model, say: (_, __, text) => console.log(`    Fiever says: ${text}`), log: (event, ms) => console.log(`    ${event}: ${(ms / 1000).toFixed(1)} s`) },
  });
  runner = new TurnRunner({
    stt: () => ({ open: () => ({ write() {}, finish: async () => words }) }),
    tts: () => ({ service: "Sarvam", async *speak(line: string) { said += `${line} `; yield new Uint8Array(2); } }),
    model, modelService: () => "OpenAI",
    // The groups of the real app, so the model has to open the guide itself when the question doesn't bring it.
    abilities: createAbilities({ gmail: () => undefined } as never).filter(({ name }) => name === "search_mail"),
    photo: async () => undefined, sightPhoto: async () => undefined,
    noteAboutNow: () => "[Today is Saturday, 26 December 2026, 16:10. The user's region is IN.]",
    widgets: keeper, send, log: () => {},
  });
}
const widget = () => keeper.all()[0];
await page.exposeFunction("heard", (_: string, note: { state?: string; asked?: string; retry?: true }) => {
  const id = widget()?.id;
  if (!id) return;
  if (note.state) keeper.changed(id, note.state);
  if (note.asked) console.log(`    it asks Fiever: ${note.asked}`);
  if (note.asked) void keeper.partner!.asked(id, note.asked);
  if (note.retry) void keeper.partner!.retry(id);
});

/** The question by voice that is being answered. */
let speaking: Promise<void> | undefined;
const settled = async () => {
  await speaking;
  await page.waitForTimeout(600);
  const id = widget()?.id;
  while (id && keeper.partner!.isThinking(id)) await page.waitForTimeout(50);
  await toPage;
  await page.waitForTimeout(500);
};
const inside = async () => (await page.waitForSelector("iframe")).contentFrame();

async function take(step: string): Promise<void> {
  const [, verb, number, what = ""] = /^(\w+)(?: (\d+))?(?:: ?([\s\S]*))?$/.exec(step) ?? [];
  if (verb === "say" || verb === "ask") {
    [words, said] = [what, ""];
    const [id, at] = [`t${Math.random()}`, performance.now()];
    runner.start(id);
    runner.screen(id, { status: "off", images: [] });
    speaking = runner.end(id).then(() => console.log(`    answered after ${((performance.now() - at) / 1000).toFixed(1)} s: ${said}`));
    if (verb === "ask") return void (await page.waitForTimeout(300)); // by now the model has got the question
    await settled();
  } else if (verb === "press") {
    const [, nth, name] = /^(?:(\d+) of )?([\s\S]*)$/.exec(what)!;
    await (await inside())!.getByText(name!, { exact: true }).nth(Number(nth ?? 1) - 1).click({ timeout: 3000 });
  } else if (verb === "type") await (await inside())!.locator("input:not([type=checkbox]):not([type=range])").nth(Number(number ?? 1) - 1).fill(what, { timeout: 3000 });
  else if (verb === "wait") await settled();
  else if (verb === "hide") {
    await toPage;
    const { id, name } = widget()!;
    await page.evaluate(`desk.hide(${JSON.stringify(name)})`);
    keeper.closed(`kept:${id}`);
  } else if (verb === "show") keeper.openById(widget()!.id);
  else if (verb === "restart") {
    start();
    void keeper.partner!.resume();
  } else if (verb === "shot") {
    await toPage;
    await page.waitForTimeout(300);
    await page.locator("iframe").first().screenshot({ path: join(folder!, `${what}.png`), timeout: 3000 });
  } else if (verb === "code") console.log(widget()?.program);
  else throw new Error(`There is no step "${step}".`);
}

start();
if (widget() && !steps[0]!.startsWith("say")) keeper!.openById(widget()!.id);
await page.waitForTimeout(500);
for (const step of steps) {
  console.log(`> ${step}`);
  try {
    await take(step);
  } catch (error) {
    console.log(`    ✗ ${(error as Error).message.split("\n")[0]}`);
  }
  await page.waitForTimeout(150);
  const now = widget();
  if (now && !["shot", "code"].includes(step.split(":")[0]!)) console.log(`    in it: ${JSON.stringify(now.state)}${now.waiting ? ` waiting ${JSON.stringify(now.waiting)}` : ""}${now.problems ? ` PROBLEMS ${now.problems}` : ""}`);
}
await browser.close();
process.exit(0);
