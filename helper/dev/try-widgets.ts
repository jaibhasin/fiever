/**
 * Asks the real model for widgets, the way people ask, and checks every one with the app's own checks.
 *
 *   cd helper && node dev/try-widgets.ts                everything
 *   cd helper && node dev/try-widgets.ts todo coin      only these
 *     --model=gpt-6.2-sol   another model (the default is gpt-6-luna)
 *     --dry                 no key and no money: the answers in dev/widgets, to see that this script works
 *
 * It prints what Fiever said, how often it had to correct itself, what still doesn't work, the wait and the cost. To use
 * the widgets it wrote, run `node dev/serve.mjs` in panel and open http://127.0.0.1:5211/widget-desk.html?tried
 *
 * Reads OPENAI_API_KEY (or ANTHROPIC_API_KEY for a claude- model) from ../.env. All of it should cost a few cents.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { createModel, MODELS } from "../src/models/catalog.ts";
import { TurnRunner } from "../src/turn.ts";
import { WidgetKeeper } from "../src/widgets/keeper.ts";
import { type Widget, WidgetStore } from "../src/widgets/store.ts";

interface Try {
  ask: string;
  /** Said next, about the widget. It has to change what is in it. */
  then?: string;
  /** Its answer in dev/widgets, for --dry. */
  standIn: string;
}

/** The way people ask, not the way the guide is written. The last three have no example anywhere. */
const tries: Record<string, Try> = {
  todo: { ask: "Make me a to-do widget.", then: "Add buy milk and call mom to it.", standIn: "todo" },
  noughts: { ask: "Let's play noughts and crosses.", standIn: "noughts" },
  calculator: { ask: "I need a calculator.", standIn: "calculator" },
  coin: { ask: "Toss a coin for me.", standIn: "coin" },
  quiz: { ask: "Quiz me on the French Revolution.", standIn: "quiz" },
  puzzle: { ask: "Give me a little number puzzle I can play while I wait.", standIn: "puzzle" },
  gravity: { ask: "Make something where I can play with gravity and see how a ball bounces.", standIn: "balls" },
  split: { ask: "I want to split a dinner bill between friends, some people pay more.", standIn: "calculator" },
  habits: { ask: "Make me something to track if I went to the gym each day this week.", then: "I went on Monday and today, it's Thursday.", standIn: "todo" },
  memory: { ask: "Can we play a memory game with pairs of cards?", standIn: "puzzle" },
};

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const modelId = args.find((arg) => arg.startsWith("--model="))?.slice("--model=".length) ?? "gpt-6-luna";
const chosen = args.filter((arg) => !arg.startsWith("--"));
const names = chosen.length > 0 ? chosen : Object.keys(tries);
const unknown = names.find((name) => !tries[name]);
if (unknown) throw new Error(`There is no try "${unknown}". There are: ${Object.keys(tries).join(", ")}`);
const envFile = new URL("../../.env", import.meta.url);
const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
const keys = dry ? { openai: "dry", anthropic: "dry" } : { openai: env.OPENAI_API_KEY, anthropic: env.ANTHROPIC_API_KEY };

const used = { input: 0, cached: 0, output: 0 };

/** Every request to the model goes through here, to count what it costs. */
function counting(standIn: () => string, asked: () => void): typeof fetch {
  return async (url, init) => {
    asked();
    const response = dry ? replay(standIn()) : await fetch(url, init);
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
    void response.clone().text().then((text) => {
      for (const line of text.split("\n")) {
        const usage = line.startsWith("data: {") ? JSON.parse(line.slice(6)).response?.usage : undefined;
        used.input += usage?.input_tokens ?? 0;
        used.cached += usage?.input_tokens_details?.cached_tokens ?? 0;
        used.output += usage?.output_tokens ?? 0;
      }
    });
    return response;
  };
}

