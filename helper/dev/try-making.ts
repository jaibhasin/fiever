/**
 * How often does Fiever make a widget at the first go? Ten wishes in ten different wordings, three of them in Hinglish.
 *
 *   cd panel && node dev/serve.mjs &
 *   cd helper && node dev/try-making.ts <folder> [--version=<commit>] [--times=2] [--fresh] [name name ...]
 *
 * With --version the helper of an older commit answers, so before and after are measured in the same way. It prints one
 * line for each wish, and leaves in the folder: a picture of each (what was said, and the widget if there is one), and
 * every request and answer as it came, in raw/. Always GPT-6 Luna. Everything once costs about 3 cents.
 *
 * "Worked" means all of these: there is one widget, it passes its own checks, and no code was read aloud.
 *
 * The wishes are fixed. Don't change one because it fails, and don't put words of them into the guide or the prompt.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv, promisify } from "node:util";
import type { HelperMessage } from "../src/protocol.ts";
import { pretendAbilities, sourceOf } from "./pretend.ts";

const WISHES: Record<string, string> = {
  water: "I keep forgetting to drink water. Give me something where I tap each time I have a glass and see how far I am from eight.",
  owes: "Can you set me up with something to keep track of who paid for what on our Goa trip, and who owes whom? It's Aman, Sana and me.",
  recipe: "I've got a recipe for four people, but we're seven tonight. Let me change the number of people and see the amounts: 400 grams of pasta, 200 grams of cream, 4 eggs and 100 grams of cheese.",
  twenty: "Let's see who gets to twenty first. We each add one or two, you against me.",
  flats: "Make me a widget that helps me pick between three flats. I want to give each one points for rent, distance and light, and see which one wins.",
  sets: "Yaar, gym ke liye kuch bana do jisme har exercise ke sets main tap karke gin sakun, aur naya exercise bhi add kar sakun.",
  kharcha: "Mujhe roz ke kharche likhne hain, kitna gaya aur kis cheez pe, aur neeche total dikhna chahiye.",
  guess: "Ek number apne mann mein socho, ek se sau tak, aur main tap karke guess karunga. Tum bas upar ya neeche batao.",
  spanish: "I want to learn the Spanish words for ten things in the kitchen. Hide the answer until I've had a go at it.",
  interest: "I never get how savings grow over the years. I'd love to move the amount, the rate and the years myself and watch what happens.",
};
/** Ten more, written before anything was tried on them, to see that a change helps in general. Asked with --fresh. */
const FRESH: Record<string, string> = {
  plants: "Which of my plants did I water this week? There's the fern, the basil and the cactus, and I want to mark it off each time.",
  tips: "Can I try out different tips on a bill of 1,840 rupees and see what each of three people pays?",
  score: "Keep score for us, it's badminton, me against Rohan, first to 21.",
  sums: "I'm practising multiplication with my kid. Ask her sums one after the other and count the right ones.",
  planets: "Put the planets in front of me so I can tap one and read about it.",
  mehmaan: "Shaadi ke mehmaan ki list chahiye, kaun aa raha hai aur kaun nahi, main khud badal sakun.",
  chai: "Chai ke liye teen minute ka timer laga do jo main rok bhi sakun.",
  naam: "Mere doston mein se koi ek naam random chun do, naam main khud daalunga.",
  breathe: "I want to breathe more calmly. Give me something that slowly grows and shrinks so I can follow it.",
  colours: "Let me mix red, green and blue and see which colour comes out.",
};
/** Dollars for a million tokens (OpenAI's price list, 26 December 2026). */
const PRICE = { input: 0.1, cached: 0.01, written: 0.125, output: 0.5 };
const AT_ONCE = 7;
/** Things that nobody says, and that every program has. */
const CODE = /`{3}|\$\w+\s*=|=\s*[A-Z]\w*\(|@[A-Z]\w*\(|\w+\s*=\s*\[|"\s*[,)\]]/;

const args = process.argv.slice(2);
const flag = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=")[1];
const [folder, ...chosen] = args.filter((arg) => !arg.startsWith("--"));
if (!folder) throw new Error("Say which folder. See the top of this file.");
const version = flag("version");
const src = flag("src") ?? (version ? sourceOf(version) : fileURLToPath(new URL("../src", import.meta.url)));
const envFile = new URL("../../.env", import.meta.url);
const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
const out = resolve(folder);
mkdirSync(join(out, "raw"), { recursive: true });

const { createModel } = await import(join(src, "models/catalog.ts"));
const { TurnRunner } = await import(join(src, "turn.ts"));
const { WidgetKeeper } = await import(join(src, "widgets/keeper.ts"));
const { WidgetStore } = await import(join(src, "widgets/store.ts"));
const { AppActions } = await import(join(src, "actions/appActions.ts"));

interface Outcome { name: string; ask: string; said: string; requests: number; repairs: number; opened: number; firstWords: number; ready: number; cost: number; problem?: string; widget?: { name: string; program: string; state: unknown } }

/** The text of an answer, as far as it came: the connection is cut when a turn stops before the end of it. */
async function allOf(response: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  try {
    for await (const chunk of response.body!) chunks.push(chunk);
  } catch {
    // Cut. What came until then is what the turn saw as well.
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** One wish, in a conversation and a folder of its own. */
async function make(name: string, n: number): Promise<Outcome> {
  const ask = { ...WISHES, ...FRESH }[name]!;
  const got: Outcome = { name, ask, said: "", requests: 0, repairs: 0, opened: 0, firstWords: 0, ready: 0, cost: 0 };
  let failed: string | undefined;
  const reading: Promise<void>[] = [];
  const watched: typeof fetch = async (url, init) => {
    const mine = ++got.requests;
    if (String(init?.body).includes("[This isn't right yet:")) got.repairs++;
    const response = await fetch(url, init);
    reading.push(allOf(response.clone()).then((text) => {
      writeFileSync(join(out, "raw", `${name}-${n}-${mine}.json`), String(init?.body));
      writeFileSync(join(out, "raw", `${name}-${n}-${mine}.sse`), text);
      if (!response.ok) failed = `HTTP ${response.status}`;
      const usage = text.split("\n").filter((line) => line.startsWith("data: {") && line.includes('"usage"')).map((line) => JSON.parse(line.slice(6)).response?.usage).filter(Boolean).at(-1);
      if (!usage) return;
      const { cached_tokens: cached = 0, cache_write_tokens: written = 0 } = usage.input_tokens_details ?? {};
      got.cost += ((usage.input_tokens - cached - written) * PRICE.input + cached * PRICE.cached + written * PRICE.written + usage.output_tokens * PRICE.output) / 1e6;
    }));
    return response;
  };
  const send = (message: HelperMessage) => {
    if (message.type === "app.do") queueMicrotask(() => actions.answer({ type: "app.did", id: message.id, status: "done" }));
    if (message.type === "turn.failed") failed = message.message;
  };
  const actions = new AppActions(send);
  const model = () => createModel("gpt-6-luna", { openai: env.OPENAI_API_KEY }, { fetch: watched });
  const keeper = new WidgetKeeper({ store: new WidgetStore(mkdtempSync(join(tmpdir(), "fiever-making-"))), send, partner: { model, say: () => {} } });
  const runner = new TurnRunner({
    stt: () => ({ open: () => ({ write() {}, finish: async () => ask }) }),
    tts: () => ({ service: "Sarvam", async *speak(line: string) { got.said += `${line} `; yield new Uint8Array(2); } }),
    model, modelService: () => "OpenAI",
    abilities: await pretendAbilities(src, { send, actions }),
    photo: async () => undefined, sightPhoto: async () => undefined,
    noteAboutNow: () => "[Today is Saturday, 26 December 2026, 16:10. The user's region is IN. They live in Gurugram.]",
    widgets: keeper, send,
    log: (event: string, ms: number) => {
      if (event === "first_text") got.firstWords ||= ms;
      if (event.startsWith("opened tools")) got.opened++;
    },
  });
  const start = performance.now();
  runner.start("t");
  runner.screen("t", { status: "shown", images: [] });
  await runner.end("t");
  got.ready = performance.now() - start;
  await Promise.all(reading);
  const widgets = keeper.all() as { name: string; program: string; state: unknown; problems?: string[] }[];
  const [widget] = widgets;
  if (widget) got.widget = widget;
  got.problem = failed ?? (CODE.test(got.said) ? "code was read aloud" : undefined) ?? (!widget ? "no widget" : widgets.length > 1 ? `${widgets.length} widgets` : widget.problems?.length ? `it has mistakes: ${widget.problems.join(" ")}` : undefined);
  return got;
}

// Each wish is made in a process of its own (this same script, with --one), so that trying out one widget doesn't
// make another one wait, and the times are real.
const one = flag("one");
if (one) {
  const [name, n] = one.split(":");
  writeFileSync(join(out, "raw", `${name}-${n}.json`), JSON.stringify({ ...(await make(name!, Number(n))), n: Number(n) }));
  process.exit(0);
}

const names = chosen.length > 0 ? chosen : Object.keys(args.includes("--fresh") ? FRESH : WISHES);
const queue = Array.from({ length: Number(flag("times") ?? 1) }, (_, n) => names.map((name) => ({ name, n: n + 1 }))).flat();
const results: (Outcome & { n: number })[] = [];
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const { name, n } = next;
    await promisify(execFile)(process.execPath, [fileURLToPath(import.meta.url), out, `--one=${name}:${n}`, `--src=${src}`]);
    results.push(JSON.parse(readFileSync(join(out, "raw", `${name}-${n}.json`), "utf8")));
  }
}));
results.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name) || a.n - b.n);
writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
for (const got of results) {
  console.log(`${got.problem ? "✗" : "✓"} ${got.name} ${got.n}: ${got.problem ?? got.widget!.name} | first words ${seconds(got.firstWords)}, ready ${seconds(got.ready)}, ${got.requests} requests, ${got.opened} opened, ${got.repairs} corrected, $${got.cost.toFixed(4)}`);
  console.log(`    ${got.said.slice(0, 330)}`);
}
const good = results.filter(({ problem }) => !problem);
const middle = (of: (got: Outcome) => number) => seconds(results.map(of).sort((a, b) => a - b)[Math.floor(results.length / 2)]!);
console.log(`\n${good.length} of ${results.length} worked, ${good.filter(({ repairs }) => repairs === 0).length} of them without a correction. First words ${middle((got) => got.firstWords)}, ready ${middle((got) => got.ready)} (middle values). $${results.reduce((sum, { cost }) => sum + cost, 0).toFixed(3)}`);

// ---- the pictures ----

const { chromium } = await import(new URL("../../panel/node_modules/playwright/index.mjs", import.meta.url).href);
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
await Promise.all(Array.from({ length: 4 }, async (_, k) => {
  for (const got of results.filter((_, i) => i % 4 === k)) {
    const page = await browser.newPage({ viewport: { width: 500, height: 1000 }, deviceScaleFactor: 2 });
    try {
      await page.goto("http://127.0.0.1:5211/widget-desk.html");
      if (got.widget) await page.evaluate(`desk.show(${JSON.stringify({ name: got.widget.name, program: got.widget.program, state: JSON.stringify(got.widget.state), y: 200 })})`);
      await page.waitForTimeout(700);
      // What was asked and said, above the widget. textContent, so code that was read aloud stays text.
      await page.evaluate(([ask, said, problem]: string[]) => {
        const box = document.createElement("div");
        box.style.cssText = "position:absolute;left:40px;top:16px;width:420px;font-size:13px;color:#222";
        for (const [who, words] of [["You", ask], ["Fiever", said!.slice(0, 420)], ["", problem]]) {
          if (!words) continue;
          const line = document.createElement("div");
          line.textContent = `${who ? `${who}: ` : "✗ "}${words}`;
          if (!who) line.style.cssText = "color:#b00020;font-weight:700";
          box.append(line);
        }
        document.body.append(box);
        const frame = document.querySelector<HTMLElement>(".window");
        if (frame) frame.style.top = `${box.offsetHeight + 24}px`;
      }, [got.ask, got.said, got.problem ?? ""]);
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(out, `${got.name}-${got.n}.png`) });
    } catch (error) {
      console.log(`no picture of ${got.name}: ${(error as Error).message.split("\n")[0]}`);
    }
    await page.close();
  }
}));
await browser.close();
process.exit(0);
