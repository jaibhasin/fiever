// widget-language.d.mts: hand-written types for the few things we use from the renderer's language.
// Fits in: src/widgets/program.ts. scripts/update-renderer.sh builds the .mjs file beside it.

/** One mistake in a program, in words an AI can act on. */
export interface Problem {
  /** What kind it is, such as "unset-state": a `$name` that nothing sets. */
  code: string;
  message: string;
  /** What to do about it. */
  hint?: string;
  /** The name of the statement it is in. */
  statementId?: string;
}

/** One part on the page, with its values worked out. */
export interface Element {
  typeName: string;
  statementId?: string;
  props: Record<string, unknown>;
}

/** Something in a running program that can be used now. */
export interface Control {
  /** Means this control as long as this copy of the program runs, also when a list changes. Never save it. */
  id: string;
  kind: "button" | "toggle" | "input" | "select" | "slider" | "tab" | "part";
  /** Its words on the page. Two can have the same. */
  name: string;
  /** What a person sees next to it: the rest of its row, or the text above it. */
  near?: string;
  /** What it holds now. A tab is true when it is open. */
  value?: string | number | boolean | null;
  /** For a slider. */
  min?: number;
  max?: number;
  step?: number;
  /** For a select. */
  choices?: { value: string; label: string }[];
  /** For an input: what its Form checks. */
  rules?: Record<string, unknown>;
}

/** One thing to do: press a control, or with a value, fill it in. */
export interface ControlStep {
  /** An id, or a name that only one control has. */
  control: string;
  value?: string | number | boolean;
}

/** A program that runs without a page. Nothing happens in it by itself. */
export interface Program {
  readonly problems: readonly Problem[];
  readonly state: Record<string, unknown>;
  /** Statements that nothing shows or uses. */
  readonly unused: string[];
  readonly elements: Element[];
  /** What can be tapped now, by name. */
  readonly targets: string[];
  /** Everything that can be used now, in reading order. */
  readonly controls: Control[];
  /** The Timers that are running. `message` is what one says to the AI when it goes off. */
  readonly timers: { id: string; seconds: number; waiting: boolean; message?: string }[];
  read(expression: string): unknown;
  run(action: string): Promise<void>;
  /** Do these as a person would, all or none. Rejects with words that an AI can act on. `actions`: what it asked the app. */
  use(steps: ControlStep[]): Promise<{ changed: boolean; actions: { type?: unknown; humanFriendlyMessage?: string }[] }>;
  tap(name: string): Promise<boolean>;
  tick(once?: "once"): Promise<number>;
  dispose(): void;
}

export interface Library {
  functions?: Record<string, unknown>;
}
/** The renderer's parts, by name and arguments only, and its functions. */
export const library: Library;
export function createProgram(options: {
  library: Library;
  program: string;
  initialState?: Record<string, unknown>;
}): Program;
/** Put changed statements into a program. `name = null` takes one out, and what nothing uses any more goes too. */
export function mergeStatements(program: string, changes: string): string;
export interface Token {
  t: number;
}
export function tokenize(program: string): Token[];
export function split(tokens: Token[]): { id: string; start: number; end: number }[];
