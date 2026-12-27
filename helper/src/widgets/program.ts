/**
 * Runs a widget's program without a page, to find its mistakes and to act in it.
 *
 * Where it fits: keeper.ts calls this. The page in the widget's window (panel/src/widget) runs the same language
 * from the same build of the renderer, so what is true here is true there.
 *
 *   tidy(text)            the program, and the checks the AI wrote with it
 *   change(old, text)     the same, for an answer that has only the lines that change
 *   findProblems(...)     runs it, presses everything once, does the checks: what is wrong, in words for the AI
 *   act(...)              runs an action, as a button would, and gives the new state
 *   new: Live             one running copy, which the AI looks at and then uses as the user would: what can be used
 *                         now, `use`, and whose turn it is. The renderer finds the controls and keeps the rules
 *
 * A check is one line that the AI writes with the widget. It is never drawn:
 *
 *   sum = Check("7 + 5 is 12", {}, ["7", "+", "5", "="], $shown == "12")
 *               what          the state to start from   what to tap   what must be true then
 */
import type { Control, ControlStep, Program } from "../../vendor/widget-language.mjs";

type Language = typeof import("../../vendor/widget-language.mjs");
let language: Promise<Language> | undefined;
/** Read on first use: most days, no widget is made. */
const load = (): Promise<Language> => (language ??= import("../../vendor/widget-language.mjs"));

export type State = Record<string, unknown>;

export interface Code {
  program: string;
  /** One statement each: `sum = Check(...)`. */
  checks: string[];
}

/** The AI gets this many at once. The rest usually come from the same mistake. */
const MOST_PROBLEMS = 6;
/** A board may have a hundred squares. Pressing more than this many tells nothing new. */
const MOST_PRESSED = 40;
/** The state in a message about a check that failed. */
const LONGEST_STATE = 600;

const CHECK = /^(\w+)\s*=\s*Check\s*\(([\s\S]*)\)\s*$/;
const short = (value: unknown) => {
  const text = JSON.stringify(value) ?? "nothing";
  return text.length > LONGEST_STATE ? `${text.slice(0, LONGEST_STATE)}…` : text;
};
const quoted = (names: string[]) => names.map((name) => `"${name}"`).join(", ");

/** The text of every statement, in order. */
function statements({ split, tokenize }: Language, text: string): { name: string; code: string }[] {
  return split(tokenize(text)).map(({ id, start, end }) => ({ name: id, code: text.slice(start, end).trim() }));
}

/** Take the checks out of what the AI wrote. */
export async function tidy(text: string): Promise<Code> {
  const all = statements(await load(), text);
  return {
    program: all.filter(({ code }) => !CHECK.test(code)).map(({ code }) => code).join("\n"),
    checks: all.filter(({ code }) => CHECK.test(code)).map(({ code }) => code),
  };
}

/** Put the lines that the AI wrote again into a widget. A check of the same name is replaced, too. */
export async function change(old: Code, text: string): Promise<Code> {
  const { mergeStatements } = await load();
  const changes = await tidy(text);
  const nameOf = (check: string) => CHECK.exec(check)?.[1];
  const checks = new Map([...old.checks, ...changes.checks].map((check) => [nameOf(check), check]));
  return { program: changes.program ? mergeStatements(old.program, changes.program) : old.program, checks: [...checks.values()] };
}

/** Start a program as the page does: with this state, and with what it sets up by itself at the start. */
async function start(code: string, state: State = {}): Promise<Program> {
  const { createProgram, library } = await load();
  const program = createProgram({ library, program: code, initialState: state });
  await settle(program);
  return program;
}

/** What a program starts with, for each `$name` that something in it uses. What it only sets up by itself isn't in it yet. */
export async function startOf(code: string): Promise<State> {
  const { createProgram, library } = await load();
  const running = createProgram({ library, program: code });
  running.dispose();
  const uses = (name: string) => code.split(name).slice(1).filter((rest) => !/^\w/.test(rest)).length > 1; // its own line, and one more
  return Object.fromEntries(Object.entries(running.state).filter(([name]) => uses(name)));
}

/** Setting one thing up can be what another one waits for. A few rounds are always enough. */
async function settle(program: Program): Promise<void> {
  for (let round = 0; round < 5 && (await program.tick("once")) > 0; round++);
}

