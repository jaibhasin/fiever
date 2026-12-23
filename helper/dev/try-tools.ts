/**
 * Compares how Fiever answers before and after a change to its prompt or tools, with the real model:
 * how much is sent, how much of that came from the cache, how long until the first words, and whether
 * it picked the right tool. The Mac is pretend, so nothing opens, plays or gets written.
 * The voice questions have no right answer: they print the whole answer, so you can hear the character.
 *
 *   cd helper && node dev/try-tools.ts                      this version, and the one before on-demand tools
 *   cd helper && node dev/try-tools.ts --before=main        this version, and any other branch or commit
 *   cd helper && node dev/try-tools.ts mail plain           only these questions
 *   cd helper && node dev/try-tools.ts voice                only the ones about its character
 *     --model=gpt-6.2-sol   another model (the default is gpt-6-luna)
 *     --dry                 no key and no money: a stand-in model that always picks the right tool
 *     --save=/tmp/requests  keep every request as a file, to read exactly what is sent
 *
 * Reads OPENAI_API_KEY (or ANTHROPIC_API_KEY for a claude- model) from ../.env. All questions with
 * GPT-6 Luna, for both versions, cost about 10 cents or less.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const dry = args.includes("--dry");
const modelId = flag("model") ?? "gpt-6-luna";
const save = flag("save");
const chosen = args.filter((a) => !a.startsWith("--"));
/** The last commit that sent every tool with every question. */
const before = flag("before") ?? "46ab339";

const envFile = new URL("../../.env", import.meta.url);
const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
const keys = dry ? { openai: "dry", anthropic: "dry" } : { openai: env.OPENAI_API_KEY, anthropic: env.ANTHROPIC_API_KEY };

/** What to ask, the tools a good answer uses and those it must not, and the input the stand-in model gives them. */
const questions: Record<string, { ask: string; uses: [tool: string, input: unknown][]; not?: string[]; draws?: boolean; voice?: boolean; widgets?: unknown[] }> = {
  plain: { ask: "Why is the sky blue?", uses: [] },
  model3d: { ask: "How does a jet engine work?", uses: [], draws: true },
  weather: { ask: "Do I need an umbrella today?", uses: [["get_weather", {}]] },
  app: { ask: "Open Notion.", uses: [["control_app", { do: "open_app", name: "Notion" }]] },
  reminder: { ask: "Remind me to call mom at six in the evening.", uses: [["add_reminder", { title: "Call mom", at: "2026-12-23T18:00" }]] },
  mail: { ask: "Did Priya reply about dinner?", uses: [["search_mail", { query: "from:priya" }]] },
  build: { ask: "Is my build passing on fiever?", uses: [["watch_builds", { repository: "fiever" }]] },
  robot: { ask: "Build me a small to-do list web page on my desktop.", uses: [["start_job", { kind: "coding", name: "Build to-do page", brief: "A to-do list web page." }]] },
  helpers: { ask: "How are my minions doing?", uses: [["check_jobs", {}]] },
  // A tool that is always in view could do these too, in a worse way: Spotify, typing, a command, a script.
  gh: { ask: "Did the last deploy on fiever pass?", uses: [["watch_builds", { repository: "fiever" }]], not: ["run_command"] },
  answer: { ask: "Answer Priya's mail and say Saturday works.", uses: [["search_mail", { query: "from:priya" }], ["draft_mail", { reply_to: 1, body: "Hi Priya,\n\nSaturday works for me." }]], not: ["type_text"] },
  meeting: { ask: "Put lunch with Riya in my calendar for Friday at one.", uses: [["add_event", { title: "Lunch with Riya", from: "2026-12-25T13:00" }]], not: ["run_script"] },
  spotify: { ask: "Play Kesariya on Spotify.", uses: [["control_app", { do: "play_song", name: "Kesariya Arijit Singh" }]], not: ["play_video"] },
  video: { ask: "Play Levels by Avicii.", not: ["control_app"], uses: [["find_videos", { query: "Avicii Levels" }], ["play_video", { number: 1 }]] },
  widget: {
    ask: "Close that video.", uses: [["control_widgets", { do: "close", target: "video" }]],
    widgets: [{ id: "video", title: "Avicii - Levels", state: "playing", size: "medium", box: { x: 20, y: 620, width: 320, height: 210 } }],
  },
  two: { ask: "Find Priya's mail about dinner and put it in my calendar.", uses: [["search_mail", { query: "from:priya dinner" }], ["add_event", { title: "Dinner with Priya", from: "2026-12-26T20:00" }]] },
  notool: { ask: "Book me a flight to Goa.", uses: [] },
  // The character. A playful line fits the first four. The last three want none.
  news: { ask: "I finally finished my college project!", uses: [], voice: true },
  chore: { ask: "Remind me to do my taxes on Sunday.", uses: [["add_reminder", { title: "Do my taxes", at: "2026-12-27" }]], voice: true },
  choice: { ask: "Should I learn Rust or Go first?", uses: [], voice: true },
  silly: { ask: "Do you ever get bored in there?", uses: [], voice: true },
  nervous: { ask: "I have an interview in ten minutes and I'm really nervous.", uses: [], voice: true },
  sad: { ask: "My dog died this morning.", uses: [], voice: true },
  // What Fiever writes for the user is in the user's voice, so the draft has no jokes either.
  draft: { ask: "Answer Priya that Saturday works for me.", uses: [["search_mail", { query: "from:priya" }], ["draft_mail", { reply_to: 1, body: "Hi Priya,\n\nSaturday works for me." }]], voice: true },
};

