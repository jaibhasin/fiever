/**
 * Plays with the real model: noughts and crosses to the end, a round of connect four, a quiz on the heart and
 * an engine with a throttle. The panel's own referee (panel/src/play) stands in for the page, and picks the
 * user's taps. It prints what Fiever says and draws, whether each move was allowed, the wait and the cost.
 *
 *   cd helper && node dev/try-play.ts                  everything
 *   cd helper && node dev/try-play.ts noughts quiz     only these
 *     --model=gpt-6.2-sol   another model (the default is gpt-6-luna)
 *     --dry                 no key and no money: a stand-in model, to see that the script itself works
 *
 * Reads OPENAI_API_KEY (or ANTHROPIC_API_KEY for a claude- model) from ../.env. Everything with GPT-6 Luna
 * should cost about a cent.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { z } from "zod";
import { Play, type Report } from "../../panel/src/play/play.ts";
import type { Ability } from "../src/abilities/types.ts";
import { createModel, MODELS } from "../src/models/catalog.ts";
import { TurnRunner } from "../src/turn.ts";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const modelId = args.find((a) => a.startsWith("--model="))?.slice(8) ?? "gpt-6-luna";
const chosen = args.filter((a) => !a.startsWith("--"));
const envFile = new URL("../../.env", import.meta.url);
const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
const keys = dry ? { openai: "dry", anthropic: "dry" } : { openai: env.OPENAI_API_KEY, anthropic: env.ANTHROPIC_API_KEY };

/** Everything one try needs: a page, a helper, and what they say to each other. */
function fiever() {
  let now = { said: "", drew: [] as string[], input: 0, cached: 0, output: 0, first: 0, problem: "" };
  let words = "";
  const reading: Promise<void>[] = [];
  const reports: Report[] = [];
  /** The drawing as the page has it: the newest line for every name. */
  const lines = new Map<string, string>();
  const page = new Play({
    post: (report) => void reports.push(report),
    redraw() {}, status() {}, flash() {}, land() {}, offer() {},
    later: () => () => {}, // no move by the page itself: the model has to make its own
  });

  const watched: typeof fetch = async (url, init) => {
    const response = dry ? standIn(String(init?.body)) : await fetch(url, init);
    const mine = now;
    reading.push(response.clone().text().then((text) => {
      if (!response.ok) mine.problem = `HTTP ${response.status}: ${text.slice(0, 300)}`;
      for (const line of text.split("\n")) {
        if (!line.startsWith("data: {")) continue;
        const used = JSON.parse(line.slice(6)).response?.usage;
        if (!used) continue;
        mine.input += used.input_tokens ?? 0;
        mine.cached += used.input_tokens_details?.cached_tokens ?? 0;
        mine.output += used.output_tokens ?? 0;
      }
    }));
    return response;
  };
  const model = createModel(modelId, keys, { fetch: watched });
  const vendor = MODELS.find(({ id }) => id === modelId)?.vendor ?? "openai";
  // One ability in a group, as in the real app, so the AI can open the guide by itself.
  const mail: Ability<any> = { name: "search_mail", description: "Search the user's mail", rules: "", group: "mail", input: z.object({}), run: async () => "nothing found" };
  const runner = new TurnRunner({
    stt: () => ({ open: () => ({ write() {}, finish: async () => words }) }),
    tts: () => ({ service: "Sarvam", async *speak(line: string) { now.said += `${line} `; yield new Uint8Array([0]); } }),
    model: () => model,
    modelService: () => (vendor === "anthropic" ? "Anthropic" : "OpenAI"),
    abilities: [mail],
    photo: async () => undefined,
    sightPhoto: async () => undefined,
    noteAboutNow: () => "[Today is Thursday, 24 December 2026, 16:10. The user's region is IN.]",
    send: (message) => {
      if (message.type === "turn.drawing") now.drew.push(message.code);
      if (message.type === "turn.failed") now.problem = message.message;
    },
    log: (event, ms) => void (event === "first_text" && (now.first = ms)),
  });

  let turns = 0;
  const total = { input: 0, cached: 0, output: 0, waits: [] as number[] };
  /** Runs one answer, then gives its lines to the page. */
  async function answer(run: (id: string) => Promise<void>, what: string) {
    now = { said: "", drew: [], input: 0, cached: 0, output: 0, first: 0, problem: "" };
    await run(`t${++turns}`);
    await Promise.all(reading.splice(0));
    const isNew = now.drew.some((code) => /^\s*root\s*=/.test(code));
    if (isNew) lines.clear();
    for (const code of now.drew) {
      if (page.reveal(code, isNew)) continue;
      lines.set(/^\s*(\$?\w+)/.exec(code)?.[1] ?? code, code);
    }
    const program = page.program([...lines.values()].join("\n"));
    page.drawn();
    for (const key of ["input", "cached", "output"] as const) total[key] += now[key];
    total.waits.push(now.first);
    console.log(`  ${what}\n    ${(now.first / 1000).toFixed(1)} s, ${now.input} tokens in (${now.cached} cached), ${now.output} out. ${now.problem ? `✗ ${now.problem}` : now.said.trim()}`);
    return { ...now, program };
  }

  return {
    page, total,
    say: (question: string) => answer(async (id) => {
      words = question;
      tell();
      runner.start(id);
      runner.screen(id, { status: "off", images: [] });
      await runner.end(id);
    }, `"${question}"`),
    /** Taps a part. Undefined when the page has nothing to ask Fiever. */
    async tap(part: string) {
      reports.length = 0;
      page.tap({ ids: [part] });
      const did = reports.findLast((r) => r.did)?.did;
      tell();
      return did === undefined ? undefined : answer((id) => runner.played(id, did), `tap: ${did}`);
    },
  };

  /** The helper hears how the drawing stands, as the Mac app passes it on. */
  function tell() {
    const note = page.note();
    if (note) runner.playChanged(note);
  }
}