/** Do this in the widget, and give what is in it then. Throws, in words for the AI, when it can't be done. */
export async function act(program: string, state: State, action: string): Promise<State> {
  const running = await start(program, state);
  try {
    await running.run(action);
    await running.tick("once");
    return running.state;
  } finally {
    running.dispose();
  }
}

/** What the AI is shown of a widget. */
export interface View {
  /** Everything that can be used now, in reading order, with the words next to it. */
  controls: Control[];
  /** Every `$name` with its value, also those that nobody has changed yet, and what is typed into a Form. */
  state: State;
  /**
   * It is Fiever's turn as things stand, with these words: a Timer that asks Fiever is running. A button that asks
   * is different: then the user wants help, and it can still be their own turn.
   */
  waits?: string;
}

/** For the AI, when what it saw is not how things are any more. */
export const CHANGED = "Something in the widget has changed since you looked, so nothing was done. Look at it as it is now, and decide again.";

/** Does this action ask Fiever something? */
const asks = (action: unknown) => ((action as { steps?: { type?: unknown }[] } | undefined)?.steps ?? []).some(({ type }) => type === "continue_conversation");
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * One running copy of a widget, from the moment the AI looks at it until it has acted in it.
 *
 *   look() ──▶ the AI thinks, for a second or more ──▶ follow(what is saved now) ──▶ use(steps) ──▶ state
 *
 * Why it stays the same copy: a control's id, such as "#rows.2:1", belongs to one running copy. In that copy it stays
 * with its item, also when the user deletes the row above it meanwhile. A new copy may give the same id to another
 * row. So ids are never saved, and what the user changed is brought into this copy.
 */
export class Live {
  private code: string;
  private program: Program;
  /** As it was when it started: what a `$name` holds that nobody has changed. */
  private first: State;
  /** What the AI saw last. Nothing yet, if it only knows the widget by name. */
  private seen: Control[] | undefined;
  /** How many copies came before this one. The AI may still have their ids in front of it. */
  private copies = 0;

  private constructor(code: string, program: Program) {
    this.code = code;
    this.program = program;
    this.first = program.state;
  }

  static async start(code: string, state: State): Promise<Live> {
    return new Live(code, await start(code, state));
  }

  dispose(): void {
    this.program.dispose();
  }

  get state(): State {
    return this.program.state;
  }

  /** The words of a running Timer that asks Fiever. Then the program can't go on without it. */
  get waits(): string | undefined {
    return this.program.timers.map(({ message }) => message?.trim()).find(Boolean);
  }

  /** For the AI: from now on, this is what it has seen. */
  look(): View {
    const { waits } = this;
    this.seen = this.controls;
    return { controls: this.seen, state: this.state, ...(waits ? { waits } : {}) };
  }

  /**
   * Bring in what is saved now. Throws when that is news for the AI: what it wanted may not be right any more. Only a
   * clock may change things, or Fiever could never do anything in a widget with one. Then `pick` looks more closely.
   */
  async follow(code: string, state: State): Promise<void> {
    const before = this.program;
    if (code !== this.code) {
      this.code = code;
      await this.restart(state);
    }
    const isNews = await this.put(state);
    const isNew = this.program !== before;
    if (this.seen && (isNew || (isNews && !this.hasClock))) throw new Error(CHANGED);
  }

  /** Give it these values, and what isn't among them is as at the start. True if that changed anything. */
  async put(state: State): Promise<boolean> {
    const [now, wanted] = [this.state, { ...this.first, ...state }];
    const other = [...new Set([...Object.keys(now), ...Object.keys(wanted)])].filter((name) => !same(now[name], wanted[name]));
    if (other.length === 0) return false;
    // What is typed into a Form has no $name to set it by.
    if (other.every((name) => name.startsWith("$") && name in wanted)) {
      await this.program.run(`Action([${other.map((name) => `@Set(${name}, ${JSON.stringify(wanted[name])})`).join(", ")}])`);
      await settle(this.program);
    } else await this.restart(state);
    return true;
  }

