// play.ts: what makes a drawing something you can play with. It keeps the true state, answers every tap at
// once, and decides which taps Fiever hears about.
//
//   the AI's lines ──▶ pacer ──▶ program()   Board and Quiz lines become squares, pieces, labels and questions
//   a tap ──▶ touch.ts ──▶ tap() ──▶ the drawing changes right away
//                               └──▶ post({did, note}) ──▶ the Mac app ──▶ the AI answers a second later
//
// What can be worked out here (a legal move, right or wrong, a switch, a slider) happens here, because
// waiting for an AI after each tap would feel broken. The AI gets what only it can do: choosing its move,
// an explanation, a change to the scene.
//
// An AI wrote the scene, so a tap must never do harm: it can change the drawing's own values or ask Fiever
// for an answer, and nothing else. There is no browser in here, so the tests can play whole games.

import { Board, type Side } from "./board.ts";
import { drawBoard, pieceId, squareId, squareOf } from "./boardDrawing.ts";
import { inSentence, labelsIn, nameOf, reachable, wordsOf } from "./program.ts";
import { Quiz, readQuestions } from "./quiz.ts";
import { isRef, readCall, readState, type Value } from "./words.ts";

/** What the Mac app is told. `did` asks Fiever for an answer; without it, only the note is new. */
export interface Report {
  note: string;
  did?: string;
}

export type Press = "undo" | "again" | "help" | "end";

/** The strip under the drawing. */
export interface Status {
  text: string;
  /** What the last tap came to, in a line above. */
  above?: string;
  /** For VoiceOver only: what everybody else sees on the board. */
  aloud?: string;
  /** Whose colour the dot has, when a side is to move. */
  dot?: string;
  good?: boolean;
  thinking?: boolean;
  buttons?: Press[];
}

export interface PlayHost {
  post(report: Report): void;
  /** Something changed: draw the program again. */
  redraw(): void;
  status(status: Status | null): void;
  /** Light up a part for a moment. */
  flash(id: string, tone: "right" | "wrong"): void;
  /** A piece was just played: let it fall into place. */
  land(id: string, height: number): void;
  /** A part was tapped to ask about it: keep it lit and offer that, or stop doing so. */
  select(about: { id: string; words: string } | null): void;
  /** Run this after `ms`. Gives back a way to stop it. */
  later(ms: number, run: () => void): () => void;
}

/** One tap, as touch.ts found it. */
export interface Tap {
  /** The names of the tapped part and of everything it sits in, from the inside out. */
  ids: string[];
  /** Runs the part's own action, if the AI gave it one. */
  act?: () => void;
}

