/**
 * Everything Fiever does with the user's widgets: write one, check it, show it, act in it, put it away.
 *
 * Where it fits: main.ts makes one and passes it the app's messages. turn.ts asks it what the AI should know
 * (note), and gives it the blocks of each answer (WidgetAnswer). The rules are in docs/widgets.md.
 *
 *   ```widget To-do   ──▶ shown while it is being written ──▶ findProblems() ──▶ saved
 *                                                                 └──▶ the AI hears what is wrong, and writes again
 *   use_widget, a tool ──▶ use() on a running copy of what is saved ──▶ saved, and shown if it is open
 *                                └──▶ the AI hears whether it worked, and only then speaks (turn.ts)
 *   it asks Fiever    ──▶ partner.ts thinks about it, and calls use() as well
 *   a tap, a word     ──▶ the page does it by itself ──▶ widget.changed ──▶ saved
 *
 * The page has the newest state while a widget is open, and the file has it when it is not. The page tells
 * within half a second, so there is one truth to act on: the saved one.
 */
import { z } from "zod";
import { plain } from "../note.ts";
import type { HelperMessage } from "../protocol.ts";
import type { WidgetBlock } from "../reply.ts";
import { ACT_GUIDE, SHOW_GUIDE } from "./guide.ts";
import { goneAfter, listProblems, neverShown, undoes } from "./lists.ts";
import { Partner } from "./partner.ts";
import type { PartnerOptions } from "./partner.ts";
import { act, change, CHANGED, findProblems, Live, startOf, tidy } from "./program.ts";
import type { Code, State } from "./program.ts";
import type { ControlStep } from "../../vendor/widget-language.mjs";
import { plain as plainName } from "./store.ts";
import type { Widget, WidgetStore } from "./store.ts";
import { actsOf, describe, Doing, inIt } from "./words.ts";

/** Widgets are windows of the app like the video or a drawing. This is what they are called there. */
const WINDOW = "kept:";
/** Of so many widgets the AI gets the whole program with a question. It knows the others by name. */
const MOST_IN_FULL = 2;
/** The app takes this much in one message. */
const LONGEST_PROGRAM = 40_000;

const json = (state: State) => (Object.keys(state).length > 0 ? JSON.stringify(state) : undefined);

const UseInput = Doing.extend({ widget: z.string() });

/** One thing to do in a widget: use what is on the page, or change its values with an action. */
export type Act = { steps: ControlStep[] } | { action: string };
/** The widgets whose program the AI has seen with a question, by id, each as the running copy that it was shown. */
export type Told = Map<string, Live>;

export class WidgetKeeper {
  private readonly store: WidgetStore;
  private readonly send: (message: HelperMessage) => void;
  /** The ids of those on the screen. */
  private readonly open = new Set<string>();
  /** Fiever itself, when a widget asks for it. Left out, widgets can't ask. */
  readonly partner: Partner | undefined;

  constructor({ store, send, partner }: { store: WidgetStore; send: (message: HelperMessage) => void; partner?: PartnerOptions }) {
    this.store = store;
    this.send = send;
    this.partner = partner && new Partner(this, partner);
  }

  // ---- from the app ----

  /** Something in it changed: a tap, a typed word, a tick of its clock. `state` is JSON from the page. */
  changed(id: string, state: string): void {
    const widget = this.store.get(id);
    const now: unknown = JSON.parse(state);
    if (!widget || typeof now !== "object" || now === null || Array.isArray(now)) return;
    this.open.add(id); // after a restart, this is how we hear what is on the screen
    if (Object.keys(now).length === 0) return; // and that is all it says: nobody has changed anything in it
    this.store.save({ ...widget, state: now as State });
  }

  /** A click on its name in the notch. */
  openById(id: string): void {
    const widget = this.store.get(id);
    if (widget) this.show(widget);
  }