// ---- both versions of the helper ----

/** The older version's source, copied out of Git into a temporary folder. The repo stays as it is. */
function sourceOf(commit: string): string {
  const folder = mkdtempSync(join(tmpdir(), "fiever-before-"));
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const tar = execFileSync("git", ["archive", commit, "helper/src", "helper/package.json"], { cwd: root, maxBuffer: 1e9 });
  execFileSync("tar", ["-x", "-C", folder], { input: tar });
  symlinkSync(join(root, "helper", "node_modules"), join(folder, "helper", "node_modules"));
  return join(folder, "helper", "src");
}

type Usage = { calls: number; first: number; input: number; cached: number; written: number; output: number };
type Outcome = Usage & { firstWords: number; tools: string[]; drew: boolean; said: string; wrote: string; problem?: string };

/** A pretend Fiever built from the source in `src`. The conversation goes on from question to question. */
async function fiever(src: string, label: string) {
  const { createAbilities } = await import(join(src, "abilities/index.ts"));
  const { walkthroughAbilities } = await import(join(src, "abilities/walkthrough.ts"));
  const { AppActions } = await import(join(src, "actions/appActions.ts"));
  const { createModel, MODELS } = await import(join(src, "models/catalog.ts"));
  const { MemoryBook } = await import(join(src, "memory/book.ts"));
  const { TurnRunner } = await import(join(src, "turn.ts"));

  let now: Outcome;
  let wants: [string, unknown][] = [];
  const reading: Promise<void>[] = [];
  const send = (message: { type: string; id?: string; message?: string }) => {
    if (message.type === "app.do") queueMicrotask(() => actions.answer({ type: "app.did", id: message.id, status: "done" }));
    if (message.type === "turn.drawing") now.drew = true;
    if (message.type === "turn.failed") now.problem = message.message;
  };
  const actions = new AppActions(send);
  const priya = {
    id: "m1", threadId: "t1", from: "Priya Shah <priya@example.com>", subject: "Dinner on Saturday",
    date: "Tue, 22 Dec 2026 15:10", snippet: "Saturday 26 December at 8 PM works for me, at Olive.",
  };
  const abilities = [
    ...createAbilities({
      search: () => ({
        search: async ({ kind, query }: { kind: string; query: string }) =>
          kind === "video"
            ? [{ title: "Avicii - Levels", source: "YouTube", text: "Official video", url: "https://www.youtube.com/watch?v=_ovdm2yX4MA" }]
            : [{ title: `About ${query}`, source: "Example", text: "A useful page.", url: "https://example.com" }],
      }),
      weather: () => ({
        forecast: async () => ({
          place: "Gurugram", now: 18, feels: 17, words: "Light rain", icon: "rain", high: 20, low: 11, rain: 80, unit: "C",
          days: [{ day: "Today", icon: "rain", high: 20, low: 11, rain: 80 }],
        }),
      }),
      city: () => "Gurugram",
      places: { find: async () => ({ error: "not_found" }) },
      send,
      builds: {
        github: () => ({ get: async (path: string) => (path.startsWith("user/repos") ? [{ full_name: "jaibhasin/fiever" }] : []) }),
        watcher: { latest: () => [], stop: () => 0, stopMatching: () => 0, watch: async () => undefined },
      },
      gmail: () => ({ search: async () => [priya], read: async () => ({ ...priya, to: "me@example.com", body: priya.snippet, messageId: "<m1>" }), draft: async ({ body }: { body: string }) => { now.wrote = body; return { id: "d1" }; } }),
      jobs: { list: () => [], start: () => ({ robot: "Mochi" }), stop: () => false },
      codingReady: async () => undefined,
      actions,
      memory: new MemoryBook(mkdtempSync(join(tmpdir(), "fiever-try-tools-"))),
    }),
    ...walkthroughAbilities({ isOn: false, step: () => "Circled.", end: () => "Ended." }, () => ({ spoken: true })),
  ];

  let requests = 0;
  const watchedFetch: typeof fetch = async (url, init) => {
    const body = String(init?.body);
    if (save) {
      mkdirSync(save, { recursive: true });
      writeFileSync(join(save, `${label}-${String(++requests).padStart(2, "0")}.json`), JSON.stringify(JSON.parse(body), null, 2));
    }
    const response = dry ? standIn(body, wants) : await fetch(url, init);
    const calls = ++now.calls;
    const mine = now;
    reading.push(
      response.clone().text().then((text) => {
        const used = usageIn(text);
        if (calls === 1) mine.first = used.input;
        for (const key of ["input", "cached", "written", "output"] as const) mine[key] += used[key];
        if (!response.ok) mine.problem = `HTTP ${response.status}: ${text.slice(0, 300)}`;
      }),
    );
    return response;
  };
  const { vendor } = MODELS.find(({ id }: { id: string }) => id === modelId) ?? { vendor: "openai" };
  const model = createModel(modelId, keys, { fetch: watchedFetch });
  const runner = new TurnRunner({
    stt: () => ({ open: () => ({ write() {}, finish: async () => question }) }),
    tts: () => ({ service: "Sarvam", async *speak(line: string) { now.said += `${line} `; yield new Uint8Array([0]); } }),
    // Notes the tools the model asks for on the way past.
    model: () => ({
      async *stream(request: unknown) {
        for await (const piece of model.stream(request)) {
          if (typeof piece !== "string") now.tools.push(...piece.calls.map(({ name }: { name: string }) => name));
          yield piece;
        }
      },
    }),
    modelService: () => (vendor === "anthropic" ? "Anthropic" : "OpenAI"),
    abilities,
    photo: async () => undefined,
    sightPhoto: async () => undefined,
    noteAboutNow: () => "[Today is Wednesday, 23 December 2026, 16:10. The user's region is IN. They live in Gurugram.]",
    send,
    log: (event: string, ms: number) => void (event === "first_text" && (now.firstWords = ms)),
  });
  let question = "";
  let turns = 0;
  return async (name: string): Promise<Outcome> => {
    const { widgets } = questions[name]!;
    ({ ask: question, uses: wants } = questions[name]!);
    now = { calls: 0, first: 0, input: 0, cached: 0, written: 0, output: 0, firstWords: 0, tools: [], drew: false, said: "", wrote: "" };
    wants = [...wants];
    const id = `t${++turns}`;
    runner.start(id);
    runner.screen(id, { status: "shown", images: [], ...(widgets ? { widgets } : {}) });
    await runner.end(id);
    await Promise.all(reading.splice(0));
    return now;
  };
}