/** Plays back the first strong square of the note, or draws a board. OpenAI's format only. */
function standIn(body: string): Response {
  const strong = [...body.matchAll(/It is YOUR turn\.[^\]]*?Strongest: (\w+)/g)].at(-1)?.[1];
  const text = strong
    ? `My move.\nplay = Move("${strong}")\n`
    : `Your turn.\nroot = Stack([fig])\nfig = Figure("Game", [board])\nboard = Board({cols: 3, rows: 3, line: 3})\n`;
  const events = [
    { type: "response.output_text.delta", delta: text },
    { type: "response.completed", response: { output: [], usage: { input_tokens: Math.round(body.length / 4), output_tokens: Math.round(text.length / 4) } } },
  ];
  return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
}

type Try = ReturnType<typeof fiever>;
const right: Record<string, boolean> = {};

/** A whole game: the user taps the first free square of `order`, until it is over. */
async function game(name: string, ask: string, taps: number, pick: (free: { id: string }[]) => { id: string } | undefined) {
  const t = fiever();
  await t.say(ask);
  let allowed = 0;
  let asked = 0;
  for (let i = 0; i < taps; i++) {
    const square = pick(t.page.squares());
    if (!square) break;
    const before = t.page.note();
    const got = await t.tap(square.id);
    if (!got) break;
    if (/It is over/.test(t.page.note()) && got.drew.length === 0) break; // the user's move ended it
    asked++;
    const moved = got.drew.some((code) => /= Move\(/.test(code)) && t.page.note() !== before && !/It is YOUR turn/.test(t.page.note());
    if (moved) allowed++;
    console.log(`    ${moved ? "✓ played" : "✗ no allowed move"}   ${/from the top: (\S+)/.exec(t.page.note())?.[1] ?? "no board"}`);
  }
  right[name] = asked > 0 && allowed === asked;
  return t;
}

const tries: Record<string, () => Promise<Try>> = {
  noughts: () => game("noughts", "Let's play cross and odds.", 5, (free) => free[Math.floor(free.length / 2)]),
  connect: () => game("connect", "Let's play connect four.", 4, (free) => free[Math.floor(free.length / 2)]),
  async quiz() {
    const t = fiever();
    const got = await t.say("Quiz me on the parts of the heart.");
    right.quiz = got.drew.some((code) => /= Find\(/.test(code));
    const part = /= Find\(\[?\s*(\w+)/.exec(got.drew.join("\n"))?.[1];
    if (part) {
      const next = await t.tap(part);
      right.quiz &&= !!next?.said;
    }
    return t;
  },
  async engine() {
    const t = fiever();
    const got = await t.say("Let me control the throttle of a jet engine.");
    right.engine = /\$\w+/.test(got.program) && got.drew.some((code) => /= Slider\(/.test(code));
    await t.say("Now turn it all the way up for me.");
    return t;
  },
};

const names = chosen.length ? chosen : Object.keys(tries);
const all = { input: 0, cached: 0, output: 0, waits: [] as number[] };
console.log(`${modelId}${dry ? " (stand-in model: only shows that the script works)" : ""}`);
for (const name of names) {
  if (!tries[name]) throw new Error(`Unknown try "${name}". There are: ${Object.keys(tries).join(", ")}`);
  console.log(`\n${name}`);
  const { total } = await tries[name]();
  for (const key of ["input", "cached", "output"] as const) all[key] += total[key];
  all.waits.push(...total.waits);
}
const waits = all.waits.sort((a, b) => a - b);
console.log(`\n${names.map((name) => `${right[name] ? "✓" : "✗"} ${name}`).join("   ")}`);
console.log(`${waits.length} answers, first words after ${(waits[Math.floor(waits.length / 2)]! / 1000).toFixed(1)} s (middle value), ${all.input} tokens in (${all.cached} cached), ${all.output} out`);
if (modelId === "gpt-6-luna" && !dry) {
  // Dollars per million: 0.10 in, 0.01 from the cache, 0.50 out (OpenAI, 24 December 2026).
  console.log(`about $${(((all.input - all.cached) * 0.1 + all.cached * 0.01 + all.output * 0.5) / 1e6).toFixed(4)} for all of it`);
}
process.exit(0);