  /**
   * Use it as the user would: all steps or none. Throws, in words for the AI, when the widget doesn't allow one. Then
   * the caller puts back what was there. Gives what a pressed button asks Fiever, if one does.
   */
  async use(steps: ControlStep[]): Promise<string | undefined> {
    if (steps.length === 0) throw new Error("There is nothing to do. Give at least one step.");
    const isTurn = this.waits !== undefined;
    const broken = this.program.problems.length;
    const picked = steps.map((step) => this.pick(step));
    // Where two sides take turns, one step can end a turn. So there we look after each one, or Fiever could make its
    // own move and then the user's. Everywhere else, all of them are one call.
    const calls = this.takesTurns ? picked.map((step) => [step]) : [picked];
    let asked: string | undefined;
    for (const [i, call] of calls.entries()) {
      if (i > 0 && (this.waits !== undefined) !== isTurn) {
        throw new Error(`After "${steps[i - 1]!.control}" ${isTurn ? "your turn is over" : "it is your turn, and you are asked for that by itself"}. Leave out "${steps[i]!.control}".`);
      }
      const before = this.buttons;
      const { changed, actions } = await this.program.use(call);
      const questions = actions.filter(({ type }) => type === "continue_conversation").map((action) => action.humanFriendlyMessage?.trim()).filter(Boolean);
      // A button that is turned off sends its own words. But one that works can ask with its own words too, and be turned
      // off by that very press. So words that some button really asks with, before or after, are no sign of it.
      const after = this.buttons;
      const isOff = (words: string) => (before.without.has(words) || after.without.has(words)) && !before.asked.has(words) && !after.asked.has(words);
      const idle = questions.find((words) => isOff(words!));
      if (idle) throw new Error(`"${idle}" can't be used now: it has nothing to do.`);
      const question = questions.at(-1);
      if (!changed && call.at(-1)!.value === undefined) {
        const name = steps[calls.length > 1 ? i : steps.length - 1]!.control;
        throw new Error(question ? `"${name}" only asks you, so it isn't yours to press.` : `Pressing "${name}" changed nothing, so the widget doesn't allow it now.`);
      }
      asked = question ?? asked;
      await settle(this.program);
    }
    const problem = this.program.problems[broken];
    if (problem) throw new Error(`That broke the widget: ${problem.message}`);
    return asked;
  }

