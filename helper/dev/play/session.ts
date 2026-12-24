/**
 * One conversation with the real helper and a real model, about something to play with. The page's own half
 * (panel/src/play) keeps the state, so a tap here does what a tap in the panel does.
 *
 * Fits in: ../try-play.ts. Nothing here draws. panel/dev/album.mjs does that afterwards.
 */
import { z } from "zod";
import { Play, type Report } from "../../../panel/src/play/play.ts";
import { nameOf } from "../../../panel/src/play/program.ts";
import type { Ability } from "../../src/abilities/types.ts";
import { createModel, MODELS } from "../../src/models/catalog.ts";
import { TurnRunner } from "../../src/turn.ts";

export interface Answer {
  said: string;
  drew: string[];
  /** Milliseconds until the first words. */
  wait: number;
  problem: string;
}

export interface Cost {
  input: number;
  cached: number;
  output: number;
}

export interface SessionOptions {
  modelId: string;
  keys: { openai: string | undefined; anthropic: string | undefined };
  /** Answers instead of the model, for a run without a key: gets what was asked, gives what to say and draw. */
  standIn?: ((request: string) => string) | undefined;
}

export class Session {
  readonly cost: Cost = { input: 0, cached: 0, output: 0 };
  readonly page: Play;
  /** The drawing as the page has it: the newest line for every name. */
  private readonly lines = new Map<string, string>();
  private readonly reports: Report[] = [];
  private readonly reading: Promise<void>[] = [];
  private readonly runner: TurnRunner;
  private readonly options: SessionOptions;
  private words = "";
  private turns = 0;
  private now: Answer = { said: "", drew: [], wait: 0, problem: "" };

  constructor(options: SessionOptions) {
    this.options = options;
    this.page = new Play({
      post: (report) => void this.reports.push(report),
      redraw() {}, status() {}, flash() {}, land() {}, select() {},
      later: () => () => {}, // the page never moves by itself here: the model has to
    });
    const model = createModel(options.modelId, options.keys, { fetch: (url, init) => this.ask(url, init) });
    const vendor = MODELS.find(({ id }) => id === options.modelId)?.vendor;
    // One ability in a group, as in the real app, so the AI can open the guide by itself.
    const mail: Ability<any> = { name: "search_mail", description: "Search the user's mail", rules: "", group: "mail", input: z.object({}), run: async () => "nothing found" };
    this.runner = new TurnRunner({
      stt: () => ({ open: () => ({ write() {}, finish: async () => this.words }) }),
      tts: () => ({ service: "Sarvam", speak: (line: string) => this.speak(line) }),
      model: () => model,
      modelService: () => (vendor === "anthropic" ? "Anthropic" : "OpenAI"),
      abilities: [mail],
      photo: async () => undefined,
      sightPhoto: async () => undefined,
      noteAboutNow: () => "[Today is Thursday, 24 December 2026, 16:10. The user's region is IN.]",
      send: (message) => {
        if (message.type === "turn.drawing") this.now.drew.push(message.code);
        if (message.type === "turn.failed") this.now.problem = message.message;
      },
      log: (event, ms) => {
        if (event === "first_text" && ms !== undefined) this.now.wait = ms;
      },
    });
  }

  get codes(): string[] {
    return [...this.lines.values()];
  }

  say(question: string): Promise<Answer> {
    return this.answer(async (id) => {
      this.words = question;
      this.runner.start(id);
      this.runner.screen(id, { status: "off", images: [] });
      await this.runner.end(id);
    });
  }

  /** Taps a part. Undefined when the page has nothing to ask Fiever. */
  async tap(part: string): Promise<Answer | undefined> {
    this.reports.length = 0;
    this.page.tap({ ids: [part] });
    const did = this.reports.findLast((report) => report.did)?.did;
    return did === undefined ? undefined : this.answer((id) => this.runner.played(id, did));
  }

  /** Runs one answer, then gives its lines to the page. */
  private async answer(run: (id: string) => Promise<void>): Promise<Answer> {
    this.now = { said: "", drew: [], wait: 0, problem: "" };
    const note = this.page.note();
    if (note) this.runner.playChanged(note); // as the Mac app passes it on
    await run(`t${++this.turns}`);
    await Promise.all(this.reading.splice(0));
    const { drew } = this.now;
    const isNew = drew.some((code) => nameOf(code) === "root");
    if (isNew) this.lines.clear();
    for (const code of drew) if (!this.page.reveal(code, isNew)) this.lines.set(nameOf(code) ?? code, code);
    this.page.program(this.codes.join("\n"));
    this.page.drawn();
    return this.now;
  }

  private async *speak(line: string): AsyncGenerator<Uint8Array> {
    this.now.said += this.now.said ? ` ${line}` : line;
    yield new Uint8Array(2);
  }

  /** Every request to the model goes through here, to count what it costs. */
  private async ask(url: string | URL | Request, init?: RequestInit): Promise<Response> {
    const { standIn } = this.options;
    const response = standIn ? replay(standIn(String(init?.body))) : await fetch(url, init);
    const answer = this.now;
    const read = async () => {
      const text = await response.clone().text();
      if (!response.ok) answer.problem = `HTTP ${response.status}: ${text.slice(0, 300)}`;
      for (const line of text.split("\n")) {
        if (!line.startsWith("data: {")) continue;
        const used = JSON.parse(line.slice(6)).response?.usage;
        this.cost.input += used?.input_tokens ?? 0;
        this.cost.cached += used?.input_tokens_details?.cached_tokens ?? 0;
        this.cost.output += used?.output_tokens ?? 0;
      }
    };
    this.reading.push(read());
    return response;
  }
}

/** A made-up answer in OpenAI's format. */
function replay(text: string): Response {
  const events = [
    { type: "response.output_text.delta", delta: text },
    { type: "response.completed", response: { output: [], usage: { input_tokens: 0, output_tokens: 0 } } },
  ];
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
}
