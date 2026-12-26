// widget-language.d.mts: hand-written types for the few things we use from the renderer's language.
// Fits in: src/widgets/program.ts. scripts/update-renderer.sh builds the .mjs file beside it.

/** One mistake in a program, in words an AI can act on. */
export interface Problem {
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

/** A program that runs without a page. Nothing happens in it by itself. */
export interface Program {
  readonly problems: readonly Problem[];
  readonly state: Record<string, unknown>;
  /** Statements that nothing shows or uses. */
  readonly unused: string[];
  readonly elements: Element[];
  /** What can be tapped now, by name. */
  readonly targets: string[];
  read(expression: string): unknown;
  run(action: string): Promise<void>;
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
  /** A button or a timer asked for something that the program can't do itself. `@ToAssistant` is "continue_conversation". */
  onAction?: (event: { type?: unknown; humanFriendlyMessage?: unknown }) => void;
}): Program;
/** Put changed statements into a program. `name = null` takes one out, and what nothing uses any more goes too. */
export function mergeStatements(program: string, changes: string): string;
export interface Token {
  t: number;
}
export function tokenize(program: string): Token[];
export function split(tokens: Token[]): { id: string; start: number; end: number }[];
