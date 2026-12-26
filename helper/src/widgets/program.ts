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
 *   look(...)             what can be pressed and filled in now, and whether the program waits for Fiever
 *   press(...)            presses and fills in, as the user would, so the widget's own rules decide what is allowed
 *
 * A check is one line that the AI writes with the widget. It is never drawn:
 *
 *   sum = Check("7 + 5 is 12", {}, ["7", "+", "5", "="], $shown == "12")
 *               what          the state to start from   what to tap   what must be true then
 */
import type { Element, Program } from "../../vendor/widget-language.mjs";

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
/** So many things to press are listed for the AI. A big board fits. */
const MOST_LISTED = 120;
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

/** Start a program as the page does: with this state, and with what it sets up by itself at the start. `asked` hears `@ToAssistant`. */
async function start(code: string, state: State = {}, asked: (words: string) => void = () => {}): Promise<Program> {
  const { createProgram, library } = await load();
  const onAction = ({ type, humanFriendlyMessage: words }: { type?: unknown; humanFriendlyMessage?: unknown }) => {
    if (type === "continue_conversation" && typeof words === "string" && words.trim()) asked(words.trim());
  };
  const program = createProgram({ library, program: code, initialState: state, onAction });
  // Setting one thing up can be what another one waits for. A few rounds are always enough.
  for (let round = 0; round < 5 && (await program.tick("once")) > 0; round++);
  return program;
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

/** What there is to press and to fill in, as the user sees it now. */
export interface View {
  /** Every button, switch and tappable part in reading order. The first is number 1. */
  things: { name: string; ready: boolean }[];
  /** The fields that are on the page. `takes` says what fits, in words for the AI. */
  fields: { name: string; takes: string }[];
  /** Every `$name` with its value, also those that nobody has changed yet. */
  state: State;
  /**
   * It is Fiever's turn as things stand, with these words: a Timer that asks Fiever is running. A button that asks
   * is different: then the user wants help, and it can still be their own turn.
   */
  waits?: string;
}

export async function look(program: string, state: State): Promise<View> {
  const running = await start(program, state);
  try {
    const things = pressables(running).map(({ name, ready }) => ({ name, ready }));
    const waits = waitsFor(running);
    return { things, fields: fieldsOf(running).map(({ name, takes }) => ({ name, takes })), state: running.state, ...(waits ? { waits } : {}) };
  } finally {
    running.dispose();
  }
}

/**
 * Use the widget as the user would. Each line is a name to press, `#3` for the third thing, or `$name = value` for a field.
 * It is all or nothing: throws, in words for the AI, at the first line that the widget doesn't allow. `asked` is
 * what a button asked Fiever because of it.
 */
export async function press(program: string, state: State, lines: string[]): Promise<{ state: State; asked: string[] }> {
  if (lines.length === 0) throw new Error("There is nothing in the block. Write one thing to press on each line.");
  const asked: string[] = [];
  const running = await start(program, state, (words) => asked.push(words));
  asked.length = 0; // what it asks at the start is not because of a press
  try {
    const isTurn = waitsFor(running) !== undefined;
    for (const [i, line] of lines.entries()) {
      // One block is for one side. Or Fiever could make its own move and then the user's, or the other way round.
      if (i > 0 && (waitsFor(running) !== undefined) !== isTurn) {
        throw new Error(`After "${lines[i - 1]}" ${isTurn ? "your turn is over" : "it is your turn, and you are asked for that by itself"}. Leave out "${line}".`);
      }
      const field = /^\$(\w+)\s*=(?!=)\s*([\s\S]+)$/.exec(line);
      if (field) await fillIn(running, `$${field[1]}`, field[2]!);
      else await pressOne(running, line);
      const problem = running.problems[0];
      if (problem) throw new Error(`"${line}" broke the widget: ${problem.message}`);
    }
    const waits = waitsFor(running);
    return { state: running.state, asked: asked.filter((words) => words !== waits) };
  } finally {
    running.dispose();
  }
}

/** The words of a running Timer that asks Fiever. Then the program can't go on without it. */
function waitsFor(running: Program): string | undefined {
  for (const { typeName, props } of running.elements) {
    if (typeName !== "Timer" || (props.running !== undefined && !props.running)) continue;
    const { steps } = (props.action ?? {}) as { steps?: { type?: unknown; message?: unknown }[] };
    const words = steps?.find(({ type }) => type === "continue_conversation")?.message;
    if (typeof words === "string" && words.trim()) return words.trim();
  }
  return undefined;
}

/**
 * The label of a button, the name of a 3D part. The renderer has the same rule (`targets`), but leaves out what can't
 * be pressed now and what has no words on it, such as an empty square. Those can still be pressed by number.
 */
function pressables(running: Program): { name: string; ready: boolean; element: Element }[] {
  return running.elements.flatMap((element) => {
    const { label, options, onClick, onSwitch, action } = element.props;
    const name = String(label ?? (options as { name?: unknown } | undefined)?.name ?? element.statementId ?? "");
    const act = onClick ?? onSwitch ?? action;
    const isPlan = typeof act === "object" && act !== null && Array.isArray((act as { steps?: unknown }).steps);
    if (element.typeName === "Timer" || (!isPlan && element.typeName !== "Toggle")) return [];
    return [{ name, ready: !isPlan || (act as { steps: unknown[] }).steps.length > 0, element }];
  });
}

async function pressOne(running: Program, line: string): Promise<void> {
  const all = pressables(running);
  const said = line.replace(/^(["'`])(.*)\1$/, "$2").trim();
  const number = /^#(\d+)\b/.exec(said)?.[1];
  const found = number ? all.slice(Number(number) - 1, Number(number)) : all.filter(({ name }) => name === said);
  const ready = found.filter((thing) => thing.ready);
  const can = `Can be pressed now: ${listed(all) || "nothing"}.`;
  if (found.length === 0) throw new Error(`There is no "${said}". ${can}`);
  if (ready.length === 0) throw new Error(`"${said}" can't be pressed now. ${can}`);
  if (ready.length > 1) throw new Error(`There are ${ready.length} called "${said}". Write the number of the one you mean. ${can}`);

  // The renderer presses the first thing with a name. Two can have the same one, so this one gets its own for a moment.
  const { element, name } = ready[0]!;
  const key = element.props.label === undefined ? "options" : "label";
  const before = element.props[key];
  const own = "\u0000this one";
  element.props[key] = key === "label" ? own : { ...(before as object | undefined), name: own };
  const [had, asks] = [JSON.stringify(running.state), JSON.stringify(element.props).includes('"continue_conversation"')];
  try {
    await running.tap(own);
  } finally {
    element.props[key] = before;
  }
  await running.tick("once");
  if (JSON.stringify(running.state) === had) {
    throw new Error(asks ? `"${name}" only asks you, so it isn't yours to press. ${can}` : `Pressing "${name}" changed nothing, so the widget doesn't allow it now. ${can}`);
  }
}

/** Text fields, sliders and lists to choose from. A switch is pressed. Only what is bound to a `$name` can be filled in. */
function fieldsOf(running: Program): { name: string; takes: string; fits: (value: unknown) => boolean }[] {
  return running.elements.flatMap(({ typeName, props }) => {
    const name = (props.value as { target?: unknown } | undefined)?.target;
    if (typeof name !== "string") return [];
    if (typeName === "Input") return [{ name, takes: "text", fits: (value) => typeof value === "string" }];
    if (typeName === "Slider") {
      const [min, max] = [Number(props.min ?? 0), Number(props.max ?? 1)];
      return [{ name, takes: `a number from ${min} to ${max}`, fits: (value) => typeof value === "number" && value >= min && value <= max }];
    }
    if (typeName !== "Select") return [];
    const choices = ((props.items ?? []) as { props?: { value?: unknown } }[]).map((item) => item.props?.value);
    return [{ name, takes: `one of ${quoted(choices.map(String))}`, fits: (value) => choices.includes(value) }];
  });
}

async function fillIn(running: Program, name: string, text: string): Promise<void> {
  const fields = fieldsOf(running);
  const field = fields.find((one) => one.name === name);
  if (!field) throw new Error(`${name} isn't a field on the page now, so it can't be filled in. ${fields.length > 0 ? `There is ${fields.map((one) => `${one.name} (${one.takes})`).join(", ")}.` : "There are none."}`);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(`${name} takes ${field.takes}. Write text in "double quotes".`);
  }
  if (!field.fits(value)) throw new Error(`${name} takes ${field.takes}.`);
  await running.run(`@Set(${name}, ${JSON.stringify(value)})`);
  await running.tick("once");
}

/** `#3 "Add"`: everything that can be pressed now, with its number among all there is. */
export const listed = (things: View["things"]): string =>
  things.flatMap(({ name, ready }, i) => (ready ? [`#${i + 1} "${name}"`] : [])).slice(0, MOST_LISTED).join(", ");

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
      found.add(`${statementId ? `${statementId}: ` : ""}${message}${when}${hint ? `. ${hint}` : ""}`);
    }
  };
  const first = await start(program, state);
  hear(first);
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