  /**
   * Which control the AI means: the one it saw. A name can mean another one by now: of two called "Delete", the user
   * may have used one. What it didn't see, such as a button that comes up by an earlier step, goes by its name.
   */
  private pick(step: ControlStep): ControlStep {
    const now = this.controls;
    let { control } = step;
    // `Delete #rows.2:1`: the name and its id together say the same as the id. `isWith`: do these two belong together?
    const [, name, id] = /^["']?(.+?)["']?\s+(#\S+)$/.exec(control) ?? [];
    const isWith = (one: Control) => one.name === name && (one.id === id || !this.seen);
    if (id && !now.some((one) => one.name === control) && (this.seen ?? now).some(isWith)) control = id;
    const isId = control.startsWith("#") && !now.some(({ name }) => name === control);
    if (isId && !this.seen?.some(({ id }) => id === control)) throw new Error(`"${control}" is not from the list as it is now. Look at it again.`);
    const seen = (this.seen ?? now).filter(({ id, name }) => (isId ? id : name) === control);
    if (seen.length > 1 && now.filter(({ name }) => name === control).length !== seen.length) throw new Error(CHANGED);
    if (seen.length !== 1) return { ...step, control };
    const [before, after] = [seen[0]!, now.find(({ id }) => id === seen[0]!.id)];
    // A row that the AI saw in the copy before this one. Here its id can mean another row (see `controls`).
    if (before.id.includes(":") && !before.id.endsWith(this.mark)) throw new Error(CHANGED);
    if (after && this.wordsOf(after) !== this.wordsOf(before)) throw new Error(CHANGED);
    return { ...step, control: before.id.endsWith(this.mark) ? before.id.slice(0, before.id.length - this.mark.length) : before.id };
  }

  /**
   * Everything that can be used now. In a new copy, an id such as "#rows.2:1" can mean another row than before. So it
   * gets a mark, "#rows.2:1~1", and an id from the copy before it is in no list any more.
   */
  private get controls(): Control[] {
    const { without, withOne } = this.buttons;
    return this.program.controls
      .filter(({ kind, name }) => kind !== "button" || !without.has(name) || withOne.has(name))
      .map((control) => (control.id.includes(":") ? { ...control, id: control.id + this.mark } : control));
  }

  private get mark(): string {
    return this.copies > 0 ? `~${this.copies}` : "";
  }

  /**
   * The words on the Buttons, by whether they have an action. In a chat, one without sends its words to the AI. In a
   * widget it is turned off, and panel/src/controls.ts does the same on the page. `asked`: what those with an action
   * ask Fiever, in the words of @ToAssistant("...").
   */
  private get buttons(): { without: Set<string>; withOne: Set<string>; asked: Set<string> } {
    const all = this.program.elements.filter(({ typeName }) => typeName === "Button");
    const words = (has: boolean) => new Set(all.filter(({ props }) => (props.action != null) === has).map(({ props }) => String(props.label ?? "").trim()));
    const steps = all.flatMap(({ props }) => (props.action as { steps?: { message?: unknown }[] } | null)?.steps ?? []);
    return { without: words(false), withOne: words(true), asked: new Set(steps.map(({ message }) => String(message ?? "").trim())) };
  }

  /** What stands on a control and next to it. A clock counts, so while one runs, other numbers are no other words. */
  private wordsOf({ name, near = "" }: Control): string {
    const words = `${name}\n${near}`;
    return this.hasClock ? words.replace(/\d+/g, "0") : words;
  }

  private get hasClock(): boolean {
    return this.program.timers.some(({ seconds }) => seconds > 0);
  }

  /** Does it hand over to Fiever at some time, now or later? */
  private get takesTurns(): boolean {
    return this.program.elements.some(({ typeName, props }) => typeName === "Timer" && asks(props.action));
  }

  /** Go on with a new copy. The AI has to look again, and the ids of rows that it knows don't count any more. */
  private async restart(state: State): Promise<void> {
    this.copies++;
    this.program.dispose();
    this.program = await start(this.code, state);
    this.first = this.program.state;
  }
}

/** Everything that is wrong with a widget. `state` is what is in it now, so a change must work with that too. */
export async function findProblems({ program, checks }: Code, state: State = {}): Promise<string[]> {
  const found = new Set<string>();
  const { library } = await load();
  if (!/^\s*root\s*=/m.test(program)) return ["There is no root. A new widget has to be written whole, starting with root."];

  // tidy() takes the checks out of the program, so "there is no such statement" would only puzzle the AI.
  const named = new Set(checks.map((check) => CHECK.exec(check)?.[1]));
  const hear = (running: Program, when = "") => {
    // The program runs, but the user would read "[object Object]". Only the page's own words count, not what is saved.
    for (const { typeName, statementId, props } of running.elements) {
      const isObject = typeName === "Text" && typeof props.text === "object" && props.text !== null;
      if (isObject || Object.values(props).some((value) => typeof value === "string" && value.includes("[object Object]"))) {
        found.add(`${statementId ?? typeName} shows a whole object as text. Use one value of it, such as item.name, and a part such as Text(...) as it is, not inside another Text.`);
      }
    }
    for (const { message, hint, statementId } of running.problems) {
      const check = [...named].find((name) => name && message.includes(`"${name}"`) && !program.includes(`\n${name} =`));
      if (check) {
        found.add(`${check} is a Check, which is no part of the page: take it out of the list of root, or of the part it is in.`);
        continue;
      }
      const [words, more] = [`${statementId ? `${statementId}: ` : ""}${message}`, hint ? `. ${hint}` : ""];
      if (!found.has(words + more)) found.add(words + when + more); // it is there from the start, so no tap brought it up
    }
  };
  const first = await start(program, state);
  hear(first);
  // A $name that the program no longer sets can still have its value from before, and then nobody misses it. It would
  // never change again. Without that value, the renderer sees it.
  const empty = await start(program);
  for (const { code, statementId, message, hint } of empty.problems) {
    if (code === "unset-state") found.add(`${statementId}: ${message}${hint ? `. ${hint}` : ""}`);
  }
  empty.dispose();
  if (first.elements.length === 0) found.add("Nothing is shown: root has no parts.");
  for (const name of first.unused) found.add(`Nothing uses ${name}, so it does nothing. Put it in the list of root or of another part, also when it is a Timer.`);
  for (const problem of badStarts(program, first, Object.keys(library.functions ?? {}))) found.add(problem);

  const targets = first.targets.slice(0, MOST_PRESSED);
  // Let its clocks run for a moment, then press everything once, each time from the start.
  for (let i = 0; i < 3; i++) await first.tick();
  hear(first, " after a few ticks of a Timer");
  first.dispose();
  for (const target of targets) {
    const running = await start(program, state);
    await running.tap(target);
    hear(running, ` after a tap on "${target}"`);
    running.dispose();
  }

  // A check of a program that doesn't run says nothing.
  if (found.size === 0) for (const check of checks) for (const problem of await tryCheck(program, check)) found.add(problem);
  return [...found].slice(0, MOST_PROBLEMS);
}

/** Two traps of the language that raise no error: they only make a widget that starts empty, or loses its state. */
function badStarts(program: string, running: Program, functions: string[]): string[] {
  const problems: string[] = [];
  for (const [, name, value] of program.matchAll(/^\s*(\$\w+)\s*=(?!=)(.*)$/gm)) {
    const used = functions.find((f) => value!.includes(`@${f}(`));
    if (used) problems.push(`${name} can't start with @${used}. Write ${name} = null and a Timer(0, @Set(${name}, ...), ${name} == null) in root's list.`);
  }
  for (const { typeName, props } of running.elements) {
    if (typeName === "Timer" && props.seconds === 0 && props.running === undefined) {
      problems.push("A Timer of 0 seconds needs its third argument, such as $deck == null. Without it, it starts the widget over each time it is opened.");
    }
  }
  return problems;
}

/** "It compares 12100.000000000002 with 12100. ": without the numbers, the AI can only guess what is wrong. */
function sidesOf(running: Program, args: string): string {
  // Only what stands outside quotes and brackets counts. The rest is blanked, so the places stay the same.
  let [depth, quoted, outside] = [0, false, ""];
  for (let i = 0; i < args.length; i++) {
    const ch = args[i]!;
    if (quoted && ch === "\\") {
      outside += "  ";
      i++;
      continue;
    }
    if (ch === '"') quoted = !quoted;
    else if (!quoted && "([{".includes(ch)) depth++;
    else if (!quoted && ")]}".includes(ch)) depth--;
    outside += quoted || depth > 0 ? " " : ch;
  }
  const from = outside.lastIndexOf(",") + 1; // the last argument is what must be true
  const compared = [...outside.slice(from).matchAll(/[=!<>]=|[<>]/g)];
  if (compared.length !== 1) return ""; // several, joined with && or ||
  const at = from + compared[0]!.index;
  try {
    const [left, right] = [args.slice(from, at), args.slice(at + compared[0]![0].length)].map((side) => short(running.read(side.trim())));
    return `It compares ${left} with ${right}. `;
  } catch {
    return "";
  }
}

/** Run one check. Gives what went wrong, or nothing. */
async function tryCheck(program: string, check: string): Promise<string[]> {
  const [, name, args] = CHECK.exec(check)!;
  const title = `Check ${name}`;
  let running: Program | undefined;
  const readArgs = () => running!.read(`[${args}]`) as unknown[];
  try {
    running = await start(program);
    const [what, given, taps] = readArgs();
    running.dispose();
    const from = Object.entries((given ?? {}) as State).map(([key, value]) => [key.startsWith("$") ? key : `$${key}`, value]);
    running = await start(program, Object.fromEntries(from));
    for (const tap of [taps ?? []].flat()) {
      if (typeof tap === "number") {
        for (let i = 0; i < Math.min(tap, 500); i++) await running.tick();
      } else if (!(await running.tap(String(tap)))) {
        return [`${title} ("${what}"): nothing that can be tapped is called "${tap}" at that point. There is ${quoted(running.targets.slice(0, 30)) || "nothing"}.`];
      }
      await running.tick("once");
    }
    const [, , , result] = readArgs();
    if (running.problems.length > 0) return [`${title} ("${what}"): ${running.problems[0]!.message}`];
    if (result === true) return [];
    return [`${title} ("${what}") is not true. ${sidesOf(running, args!)}The state then was ${short(running.state)}. Correct whichever is wrong, the widget or the check.`];
  } catch (error) {
    return [`${title}: ${error instanceof Error ? error.message : String(error)}`];
  } finally {
    running?.dispose();
  }
}