/** The tokens of one reply, from either company's stream. */
function usageIn(text: string): Omit<Usage, "calls" | "first"> {
  const used = { input: 0, cached: 0, written: 0, output: 0 };
  for (const line of text.split("\n")) {
    if (!line.startsWith("data: {")) continue;
    const event = JSON.parse(line.slice(6));
    const openai = event.type === "response.completed" ? event.response?.usage : undefined;
    if (openai) {
      used.input = openai.input_tokens ?? 0;
      used.output = openai.output_tokens ?? 0;
      used.cached = openai.input_tokens_details?.cached_tokens ?? 0;
      used.written = openai.input_tokens_details?.cache_write_tokens ?? 0;
    }
    const claude = event.type === "message_start" ? event.message?.usage : undefined;
    if (claude) {
      used.cached = claude.cache_read_input_tokens ?? 0;
      used.written = claude.cache_creation_input_tokens ?? 0;
      used.input = (claude.input_tokens ?? 0) + used.cached + used.written;
    }
    if (event.type === "message_delta") used.output = event.usage?.output_tokens ?? used.output;
  }
  return used;
}

// ---- the stand-in model for --dry ----

/** Calls the next tool the question needs, opening its group first where this version has groups. OpenAI's format only. */
function standIn(body: string, wants: [string, unknown][]): Response {
  if (modelId.startsWith("claude")) throw new Error("--dry works with the gpt- models only.");
  const request = JSON.parse(body);
  const extra = request.input.flatMap((item: { type?: string; tools?: { name: string }[] }) => (item.type === "additional_tools" ? item.tools! : []));
  const has = (name: string) => [...request.tools, ...extra].some((tool: { name: string }) => tool.name === name);
  let call: [string, unknown] | undefined;
  if (request.tool_choice !== "none" && wants.length > 0) {
    const missing = wants.filter(([name]) => !has(name));
    const groups: Record<string, string> = { get_weather: "weather", add_reminder: "planner", add_event: "planner", search_mail: "mail", draft_mail: "mail", watch_builds: "github", find_videos: "video", play_video: "video", control_widgets: "widgets" };
    call = missing.length ? ["open_tools", { groups: [...new Set(missing.map(([name]) => groups[name]))] }] : wants.shift();
  }
  const text = call ? "" : "Here you go.";
  const output = call ? [{ type: "function_call", id: "f", call_id: "c", name: call[0], arguments: JSON.stringify(call[1]) }] : [];
  const events = [
    { type: "response.output_text.delta", delta: text },
    // About four letters to a token. Good enough to compare two versions, not to work out a price.
    { type: "response.completed", response: { output, usage: { input_tokens: Math.round(body.length / 4), output_tokens: 0 } } },
  ];
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
}

