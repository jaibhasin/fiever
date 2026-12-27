/**
 * Lets Fiever take part in a widget: it thinks when the widget hands over to it, and acts in it like the user does.
 *
 * Where it fits: the program of a widget is the board and the referee. It says when Fiever is asked, and its rules
 * decide what is allowed. This file only carries that to the AI and back. It knows nothing about any kind of widget.
 *
 *   a tap on "Help me", or the program waits for Fiever   ──▶ asked() / check()
 *      └─▶ saved as "waiting", so the widget shows that Fiever is thinking, also after a restart
 *            └─▶ the AI gets this one widget and what can be used in it now, from a running copy (program.ts, Live)
 *                  └─▶ the tool act: steps, change ──▶ keeper.use() does it in that same copy ──▶ the widget goes on
 *                                                  └─ not allowed ──▶ the AI hears why, twice at most
 *
 * There are two ways to be asked, and the program says which:
 *   its turn   a Timer that asks Fiever is running. Fiever may only press, so it can't get round the rules.
 *   help       a button asked. Fiever presses if that does the job, and may change values if nothing on the page does.
 *
 * It is no turn of the conversation (turn.ts) on purpose. A turn cuts off Fiever's voice, waits for its own words and
 * sends the whole conversation. This happens beside it, in silence. Only words that were asked for go to the voice,
 * and the app speaks them when nobody else is talking.
 */
import { z } from "zod";
import { messageFor, ServiceError } from "../errors.ts";
import type { ChatMessage, ChatModel, Tool, ToolCalls } from "../models/types.ts";
import { spokenWords } from "../reply.ts";
import { unlessAborted } from "../streams.ts";
import { HELP_TOOL, PARTNER_GUIDE, TURN_TOOL } from "./guide.ts";
import type { Act, WidgetKeeper } from "./keeper.ts";
import { Live } from "./program.ts";
import type { Widget } from "./store.ts";
import { inIt } from "./words.ts";

/** After this many answers that the widget didn't accept, the user gets "Try again": the first one and two more. */
const MOST_TRIES = 3;
/** The program can hand over again right after Fiever acted, as in "roll, then choose". It must end some time. */
const MOST_IN_A_ROW = 10;
/** One answer may take this long, with everything. The model thinks little, so normally it is a few seconds. */
const LIMIT_MS = 45_000;

/** What the AI gives the tool. Its words are for the voice, so they stay short. */
const Fill = z.object({ control: z.string().trim().min(1), value: z.union([z.string(), z.number(), z.boolean()]) });
const Step = z.object({ fill: z.array(Fill).default([]), press: z.string().trim().default("") });
const Answer = z.object({ steps: z.array(Step).default([]), change: z.array(z.string()).default([]), say: z.string().trim().max(600).default("") });

class TooLate extends Error {}
class NotAllowed extends Error {}

export interface PartnerOptions {
  /** The model the user chose, asked for each time, so a new setting counts at once. */
  model: () => ChatModel;
  /** Words for the user, from the widget with this name, about what was asked there. */
  say: (name: string, asked: string, words: string) => void;
  log?: (event: string, ms: number) => void;
  limitMs?: number;
}

export class Partner {
  private readonly keeper: WidgetKeeper;
  private readonly options: PartnerOptions;
  /** The widgets that Fiever is thinking about now, by id. */
  private readonly busy = new Map<string, AbortController>();

  constructor(keeper: WidgetKeeper, options: PartnerOptions) {
    this.keeper = keeper;
    this.options = options;
  }

  isThinking(id: string): boolean {
    return this.busy.has(id);
  }

  /** The widget asks Fiever, in the program's own words. The page tells it once, and doesn't take taps until we are done. */
  asked(id: string, words: string): Promise<void> {
    return this.go(id, words);
  }

  /** Something changed without the page, such as by voice while the widget is put away. Is it Fiever's turn now? */
  async check(id: string): Promise<void> {
    const widget = this.keeper.get(id);
    if (!widget || this.busy.has(id)) return;
    const waits = await waitsIn(widget);
    if (waits) await this.go(id, waits);
    else if (widget.waiting) this.keeper.wait(id, undefined); // somebody else did what it waited for
  }

  /** The user pressed "Try again". */
  async retry(id: string): Promise<void> {
    const widget = this.keeper.get(id);
    if (!widget?.waiting) return this.keeper.wait(id, undefined); // the page is locked since the press, so open it
    // After it failed, the user could go on. If it isn't Fiever's turn any more, there is nothing left to try.
    if (widget.waiting.turn && (await waitsIn(widget)) === undefined) return this.keeper.wait(id, undefined);
    await this.go(id, widget.waiting.words);
  }

  /** The helper started. What it was thinking about when it stopped, it thinks about again. */
  async resume(): Promise<void> {
    const unfinished = this.keeper.all().filter(({ waiting }) => waiting && waiting.failed === undefined);
    await Promise.all(unfinished.map(({ id, waiting }) => this.go(id, waiting!.words)));
  }

  /** The widget is deleted, or written anew. */
  drop(id: string): void {
    this.busy.get(id)?.abort();
    this.busy.delete(id);
    if (this.keeper.get(id)?.waiting) this.keeper.wait(id, undefined);
  }

  /** From the moment it is asked until the widget is the user's again. Never rejects, because nobody waits for it. */
  private async go(id: string, words: string): Promise<void> {
    try {
      await this.goOn(id, words);
    } catch {
      this.busy.delete(id); // the disk is full, say: then it can't be saved that this failed either
      this.options.log?.("widget answer could not be saved", 0);
    }
  }

