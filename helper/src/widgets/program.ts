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
 *
 * A check is one line that the AI writes with the widget. It is never drawn:
 *
 *   sum = Check("7 + 5 is 12", {}, ["7", "+", "5", "="], $shown == "12")
 *               what          the state to start from   what to tap   what must be true then
 */
import type { Program } from "../../vendor/widget-language.mjs";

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

/** Everything that is wrong with a widget. `state` is what is in it now, so a change must work with that too. */
export async function findProblems({ program, checks }: Code, state: State = {}): Promise<string[]> {
  const found = new Set<string>();
  const { library } = await load();
  if (!/^\s*root\s*=/m.test(program)) return ["There is no root. A new widget has to be written whole, starting with root."];

  const hear = (running: Program, when = "") => {
    for (const { message, hint, statementId } of running.problems) {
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
    return [`${title} ("${what}") is not true. The state then was ${short(running.state)}. Correct whichever is wrong, the widget or the check.`];
  } catch (error) {
    return [`${title}: ${error instanceof Error ? error.message : String(error)}`];
  } finally {
    running?.dispose();
  }
}
