/**
 * Asks the real model for things to play with, plays them, checks every drawing and takes pictures.
 *
 *   cd helper && node dev/try-play.ts                  everything
 *   cd helper && node dev/try-play.ts heart loan       only these
 *     --model=gpt-6.2-sol   another model (the default is gpt-6-luna)
 *     --dry                 no key and no money: saved answers, to see that the script itself works
 *
 * It prints what Fiever said, what is wrong with each drawing, the wait and the cost, and leaves pictures and
 * a page with every drawing, which can be played with, in helper/dev/play/album/.
 *
 * Reads OPENAI_API_KEY (or ANTHROPIC_API_KEY for a claude- model) from ../.env, and needs `npm ci` in helper
 * and panel once. All of it with GPT-6 Luna should cost a few cents.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import * as saved from "../../panel/dev/playAnswers.ts";
import { readCall } from "../../panel/src/play/words.ts";
import { checkScene, type Kind } from "./play/checkScene.ts";
import { Session, type Answer } from "./play/session.ts";

interface Try {
  kind: Kind;
  ask: string;
  /** What --dry answers. */
  saved: string[];
  /** Said after the first answer, to change the drawing. */
  then?: string;
}

const quiz = [...saved.HEART, saved.HEART_QUIZ];
/** The way people ask, not the way the guide is written. */
const tries: Record<string, Try> = {
  noughts: { kind: "game", ask: "Let's play cross and odds.", saved: saved.NOUGHTS },
  connect: { kind: "game", ask: "Can we play connect four? Go easy on me.", saved: saved.CONNECT },
  begins: { kind: "game", ask: "Tic tac toe, hard mode, and you start.", saved: saved.NOUGHTS },
  heart: { kind: "quiz", ask: "Help me learn the parts of the heart.", saved: quiz },
  cell: { kind: "quiz", ask: "Quiz me on a plant cell, I have an exam tomorrow.", saved: quiz },
  bike: { kind: "quiz", ask: "I want to learn the parts of a bicycle, test me.", saved: quiz },
  jet: { kind: "values", ask: "Let me control the throttle of a jet engine.", saved: saved.ENGINE, then: "Now turn it all the way up for me." },
  circuit: { kind: "values", ask: "Simulate a simple circuit with a battery, a switch and a bulb that I can play with.", saved: saved.CIRCUIT },
  loan: { kind: "values", ask: "Compare a 50 lakh home loan at 8.5 and 9.5 percent, with sliders.", saved: saved.LOAN },
  cannon: { kind: "values", ask: "Make an interactive cannon where I change the angle and see where the ball lands.", saved: saved.LAUNCH },
  seesaw: { kind: "values", ask: "Show me how a seesaw balances and let me change the weights.", saved: saved.LAUNCH },
  pendulum: { kind: "values", ask: "I want to play with a pendulum and see what changes how fast it swings.", saved: saved.LAUNCH },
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

interface Result {
  name: string;
  ask: string;
  kind: Kind;
  codes: string[];
  problems: string[];
  report: string;
  waits: number[];
  session: Session;
}

/** Plays a game to its end with free squares, and says which answers held no allowed move. */
async function playOn(session: Session, heard: (what: string, answer: Answer) => void): Promise<string[]> {
  const problems: string[] = [];
  for (let taps = 0; taps < 5; taps++) {
    const free = session.page.targets();
    const square = free[Math.floor(free.length / 2)];
    const answer = square && (await session.tap(square.id));
    if (!answer) break;
    heard(`taps ${square.words}`, answer);
    if (/It is YOUR turn/.test(session.page.note())) problems.push(`no allowed move after the tap on ${square.words}`);
  }
  return problems;
}

async function run(name: string): Promise<Result> {
  const { kind, ask, then, saved: codes } = tries[name]!;
  const standIn = (request: string) => {
    const best = [...request.matchAll(/It is YOUR turn\.[^\]]*?: (\w+)/g)].at(-1)?.[1];
    return best ? `My move.\nplay = Move("${best}")\n` : `Your turn.\n${codes.join("\n")}\n`;
  };
  const session = new Session({ modelId, keys, standIn: dry ? standIn : undefined });
  const waits: number[] = [];
  let report = "";
  const heard = (what: string, answer: Answer) => {
    waits.push(answer.wait);
    report += `  ${what}\n    ${(answer.wait / 1000).toFixed(1)} s  ${answer.problem ? `✗ ${answer.problem}` : answer.said}\n`;
  };

  const first = await session.say(ask);
  heard(`"${ask}"`, first);
  const problems = first.problem ? [first.problem] : checkScene(first.drew, kind, first.said);
  // The board as it was given, and the quiz too: both leave the page's lines once they are played.
  const drawn = first.drew.filter((code) => readCall(code)?.type !== "Move");
  if (kind === "game" && !first.problem) problems.push(...(await playOn(session, heard)));
  if (then && !first.problem) {
    const next = await session.say(then);
    heard(`"${then}"`, next);
    if (next.drew.length === 0) problems.push(`"${then}" changed nothing`);
  }
  return { name, ask, kind, codes: drawn, problems, report, waits, session };
}

console.log(dry ? "Saved answers: this only shows that the script works." : modelId);
const results: Result[] = [];
// Four at a time is quick and stays far below OpenAI's limits.
const queue = [...names];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const result = await run(name);
      results.push(result);
      console.log(`\n${name}\n${result.report.trimEnd()}`);
    }
  }),
);
results.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));

// The browser's half: can each drawing be drawn, reached and moved to its ends?
const album = fileURLToPath(new URL("./play/album/", import.meta.url));
mkdirSync(album, { recursive: true });
writeFileSync(`${album}scenes.json`, JSON.stringify(results.map(({ name, ask, kind, codes }) => ({ name, ask, kind, codes })), null, 2));
const maker = fileURLToPath(new URL("../../panel/dev/album.mjs", import.meta.url));
const made = spawnSync(process.execPath, [maker, album], { encoding: "utf8", timeout: 300_000 });
const seen: Record<string, string[]> = made.status === 0 ? JSON.parse(readFileSync(`${album}seen.json`, "utf8")) : {};

console.log("\n");
for (const { name, problems } of results) {
  const all = [...problems, ...(seen[name] ?? [])];
  console.log(`${all.length === 0 ? "✓" : "✗"} ${name}${all.map((problem) => `\n    ${problem}`).join("")}`);
}
console.log(`\n${made.status === 0 ? made.stdout.trim() : `No pictures: ${made.stderr.trim() || made.error?.message}`}`);

const waits = results.flatMap((result) => result.waits).sort((a, b) => a - b);
const total = (key: "input" | "cached" | "output") => results.reduce((sum, { session }) => sum + session.cost[key], 0);
console.log(`${waits.length} answers, first words after ${(waits[Math.floor(waits.length / 2)]! / 1000).toFixed(1)} s (middle value), ${total("input")} tokens in (${total("cached")} cached), ${total("output")} out`);
if (modelId === "gpt-6-luna" && !dry) {
  // Dollars per million: 0.10 in, 0.01 from the cache, 0.50 out (OpenAI, 24 December 2026).
  const dollars = ((total("input") - total("cached")) * 0.1 + total("cached") * 0.01 + total("output") * 0.5) / 1e6;
  console.log(`about $${dollars.toFixed(4)} for all of it`);
}
process.exit(results.some(({ name, problems }) => problems.length + (seen[name]?.length ?? 0) > 0) ? 1 : 0);