  renameById(id: string, name: string): void {
    const widget = this.store.rename(id, name);
    if (!widget) return;
    if (this.open.has(id)) this.show({ ...widget, state: {} });
    else this.sendList();
  }

  pinById(id: string, pinned: boolean): void {
    if (this.store.setPinned(id, pinned)) this.sendList();
  }

  resetById(id: string): void {
    const widget = this.store.reset(id);
    if (!widget) return;
    this.partner?.drop(id);
    if (this.open.has(id)) this.show(widget, false, true);
    else this.sendList();
  }

  deleteById(id: string): void {
    if (!this.store.get(id)) return;
    this.store.remove(id);
    this.partner?.drop(id);
    this.hide(id);
    this.sendList();
  }

  /** Its window closed, whoever closed it. It comes after the last `changed`. True if it was one of ours. */
  closed(window: string): boolean {
    if (!window.startsWith(WINDOW)) return false;
    this.open.delete(window.slice(WINDOW.length));
    return true;
  }

  /** The names for the notch's home. The app starts without any, so an empty list is only news later on. */
  sendList({ evenIfEmpty = true } = {}): void {
    const widgets = this.store.list().slice(0, 50).map(({ id, name, pinned }) => ({ id, name, ...(pinned ? { pinned } : {}) }));
    if (widgets.length > 0 || evenIfEmpty) this.send({ type: "widgets", widgets });
  }

  // ---- for the AI ----