/** A line that does something once, instead of drawing a part. */
export const isEvent = (code: string): boolean => /^\s*\w+\s*=\s*(?:Move|Quiz)\(/.test(code);
const BOARD = /^\s*\w+\s*=\s*Board\(/;
const FIGURE = /^\s*\w+\s*=\s*Figure\(/;
/** Up to where the list of a Figure's parts starts. */
const FIGURE_LIST = /^\s*\w+\s*=\s*Figure\((?:\s*(?:"(?:[^"\\]|\\.)*"|null)\s*,)?\s*\[/;
const ACTION = /@(?:Set|Reset|ToAssistant)\(/;
const CONTROL = /^\s*\w+\s*=\s*(?:Slider|Toggle|Button|Select)\(/;

/** Long enough to look like a decision, short enough not to feel stuck. */
const OWN_MOVE_MS = 450;
/** A slider sends dozens of values a second. Only where it comes to rest matters. */
const QUIET_MS = 250;
/** After this long, "this" no longer means the part that was tapped. */
const FORGET_TAP_MS = 45_000;
const LONGEST_NOTE = 1400;
const LONGEST_DID = 300;
const short = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

export class Play {
  private readonly host: PlayHost;
  private board: Board | undefined;
  /** The AI's line for that board, so it is read again only when it changes. */
  private boardLine: string | undefined;
  private quiz: Quiz | undefined;
  private labels: { id: string; part: string; words: string }[] = [];
  /** Parts with an action of their own. */
  private actions: string[] = [];
  private hasControls = false;
  /** The `$values` as they are now, moved by the user or by Fiever. */
  private values: { [name: string]: unknown } = {};
  /** Values Fiever has just written, which win over what the user set. Handed out once. */
  private forced: { [name: string]: Value } | undefined;
  private selected: { id: string; words: string } | undefined;
  private touched = false;
  /** Moves and quizzes that have been spoken of, but aren't on the page yet. */
  private events: string[] = [];
  /** Pieces to let fall as soon as they are drawn. */
  private falling: { id: string; height: number }[] = [];
  /** How often Fiever was asked for an answer, and whether it still owes one. */
  private asked = 0;
  private waiting = false;
  private lastNote: string | undefined = "";
  private stopOwnMove: (() => void) | undefined;
  private stopReport: (() => void) | undefined;
  private stopSelected: (() => void) | undefined;

  constructor(host: PlayHost) {
    this.host = host;
  }

  // ---- lines from the AI ----

  /** A line has just appeared. True if it is an event, which is not part of the drawing. */
  reveal(code: string, isNewDrawing: boolean): boolean {
    if (isEvent(code)) this.events.push(code);
    const state = code.trimStart().startsWith("$") ? readState(code) : undefined;
    if (state) {
      this.values[state.name] = state.value;
      if (!isNewDrawing) (this.forced ??= {})[state.name] = state.value;
    }
    return isEvent(code);
  }

  /** The program for the renderer. `whole`: the answer is over, so a part that isn't there never comes. */
  program(text: string, whole = true): string {
    let codes = text.split("\n");
    const shown = reachable(codes);
    this.labels = labelsIn(codes);
    this.actions = codes.filter((code) => ACTION.test(code) && !CONTROL.test(code)).map((code) => nameOf(code)!).filter((id) => shown.has(id));
    this.hasControls = codes.some((code) => CONTROL.test(code) && shown.has(nameOf(code)!));
    this.readBoard(codes.filter((code) => BOARD.test(code) && shown.has(nameOf(code)!)).at(-1));
    for (const code of this.events.splice(0)) this.happen(code);
    if (whole) this.quiz?.keep(shown);
    if (this.quiz?.size === 0) this.quiz = undefined;
    codes = codes.filter((code) => !BOARD.test(code));
    if (this.board) codes = withBoard(codes, this.board);
    if (this.quiz) codes = withNames(codes, this.quiz, this.labels);
    return codes.join("\n");
  }

  /** The program is on the page now. */
  drawn(): void {
    for (const { id, height } of this.falling.splice(0)) this.host.land(id, height);
    if (this.selected) this.host.select(this.selected);
    this.refresh();
    this.reportSoon();
  }

  private readBoard(line: string | undefined): void {
    if (line === this.boardLine) return;
    this.boardLine = line;
    const call = line === undefined ? undefined : readCall(line);
    if (!call) return void (this.board = undefined);
    const [first] = call.args;
    const options = first && typeof first === "object" && !Array.isArray(first) && !isRef(first) ? first : {};
    if (this.board?.name !== call.name || !this.board.restyle(options)) this.board = new Board(call.name, options);
  }

  private happen(code: string): void {
    const { type, args } = readCall(code) ?? { type: "", args: [] };
    if (type === "Quiz") {
      const questions = readQuestions(args[0]);
      this.quiz = questions.length > 0 ? new Quiz(questions) : undefined;
      this.select(undefined);
    }
    const { board } = this;
    if (type !== "Move" || !board) return;
    const what = typeof args[0] === "string" ? args[0].trim().toLowerCase() : "";
    if (what === "undo") board.undo();
    else if (what === "new") board.restart();
    else if (args[1] === "user") this.put(board.cellOf(what), "user"); // said aloud
    // A move that isn't allowed becomes a good one, so the game never hangs or bends its rules.
    else if (!this.put(board.cellOf(what), "fiever")) this.put(board.goodMoves()[0], "fiever");
  }

  /** Values that must win over the user's, once. For the renderer's `initialState`. */
  takeForced(): { [name: string]: Value } | undefined {
    const { forced } = this;
    this.forced = undefined;
    return forced;
  }

  /** The values as they are, to start a fresh renderer with. */
  allValues(): { [name: string]: unknown } {
    return { ...this.values };
  }

  /** A new drawing takes the place of the old one. */
  forget(): void {
    this.stopOwnMove?.();
    this.board = this.boardLine = this.quiz = this.forced = undefined;
    this.values = {};
    this.falling = [];
    this.touched = this.waiting = false;
    this.select(undefined);
    this.host.status(null);
    // The helper has forgotten the old state by itself, so even the same words are news to it.
    if (this.lastNote) this.lastNote = undefined;
  }

  // ---- the user ----

  /** Is there something to play with? Then it must work also while Fiever is still talking. */
  get isPlayable(): boolean {
    return this.board !== undefined || this.quiz !== undefined || this.hasControls || this.actions.length > 0;
  }

  /** Would a tap on this do something? Then it lights up under the pointer. */
  invites({ ids, act }: Tap): boolean {
    if (this.quiz?.now) return ids.length > 0;
    const cell = this.squareIn(ids);
    if (cell !== undefined) return this.board!.turn === "user" && this.board!.free().includes(this.board!.landing(cell)!);
    return act !== undefined || this.partIn(ids) !== undefined;
  }

  /** Everything a tap can be meant for, for people who don't use a pointer. */
  targets(): { id: string; words: string }[] {
    const { board, quiz } = this;
    if (quiz?.now) return quiz.all.map(({ part, name }) => ({ id: part, words: name })).sort((a, b) => a.words.localeCompare(b.words));
    if (board?.turn === "user") {
      return board.free().map((cell) => ({
        id: squareId(board, cell),
        words: board.rules.drop ? `Column ${board.cellName(cell)[0]!.toUpperCase()}` : `Square ${board.cellName(cell).toUpperCase()}`,
      }));
    }
    const parts = [...this.actions, ...this.labels.map(({ part }) => part)];
    return [...new Set(parts)].map((id) => ({ id, words: this.called(id) }));
  }

  /** The squares worth a glint, so the user sees that they can be tapped. */
  inviting(): string[] {
    const { board } = this;
    return board && board.moves.length === 0 && board.turn === "user" ? board.free().map((cell) => squareId(board, cell)) : [];
  }

  tap({ ids, act }: Tap): void {
    if (this.quiz?.now) return this.answer(this.quiz.tap(ids, this.partIn(ids) ?? { id: ids[0] ?? "", name: "something else" }));
    const cell = this.squareIn(ids);
    if (cell !== undefined) return this.tapSquare(cell);
    if (act) {
      this.touched = true;
      this.select(undefined);
      act();
      return this.refresh();
    }
    const part = this.partIn(ids);
    this.select(part && { id: part.id, words: inSentence(part.name) });
  }

  press(button: Press): void {
    const { board, quiz } = this;
    if (button === "help") return this.answer(quiz?.help());
    if (button === "end") this.quiz = undefined;
    else if (button === "again" && quiz) quiz.again();
    else if (button === "again") board?.restart();
    else if (this.waiting || !board?.undo()) return;
    if (button === "again" && !quiz && board?.turn === "fiever") this.tell("started a new game, and you go first");
    this.changed();
  }

  /** One question of the quiz was answered. */
  private answer(outcome: { part: string; tone: "right" | "wrong" } | undefined): void {
    if (!outcome) return;
    this.touched = true;
    this.host.flash(outcome.part, outcome.tone);
    if (!this.quiz!.now) this.tell(this.quiz!.outcome);
    this.changed();
  }

  private tapSquare(cell: number): void {
    const board = this.board!;
    if (board.turn === "fiever" && !board.result()) return; // the strip says so
    if (!this.put(board.landing(cell), "user")) {
      if (!board.result()) this.host.flash(squareId(board, cell), "wrong");
      return;
    }
    this.host.redraw(); // first of all: a tap has to land at once
    const result = board.result();
    const end = !result ? "" : result.winner === "user" ? ", and won the game" : ", and the game ends in a draw";
    this.tell(`played ${board.cellName(board.moves.at(-1)!.cell)}${end}`);
  }

  private put(cell: number | undefined, side: Side): boolean {
    const board = this.board!;
    if (!board.play(cell, side)) return false;
    this.stopOwnMove?.();
    this.falling.push({ id: pieceId(board, board.moves.length - 1), height: board.rules.drop ? Math.floor(cell! / board.rules.cols) + 1.2 : 1.1 });
    return true;
  }

  /** "Ask about the turbine" was clicked. */
  askAbout(): void {
    if (this.selected) this.tell(`tapped the ${this.selected.words} and wants to know about it`);
  }

  /** A part's own action asked for Fiever. Everything else an action could do is dropped. */
  action(event: { type?: unknown; humanFriendlyMessage?: unknown }): void {
    if (event.type !== "continue_conversation" || typeof event.humanFriendlyMessage !== "string") return;
    const words = event.humanFriendlyMessage.trim();
    if (words) this.tell(words);
  }

  /** The renderer's values changed: a switch was tapped or a slider moved. */
  state(snapshot: { [name: string]: unknown }): void {
    for (const [name, value] of Object.entries(snapshot)) if (name.startsWith("$")) this.values[name] = value;
    this.touched = true;
    this.refresh();
    this.reportSoon();
  }

  // ---- the end of an answer ----

  /**
   * Fiever is quiet. `heard` is how many times the app has been asked for an answer. If that is fewer than
   * we asked, a tap is still on its way there and its answer is to come. A game in which Fiever owes a move
   * (no internet, or an answer without one) gets it from the page.
   */
  settled(heard = this.asked): void {
    if (heard < this.asked) return;
    if (this.waiting) this.select(undefined); // it was asked about, and that is answered
    this.waiting = false;
    this.refresh();
    const { board } = this;
    if (!board || board.turn !== "fiever" || board.result()) return;
    this.stopOwnMove?.();
    this.stopOwnMove = this.host.later(OWN_MOVE_MS, () => {
      if (this.board === board && this.put(board.goodMoves()[0], "fiever")) this.changed();
    });
  }

  // ---- telling others ----

  private tell(did: string): void {
    this.waiting = true;
    this.asked++;
    this.stopReport?.();
    this.refresh();
    this.lastNote = this.note();
    this.host.post({ did: short(did, LONGEST_DID), note: this.lastNote });
  }

  private changed(): void {
    this.host.redraw();
    this.refresh();
    this.reportSoon();
  }

  /** The AI should know how things stand also when the user speaks next instead of tapping. */
  private reportSoon(): void {
    this.stopReport?.();
    this.stopReport = this.host.later(QUIET_MS, () => {
      const note = this.note();
      if (note === this.lastNote) return;
      this.lastNote = note;
      this.host.post({ note });
    });
  }

  /** Everything the AI can't see in its own drawing. Empty when there is nothing to say. */
  note(): string {
    const parts: string[] = [];
    if (this.board) parts.push(this.board.note());
    if (this.quiz) parts.push(this.quiz.note());
    const values = Object.entries(this.values).slice(0, 20).map(([name, value]) => `${name} = ${short(JSON.stringify(value) ?? "null", 60)}`);
    if (values.length > 0) parts.push(`Values now: ${values.join(", ")}.`);
    if (this.selected) parts.push(`The user tapped the ${this.selected.words} (${this.selected.id}), so "this" may mean that part.`);
    return short(parts.join(" "), LONGEST_NOTE);
  }

  private refresh(): void {
    this.host.status(this.quizStatus() ?? this.boardStatus() ?? this.otherStatus());
  }

  private quizStatus(): Status | undefined {
    const { quiz } = this;
    if (!quiz) return undefined;
    const said = quiz.said && { above: quiz.said.text, good: quiz.said.good };
    if (!quiz.now) return { ...said, text: quiz.score, thinking: this.waiting, buttons: ["again", "end"] };
    return { ...said, text: `${quiz.now.ask}  ${quiz.found.length + 1} of ${quiz.size}`, buttons: ["help", "end"] };
  }

  private boardStatus(): Status | undefined {
    const { board } = this;
    if (!board) return undefined;
    const last = board.moves.at(-1);
    const aloud = last ? `${last.side === "user" ? "You" : "Fiever"} played ${board.cellName(last.cell).toUpperCase()}.` : "";
    const undo: Press[] = !this.waiting && board.canUndo() ? ["undo"] : [];
    const result = board.result();
    if (result) {
      const text = result.winner === "user" ? "You win" : result.winner === "fiever" ? "Fiever wins" : "It's a draw";
      return { text, aloud, good: result.winner === "user", buttons: [...undo, "again"] };
    }
    if (board.turn === "fiever") return { text: "Fiever's turn", aloud, dot: board.colors.fiever, thinking: true };
    return { text: "Your turn", aloud, dot: board.colors.user, buttons: undo };
  }

  private otherStatus(): Status | null {
    if (this.waiting) return { text: "Fiever's thinking", thinking: true };
    // One hint, until the first touch shows that it isn't needed.
    if (this.touched || !this.isPlayable) return null;
    return { text: this.hasControls ? "Move the controls and watch what changes" : "Tap the parts and watch what changes" };
  }

  // ---- names ----

  private select(part: { id: string; words: string } | undefined): void {
    if (!part && !this.selected) return;
    this.selected = part;
    this.host.select(part ?? null);
    this.stopSelected?.();
    if (part) this.stopSelected = this.host.later(FORGET_TAP_MS, () => this.select(undefined));
    this.reportSoon();
  }

  private squareIn(ids: string[]): number | undefined {
    const { board } = this;
    if (board) for (const id of ids) if (squareOf(board, id) !== undefined) return squareOf(board, id);
    return undefined;
  }

  /** What a tap on these most likely means: the innermost part with a label, or else with a real name. */
  private partIn(ids: string[]): { id: string; name: string } | undefined {
    if (this.board && ids.some((id) => id === this.board!.name)) return undefined;
    const id = ids.find((i) => this.nameFor(i)) ?? ids.find((i) => wordsOf(i));
    return id === undefined ? undefined : { id, name: this.nameFor(id) ?? wordsOf(id)! };
  }

  private nameFor(id: string): string | undefined {
    return this.quiz?.all.find(({ part }) => part === id)?.name ?? this.labels.find(({ part }) => part === id)?.words;
  }

  private called(id: string): string {
    return this.nameFor(id) ?? wordsOf(id) ?? "Part";
  }
}

/** Puts a board's squares and pieces where its one line was, and turns the camera to it. */
function withBoard(codes: string[], board: Board): string[] {
  const uses = new RegExp(`\\b${board.name}\\b`);
  // Lying flat it is seen from above, and an upright one almost from the front.
  const view = `{tilt: ${board.rules.drop ? 9 : 47}}`;
  const inFigure = (code: string) => FIGURE.test(code) && uses.test(code);
  // The AI may put the board straight on the page, where only a Figure can hold 3D.
  const loose = !codes.some(inFigure);
  const out = codes.map((code) => {
    if (loose && nameOf(code) === "root") return code.replace(uses, `${board.name}_fig`);
    const isPlain = inFigure(code) && (readCall(code)?.args.length ?? 3) < 3;
    return isPlain ? code.replace(/\)\s*$/, `, ${view})`) : code;
  });
  return [...out, ...(loose ? [`${board.name}_fig = Figure("", [${board.name}], ${view})`] : []), ...drawBoard(board)];
}

/** During a quiz a part gets its name only once it is found. A label that shows it earlier is left out. */
function withNames(codes: string[], quiz: Quiz, labels: { id: string; part: string }[]): string[] {
  const own = new Map(labels.map(({ id, part }) => [part, id]));
  const found = new Set(quiz.found.map(({ part }) => part));
  const hidden = new Set(quiz.all.filter(({ part }) => !found.has(part)).map(({ part }) => own.get(part)));
  const added = quiz.found.filter(({ part }) => !own.has(part)).map(({ part, name }) => ({ id: `${part}_name`, code: `${part}_name = Label(${part}, ${JSON.stringify(name)})` }));
  return [
    ...codes
      .filter((code) => !hidden.has(nameOf(code)))
      .map((code) => {
        // Each new label joins the figure that holds its part.
        const here = FIGURE.test(code) ? added.filter(({ id }) => new RegExp(`\\b${id.slice(0, -5)}\\b`).test(code)) : [];
        return here.length > 0 ? code.replace(FIGURE_LIST, (start) => `${start}${here.map(({ id }) => id).join(", ")}, `) : code;
      }),
    ...added.map(({ code }) => code),
  ];
}