  private async goOn(id: string, words: string): Promise<void> {
    if (this.busy.has(id) || !this.keeper.get(id)) return;
    const stop = new AbortController();
    this.busy.set(id, stop);
    let isDone = false;
    let said = ""; // only the last words count: "now I'll press it" is no news for anybody
    try {
      let asked: string | undefined = words;
      for (let n = 0; asked; n++) {
        if (n === MOST_IN_A_ROW) throw new NotAllowed();
        this.keeper.wait(id, { words: asked, turn: (await waitsIn(this.keeper.get(id)!)) !== undefined });
        if (stop.signal.aborted) return;
        const startedAt = performance.now();
        const answer = await this.think(id, asked, stop.signal);
        this.options.log?.("widget answered", performance.now() - startedAt);
        said = spokenWords(answer);
        const widget = this.keeper.get(id);
        asked = widget && (await waitsIn(widget));
      }
      if (stop.signal.aborted) return;
      this.busy.delete(id);
      isDone = true;
      this.keeper.wait(id, undefined);
    } catch (error) {
      if (stop.signal.aborted) return; // dropped: whoever did it has cleaned up
      if (isDone) throw error; // it worked, so there is nothing to try again
      this.busy.delete(id);
      this.keeper.wait(id, { words, turn: false, ...this.keeper.get(id)?.waiting, failed: reason(error) });
      this.options.log?.("widget answer failed", 0);
    }
    const name = this.keeper.get(id)?.name;
    if (name && said) this.options.say(name, words, said);
  }

  /** Ask the AI, and do what it writes. Gives the words it wants spoken, often none. */
  private async think(id: string, asked: string, stop: AbortSignal): Promise<string> {
    const clock = new AbortController();
    const timer = setTimeout(() => clock.abort(new TooLate()), this.options.limitMs ?? LIMIT_MS);
    const signal = AbortSignal.any([stop, clock.signal]);
    const widget = this.keeper.get(id)!;
    const live = await Live.start(widget.program, widget.state);
    try {
      const first = live.look();
      const isTurn = first.waits !== undefined;
      // The same for every turn in this widget, so the AI company can read it back from its cache.
      const system = `${PARTNER_GUIDE}\n\nThe widget "${widget.name}" is this program:\n${widget.program}`;
      const tool = isTurn ? TURN_TOOL : HELP_TOOL;
      const messages: ChatMessage[] = [{ role: "user", content: `${inIt(first)}\n\n${isTurn ? "It is your turn" : "The user pressed a button that asks you"}: ${asked}` }];
      for (let n = 1; ; n++) {
        const { text, asked: calls } = await this.read(system, messages, tool, signal);
        const act = Answer.safeParse(calls?.calls[0]?.input).data;
        const problem = act ? await this.carryOut(id, live, isTurn, act, signal) : "Use the tool act, once. Each step is a press, with the fields to fill in before it.";
        if (problem === undefined) return act!.say;
        if (n === MOST_TRIES) throw new NotAllowed();
        const why = `That didn't count, and nothing has changed: ${problem}\n${inIt(live.look())}\nDo it again, right this time.`;
        if (calls) messages.push({ role: "tools", asked: calls, results: calls.calls.map((call) => ({ id: call.id, text: why })) });
        else messages.push({ role: "assistant", content: text.trim() || "…" }, { role: "user", content: `[${why}]` });
      }
    } finally {
      clearTimeout(timer);
      live.dispose();
    }
  }

  /** One answer of the AI: the tool it uses, and any text besides, which nobody gets to hear. */
  private async read(system: string, messages: ChatMessage[], tool: Tool, signal: AbortSignal): Promise<{ text: string; asked: ToolCalls | undefined }> {
    const pieces = this.options.model().stream({ system, messages, tools: [tool], effort: "low", signal })[Symbol.asyncIterator]();
    let text = "";
    let asked: ToolCalls | undefined;
    while (true) {
      const next = await unlessAborted(pieces.next(), signal);
      signal.throwIfAborted(); // a service ends quietly when it is stopped, and that is no answer
      if (next.done) return { text, asked };
      if (typeof next.value === "string") text += next.value;
      else asked = next.value;
    }
  }

  /** Gives what was wrong, for the AI, or nothing when it counts. */
  private async carryOut(id: string, live: Live, isTurn: boolean, { steps, change, say }: z.infer<typeof Answer>, signal: AbortSignal): Promise<string | undefined> {
    const inOrder = steps.flatMap(({ fill, press }) => [...fill, ...(press ? [{ control: press }] : [])]);
    const acts: Act[] = [...(inOrder.length > 0 ? [{ steps: inOrder }] : []), ...(change.length > 0 ? [{ action: change.join("\n") }] : [])];
    if (acts.length === 0) {
      if (isTurn) return "It is your turn, so the widget waits until you press something.";
      if (!say) return "You did nothing.";
      // Code is never read aloud, and some plain words look like it. Then the user would hear nothing at all.
      return spokenWords(say) ? undefined : "Nobody can hear that, because it looks like code. Say it as a whole sentence, in other words.";
    }
    try {
      await this.keeper.use(id, live, acts, () => !signal.aborted);
      signal.throwIfAborted();
      return undefined;
    } catch (error) {
      signal.throwIfAborted();
      return error instanceof Error ? error.message : String(error);
    }
  }
}

/** Is it Fiever's turn in it, as it is saved? Then with these words. */
async function waitsIn({ program, state }: Pick<Widget, "program" | "state">): Promise<string | undefined> {
  const live = await Live.start(program, state);
  const { waits } = live;
  live.dispose();
  return waits;
}

/** Short, because it stands in the widget beside "Try again". */
function reason(error: unknown): string {
  if (error instanceof TooLate) return "That took too long.";
  if (error instanceof ServiceError) return messageFor(error);
  return "That didn't work.";
}