/** A made-up answer in OpenAI's format. */
function replay(text: string): Response {
  const events = [
    { type: "response.output_text.delta", delta: text },
    { type: "response.completed", response: { output: [], usage: { input_tokens: 0, output_tokens: 0 } } },
  ];
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
}

/** One conversation, with its own empty folder of widgets. */
async function run(name: string): Promise<{ widget: Widget | undefined; report: string; good: boolean }> {
  const { ask, then, standIn } = tries[name]!;
  const folder = mkdtempSync(join(tmpdir(), "fiever-try-widgets-"));
  const store = new WidgetStore(folder);
  let [words, said, trouble, requests, report] = ["", "", "", 0, ""];
  const written = () => readFileSync(new URL(`./widgets/${standIn}.txt`, import.meta.url), "utf8");
  const model = createModel(modelId, keys, { fetch: counting(() => (requests === 1 ? written() : "Okay."), () => requests++) });
  const vendor = MODELS.find(({ id }) => id === modelId)?.vendor;
  const send = (message: { type: string; message?: string }) => {
    if (message.type === "turn.failed") trouble = message.message ?? "failed";
  };
  const runner = new TurnRunner({
    stt: () => ({ open: () => ({ write() {}, finish: async () => words }) }),
    tts: () => ({ service: "Sarvam", async *speak(line: string) { said += `${line} `; yield new Uint8Array(2); } }),
    model: () => model,
    modelService: () => (vendor === "anthropic" ? "Anthropic" : "OpenAI"),
    abilities: [],
    photo: async () => undefined,
    sightPhoto: async () => undefined,
    noteAboutNow: () => "[Today is Thursday, 24 December 2026, 16:10. The user's region is IN.]",
    widgets: new WidgetKeeper({ store, send }),
    send,
    log: () => {},
  });
  const answer = async (question: string) => {
    [words, said, trouble, requests] = [question, "", "", 0];
    const [id, start] = [`t${Math.random()}`, performance.now()];
    runner.start(id);
    runner.screen(id, { status: "off", images: [] });
    await runner.end(id);
    report += `  "${question}"\n    ${((performance.now() - start) / 1000).toFixed(1)} s, ${requests} request${requests === 1 ? "" : "s"}: ${trouble || said}\n`;
  };

  await answer(ask);
  const first = store.list()[0];
  let good = !!first && !first.problems?.length;
  if (!first) report += "    ✗ no widget\n";
  if (then && first && !dry) {
    await answer(then);
    if (JSON.stringify(store.list()[0]!.state) === JSON.stringify(first.state)) {
      good = false;
      report += "    ✗ this changed nothing in it\n";
    }
  }
  const widget = store.list()[0];
  for (const problem of widget?.problems ?? []) report += `    ✗ ${problem}\n`;
  rmSync(folder, { recursive: true });
  return { widget, report, good };
}

console.log(dry ? "Saved answers: this only shows that the script works." : modelId);
const made: Widget[] = [];
let good = 0;
// Four at a time is quick and stays far below OpenAI's limits.
const queue = [...names];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const result = await run(name).catch((error: Error) => ({ widget: undefined, report: `  ✗ ${error.message}\n`, good: false }));
      if (result.widget) made.push(result.widget);
      if (result.good) good++;
      console.log(`\n${result.good ? "✓" : "✗"} ${name}\n${result.report.trimEnd()}`);
    }
  }),
);
writeFileSync(new URL("./tried.json", import.meta.url), JSON.stringify(made, null, 2));
// The same prices as in try-answers.ts.
const cost = ((used.input - used.cached) * 0.25 + used.cached * 0.025 + used.output * 2) / 1e6;
console.log(`\n${good} of ${names.length} work. Tokens in ${used.input} (${used.cached} cached), out ${used.output}, about $${cost.toFixed(3)}.`);
if (made.length > 0) console.log("To use them: cd ../panel && node dev/serve.mjs, then open http://127.0.0.1:5211/widget-desk.html?tried");
if (dry && good < names.length) process.exitCode = 1;