// ---- run ----

const voices = Object.keys(questions).filter((name) => questions[name]!.voice);
const names = chosen.length ? chosen.flatMap((name) => (name === "voice" ? voices : [name])) : Object.keys(questions);
for (const name of names) if (!questions[name]) throw new Error(`Unknown question "${name}". There are: voice, ${Object.keys(questions).join(", ")}`);
const versions = [
  { label: "before", ask: await fiever(sourceOf(before), "before") },
  { label: "after", ask: await fiever(fileURLToPath(new URL("../src", import.meta.url)), "after") },
];
const totals = versions.map(() => ({ first: 0, input: 0, cached: 0, written: 0, output: 0, firstWords: [] as number[], right: 0 }));
console.log(`${modelId}${dry ? " (stand-in model: sizes are estimates, and the choice of tools means nothing)" : ""}. Before is ${before}.\n`);
console.log("                     calls  first request   all requests   from cache   first words");
for (const name of names) {
  const { ask, uses, not = [], draws, voice } = questions[name]!;
  console.log(`\n${name}: ${ask}`);
  // Both at the same time, so a slow moment at the service counts for both, and it takes half as long.
  const answers = await Promise.all(versions.map(({ ask: run }) => run(name)));
  for (const [i, { label }] of versions.entries()) {
    const got = answers[i]!;
    const missing = uses.filter(([tool]) => !got.tools.includes(tool)).map(([tool]) => tool);
    const used = not.filter((tool) => got.tools.includes(tool));
    const wrong = got.problem ?? (missing.length ? `didn't use ${missing.join(", ")}` : used.length ? `used ${used.join(", ")}` : draws && !got.drew && !dry ? "drew nothing" : undefined);
    const total = totals[i]!;
    for (const key of ["first", "input", "cached", "written", "output"] as const) total[key] += got[key];
    total.firstWords.push(got.firstWords);
    if (!wrong) total.right++;
    console.log(
      `  ${label.padEnd(18)} ${String(got.calls).padStart(5)}  ${String(got.first).padStart(13)}  ${String(got.input).padStart(13)}  ${String(got.cached).padStart(11)}  ${`${(got.firstWords / 1000).toFixed(1)} s`.padStart(12)}  ${wrong ? `✗ ${wrong}` : "✓"}`,
    );
    console.log(`      ${got.tools.join(", ") || "no tools"}. ${voice ? got.said : got.said.slice(0, 110)}`);
    if (got.wrote) console.log(`      wrote: ${got.wrote.replaceAll("\n", " ")}`);
  }
}
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]! / 1000;
console.log("\nAll together");
for (const [i, { label }] of versions.entries()) {
  const t = totals[i]!;
  console.log(`  ${label}: ${t.right} of ${names.length} right, ${t.input} tokens in (${t.cached} from the cache, ${t.written} written to it), ${t.output} out, first words after ${middle(t.firstWords).toFixed(1)} s (middle value)`);
  if (modelId === "gpt-6-luna" && !dry) {
    // Dollars per million: 0.10 in, 0.01 from the cache, 0.125 into it, 0.50 out (OpenAI, 23 December 2026).
    console.log(`    about $${(((t.input - t.cached - t.written) * 0.1 + t.cached * 0.01 + t.written * 0.125 + t.output * 0.5) / 1e6).toFixed(4)}`);
  }
}
process.exit(0);