  /** Is this question about a widget? Then the AI needs the whole program, and the guide. */
  private meant(question: string): Widget[] {
    const words = ` ${question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
    return this.store.list().filter(({ name }) => words.includes(` ${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `));
  }

  /**
   * What the AI should know, for one question. Only the `told` ones can it change, because it can't change lines that
   * it doesn't know. `now` is only what is in those, without their programs.
   */
  async note(question: string): Promise<{ text: string; told: Told; now?: string }> {
    const all = this.store.list();
    if (all.length === 0) return { text: "", told: new Map() };
    const open = all.filter(({ id }) => this.open.has(id));
    const inFull = [...new Set([...this.meant(question), ...open])].slice(0, MOST_IN_FULL);
    if (inFull.length === 0) return { text: `[The user's widgets, put away: ${names(all.slice(0, 20))}. ${SHOW_GUIDE}]\n\n`, told: new Map() };

    const away = all.filter((widget) => !open.includes(widget)).slice(0, 20);
    const told: Told = new Map(await Promise.all(inFull.map(async ({ id, program, state }) => [id, await Live.start(program, state)] as const)));
    const parts = [
      `The user's widgets, which you wrote. On the screen: ${names(open) || "none"}. Put away: ${names(away) || "none"}.`,
      ...inFull.map((widget) => describe(widget, told.get(widget.id)!.look())),
      ACT_GUIDE,
    ];
    const now = inFull.map(({ id, name }) => `"${name}". ${inIt(told.get(id)!.look())}`).join("\n");
    return { text: `[${parts.join("\n")}]\n\n`, told, now };
  }

  /** One answer of the AI, which may hold blocks for widgets. */
  answer(told: Told): WidgetAnswer {
    return new WidgetAnswer(this, this.store, told);
  }

  /** Is one of them called exactly this? A part of a name is not enough. */
  isName(name: string): boolean {
    return this.store.list().some((widget) => plainName(widget.name) === plainName(name));
  }

  // ---- for WidgetAnswer ----

  show(widget: Pick<Widget, "id" | "name" | "program" | "state" | "waiting">, writing = false, reset = false): void {
    this.open.add(widget.id);
    const state = json(widget.state);
    if (widget.program.length > LONGEST_PROGRAM) return;
    const { failed } = widget.waiting ?? {};
    // Nothing can be pressed while Fiever thinks. When that failed, it is the user's again, with "Try again" beside it.
    const waiting = widget.waiting && !writing ? { waiting: { locked: failed === undefined, ...(failed === undefined ? {} : { failed }) } } : {};
    this.send({ type: "widget.show", id: widget.id, name: widget.name, program: widget.program, ...(state ? { state } : {}), writing, ...waiting, ...(reset ? { reset } : {}) });
    if (!writing) this.sendList();
  }

  hide(id: string): void {
    this.open.delete(id);
    this.send({ type: "widget.hide", id });
  }

  isOpen(id: string): boolean {
    return this.open.has(id);
  }

  get onlyOpen(): Widget | undefined {
    return this.open.size === 1 ? this.store.get([...this.open][0]!) : undefined;
  }

  // ---- for WidgetAnswer and Partner ----

  get(id: string): Widget | undefined {
    return this.store.get(id);
  }

  all(): Widget[] {
    return this.store.list();
  }

  /** It waits for Fiever, or with `undefined` not any more. */
  wait(id: string, waiting: Widget["waiting"]): void {
    const widget = this.store.get(id);
    if (!widget) return;
    const { waiting: _, ...rest } = widget;
    const next = waiting ? { ...rest, waiting } : rest;
    try {
      this.store.save(next);
    } finally {
      // Also when the disk is full: a page that hears nothing would stay locked. What is in it stays as it is.
      if (this.open.has(id)) this.show({ ...next, state: {} });
    }
  }

  /**
   * Do these things in a widget, one after the other. It is all or nothing: if one isn't allowed, nothing has changed
   * and this throws, in words for the AI. `live` is the running copy that the AI looked at, so what it means is still
   * the same thing. With `onlyAdd`, what would take something back isn't allowed either. Gives what a pressed button asks
   * Fiever, if one does.
   */
  async use(id: string, live: Live, acts: Act[], isWanted = () => true, onlyAdd = false): Promise<string | undefined> {
    const widget = this.store.get(id);
    if (!widget) throw new Error("The widget is gone.");
    try {
      await live.follow(widget.program, widget.state);
      const isTurn = live.waits !== undefined;
      const before = live.state;
      let asked: string | undefined;
      for (const act of acts) {
        if ("steps" in act) asked = (await live.use(act.steps)) ?? asked;
        else await this.changeValues(widget, live, act.action);
        if (isTurn && live.waits === undefined) break; // the turn is over, so the rest isn't Fiever's to do
      }
      // Saved like this, Fiever would be asked again for the press, and would then think of other words for the field.
      if (isTurn && live.waits !== undefined && acts.length > 0 && acts.every((act) => "steps" in act && act.steps.every(({ value }) => value !== undefined))) {
        throw new Error("You only filled in a field, and it is still your turn. Send it again in one go: the same value, and right after it what to press.");
      }
      if (onlyAdd && undoes(before, live.state)) throw new Error("That would undo or remove something, and it can't be done any more in this answer. If it was as you said already, answer only: OK.");
      if (!isWanted()) return undefined;
      const newest = this.store.get(id);
      if (!newest) throw new Error("The widget is gone.");
      // The user, or a clock in it, changed something in this very moment. That isn't lost: the AI looks again.
      if (newest.state !== widget.state || newest.program !== widget.program) throw new Error(CHANGED);
      // Only what is new goes to the page: the user may be typing in another field of it right now.
      const changed = Object.fromEntries(Object.entries(live.state).filter(([name, value]) => JSON.stringify(value) !== JSON.stringify(newest.state[name])));
      const saved = this.store.save({ ...newest, state: { ...newest.state, ...changed } });
      if (this.open.has(id)) this.show({ ...saved, state: changed });
      return asked;
    } catch (error) {
      await live.put(this.store.get(id)?.state ?? widget.state); // back to what is saved
      throw error;
    }
  }

  /** For what no control can do. The action is tried in another copy, so `live` only gets what is all right. */
  private async changeValues({ program }: Widget, live: Live, action: string): Promise<void> {
    // Its rules are in its controls. Setting values would go round them.
    if (live.waits !== undefined) throw new Error("It is your turn in it, so you can only press what is on the page.");
    const before = live.state;
    const state = await act(program, before, asOneAction(action));
    const problems = listProblems(before, state, action);
    if (problems.length > 0) throw new Error(`${problems.join(" ")} Nothing was changed.`);
    await live.put(state);
  }
}

/** One widget that this answer writes. */
interface Draft {
  id: string;
  name: string;
  /** How it was before, if the answer changes one. */
  old: Widget | undefined;
  code: Code;
  /** The name and the text as the AI wrote them last. */
  written: { name: string; text: string };
  /** What the old and the new program start with, if there is an old one. */
  starts?: { before: State; after: State };
  /** The block is complete, so it can be checked. */
  whole: boolean;
  /** It has been on the screen. If it isn't any more, the user closed it, and it doesn't come up again. */
  shown: boolean;
}

export class WidgetAnswer {
  private readonly keeper: WidgetKeeper;
  private readonly store: WidgetStore;
  private readonly told: Told;
  /** Running copies of widgets that the AI knew only by name when it used them. */
  private readonly met: Told = new Map();
  private readonly drafts = new Map<string, Draft>();
  /** Blocks are worked on one after the other, in the order they were written. */
  private work: Promise<void> = Promise.resolve();
  private failed: string[] = [];
  private over = false;
  /** The names of the widgets this answer wrote, for the history. */
  readonly wrote = new Set<string>();

  constructor(keeper: WidgetKeeper, store: WidgetStore, told: Told) {
    this.keeper = keeper;
    this.store = store;
    this.told = told;
  }

  /** A block, or more of the one before. `text` is all of it so far. */
  take(block: WidgetBlock): void {
    this.work = this.work.then(async () => {
      if (this.over) return;
      try {
        await this.run(block);
      } catch (error) {
        this.failed.push(`${block.verb} ${block.name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    });
  }

  private async run({ verb, name, text, done, bare }: WidgetBlock): Promise<void> {
    if (verb === "widget") return this.write(plain(name), text, done);
    if (!done) return;
    if (verb === "show") {
      const widget = this.store.find(name) ?? this.store.restore(name);
      return widget ? this.keeper.show(this.store.save(widget)) : this.unknown(name);
    }
    if (verb === "do" || verb === "press") throw new Error("Nothing was done, because a block can't do anything in a widget. Call the tool use_widget for it.");
    // It may have been meant as words. Bringing up or putting away the wrong one does no harm, but this would.
    if (verb === "delete" && bare) throw new Error(`Nothing was deleted, because the line didn't begin with \`\`\`. If the user wants it gone, write: \`\`\`delete ${plain(name)}`);
    const widget = this.store.find(name);
    if (!widget) return this.unknown(name);
    const { partner } = this.keeper;
    if (verb === "delete") partner?.drop(widget.id);
    this.keeper.hide(widget.id);
    if (verb === "delete") {
      this.store.remove(widget.id);
      this.keeper.sendList();
    }
  }

  /**
   * The AI calls the tool use_widget. It waits for what was written before, and is all or nothing. `text` is what the AI
   * hears: what is in the widget then, or why nothing has changed. `seen`: the user has it on the screen. `onlyAdd`: it may not take
   * anything back.
   */
  use(input: unknown, onlyAdd = false): Promise<{ ok: boolean; text: string; seen: boolean }> {
    const result = this.work.then(async () => {
      try {
        const { id, text } = await this.act(input, onlyAdd);
        return { ok: true, text: `Done. ${text}`, seen: this.keeper.isOpen(id) };
      } catch (error) {
        return { ok: false, seen: false, text: `Not done, and nothing has changed: ${error instanceof Error ? error.message : String(error)}` };
      }
    });
    this.work = result.then(() => {});
    return result;
  }

  private async act(input: unknown, onlyAdd: boolean): Promise<{ id: string; text: string }> {
    const { data } = UseInput.safeParse(input);
    if (!data) throw new Error("Wrong input. Give the name of the widget, and steps or change.");
    const widget = this.store.find(data.widget) ?? this.keeper.onlyOpen;
    if (!widget) throw new Error(this.noSuch(data.widget));
    const acts = actsOf(data);
    if (acts.length === 0) throw new Error("There is nothing to do. Give steps or change.");
    const { partner } = this.keeper;
    if (partner?.isThinking(widget.id)) throw new Error("You are thinking about what this widget asked you, so nothing else can be done in it now. Don't try again.");
    const live = this.told.get(widget.id) ?? this.met.get(widget.id) ?? (await Live.start(widget.program, widget.state));
    if (!this.told.has(widget.id)) this.met.set(widget.id, live);
    let asked: string | undefined;
    const before = JSON.stringify(live.state);
    try {
      asked = await this.keeper.use(widget.id, live, acts, () => !this.over, onlyAdd);
      // A press that does nothing is refused by the page. What is set to what it is already would pass for done.
      if (!asked && JSON.stringify(live.state) === before) throw new Error("That changes nothing, because it is like that already.");
    } catch (error) {
      throw new Error(`${error instanceof Error ? error.message : String(error)}\n${inIt(live.look())}`);
    }
    // Not waited for: the answer goes on while Fiever thinks about the widget.
    void (asked ? partner?.asked(widget.id, asked) : partner?.check(widget.id));
    return { id: widget.id, text: inIt(live.look()) };
  }

  private unknown(name: string): void {
    this.failed.push(this.noSuch(name));
  }

  private noSuch(name: string): string {
    const known = this.store.list().map((widget) => widget.name);
    return `There is no widget called "${plain(name)}". ${known.length > 0 ? `There is ${known.slice(0, 20).map((n) => `"${n}"`).join(", ")}.` : "There is none yet."}`;
  }

  private async write(name: string, text: string, done: boolean): Promise<void> {
    const key = name.toLowerCase();
    let draft = this.drafts.get(key);
    // Written again in the same answer, to put right what was wrong: the lines go into the draft.
    const base = draft?.whole ? draft.code : draft?.old;
    if (!draft) {
      const known = this.store.find(name);
      const old = known && this.told.has(known.id) ? known : undefined;
      draft = { id: old?.id ?? this.store.newId(), name: old?.name ?? this.store.freeName(name), old, code: { program: "", checks: [] }, written: { name, text }, whole: false, shown: false };
      this.drafts.set(key, draft);
      if (old) this.keeper.partner?.drop(old.id); // what it is thinking about may not be asked any more
    }
    const code = base ? await change(base, text) : await tidy(text);
    const starts = done && draft.old ? { before: await startOf(draft.old.program), after: await startOf(code.program) } : undefined;
    if (this.over) return;
    if (done) Object.assign(draft, { code, starts, written: { name, text }, whole: true });
    // The page can draw half a program, but not one without its root.
    const saved = this.store.get(draft.id);
    if (!/^\s*root\s*=/m.test(code.program) || this.wasClosed(draft) || (draft.old && !saved)) return;
    draft.shown = true;
    this.keeper.show({ ...draft, name: saved?.name ?? draft.name, program: code.program, state: saved?.state ?? {} }, true);
  }

  /**
   * The AI has stopped writing. Gives what is wrong, for the AI to put right, or nothing when all is well. With
   * `last`, a widget with mistakes is kept as it is: most of it works, and the user can say what doesn't.
   */
  async settle(last: boolean): Promise<string[]> {
    await this.work;
    if (this.over) return [];
    const problems = this.failed.splice(0);
    for (const [key, draft] of this.drafts) {
      const unseen = this.unseenIn(draft);
      if (unseen) {
        const old = draft.old!;
        this.putBack(old);
        const { name, text } = draft.written;
        if (plainName(name) === plainName(old.name)) {
          problems.push(unseen);
          this.drafts.delete(key);
          continue;
        }
        // Other things under another name, "To-do" beside "To-do list": that is a widget of its own.
        Object.assign(draft, { id: this.store.newId(), name: this.store.freeName(name), old: undefined, code: await tidy(text), shown: false });
      }
      const wrong = draft.whole ? await findProblems(draft.code, draft.old?.state) : ["It ends in the middle. Write the whole block again."];
      if (this.over) return [];
      problems.push(...wrong.map((problem) => `${draft.name}: ${problem}`));
      if (wrong.length > 0 && !last) continue;
      this.drafts.delete(key);
      this.keep(draft, wrong);
    }
    return problems;
  }

  /**
   * New things to start with, for a list that has things in it, or a program without the things that the user has.
   * Saving that would drop them without a word, and if the user wanted another widget, this one would be gone. So
   * nothing is changed, and the AI decides what was meant.
   */
  private unseenIn({ old, starts }: Draft): string | undefined {
    if (!old || !starts) return undefined;
    const saved = this.store.get(old.id)?.state ?? old.state;
    const gone = goneAfter(starts.before, starts.after, saved);
    const lists = neverShown(starts.before, starts.after, saved);
    if (gone.length + lists.length === 0) return undefined;
    const what = [
      ...gone.map(({ name, items }) => `${name} has things in it that would be gone: ${items}.`),
      ...lists.map(({ name, items }) => `${name} already has things in it, which stay, so what you wrote there would never show: ${items}.`),
    ].join(" ");
    return `${old.name} was left as it is. ${what} If the user wants new things in this widget, add them with the tool use_widget, and take out with it only what they want gone. If they want another widget, write it whole, under a name that no widget has yet. For any other change, write the block again without that line.`;
  }

  /** As it was before this answer began to write it anew. */
  private putBack(old: Widget): void {
    const saved = this.store.get(old.id);
    if (saved && this.keeper.isOpen(old.id)) this.keeper.show(saved);
    void this.keeper.partner?.check(old.id);
  }

  /** The user interrupted. What is complete stays, and what is half written goes. */
  stop(): void {
    if (this.over) return;
    this.over = true;
    for (const draft of this.drafts.values()) {
      if (draft.whole && !this.unseenIn(draft)) this.keep(draft, []);
      else if (draft.old) {
        const saved = this.store.get(draft.id);
        if (saved) this.keeper.show(saved);
        void this.keeper.partner?.check(draft.id);
      }
      else this.keeper.hide(draft.id);
    }
    this.drafts.clear();
  }

  private wasClosed({ id, shown }: Draft): boolean {
    return shown && !this.keeper.isOpen(id);
  }

  private keep(draft: Draft, problems: string[]): void {
    const { id, code } = draft;
    const current = this.store.get(id);
    if (draft.old && !current) return;
    if (!code.program) return this.keeper.hide(id);
    // The state as it is now: the user may have used the old one while the new one was being written.
    const state = current?.state ?? {};
    const name = current?.name ?? draft.name;
    this.wrote.add(name);
    const saved = this.store.save({ id, name, ...code, state, ...(current?.pinned ? { pinned: true } : {}), ...(problems.length > 0 ? { problems } : {}) });
    if (this.wasClosed(draft)) this.keeper.sendList();
    else this.keeper.show(saved);
    void this.keeper.partner?.check(id); // the new program may begin with Fiever's turn
  }
}

const names = (widgets: Widget[]) => widgets.map(({ name }) => `"${name}"`).join(", ");

/** The AI may write one action, or one on each line. */
function asOneAction(text: string): string {
  const steps = text.trim().split(/\n(?=\s*@)/);
  return steps.length > 1 ? `Action([${steps.map((step) => step.trim().replace(/,$/, "")).join(", ")}])` : text.trim();
}
