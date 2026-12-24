// play.ts: what makes a drawing something you can play with. It keeps the true state of the game, answers
// every tap at once, and decides which taps Fiever hears about.
//
//   the AI's lines ──▶ pacer ──▶ reveal()   Board, Move, Find, $values: noted here, never drawn as they are
//                            └─▶ program()  the same drawing, with the Board line turned into squares and pieces
//   a tap ──▶ touch.ts ──▶ tap() ──▶ the drawing changes right away
//                               └──▶ post({did, note}) ──▶ the Mac app ──▶ the AI answers, seconds later
//
// The split is the whole idea. Waiting for an AI after each tap would feel broken, so what can be worked out
// here (a legal move, right or wrong, a switch, a slider) happens here. The AI gets what only it can do:
// choosing its own move, a kind word, an explanation, the next question, or a change to the scene.
//
// What an AI wrote must not be able to do harm when it is tapped. So a tap can change the drawing's own
// values or ask Fiever for an answer, and nothing else: links, copying and every other action are dropped.
//
// No browser in here: main.ts passes in what it needs, so the tests can play whole games.

import { Board } from "./board.ts";
import { findNote, isFound, newFind, tapFind, type Find } from "./find.ts";
import { isRef, readCall, readState, type Value } from "./words.ts";

/** What the Mac app is told. `did` asks Fiever for an answer; without it, only the note is new. */
export interface Report {
  note: string;
  did?: string;
}

/** The line under the drawing. */
export interface Status {
  text: string;
  /** Whose colour the dot has, when a side is to move. */
  dot?: string;
  tone?: "good" | "over";
  thinking?: boolean;
  undo?: boolean;
  again?: boolean;
}

export interface PlayHost {
  post(report: Report): void;
  /** Something changed: draw the program again. */
  redraw(): void;
  status(status: Status | null): void;
  /** Light up these parts for a moment. */
  flash(ids: string[], tone: "right" | "wrong"): void;
  /** A piece was just played: let it fall into place. */
  land(id: string, height: number): void;
  /** Offer "Ask about the ..." beside the part that was tapped, or take the offer away. */
  offer(about: { id: string; words: string } | null): void;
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

/** Lines that do something once, instead of drawing a part. */
const EVENT = /^\s*\$?\w+\s*=\s*(?:Move|Find)\(/;
const BOARD = /^\s*\$?\w+\s*=\s*Board\(/;
const FIGURE = /^\s*(\$?\w+)\s*=\s*Figure\(/;
const TAPPABLE = /@(?:Set|Reset|ToAssistant)\(/;
const CONTROL = /^\s*\$?\w+\s*=\s*(?:Slider|Toggle|Button|Select)\(/;

export const isEvent = (code: string): boolean => EVENT.test(code);

/** Long enough to look like a decision, short enough not to feel stuck. */
const OWN_MOVE_MS = 450;
/** A slider sends dozens of values a second. Only where it comes to rest matters. */
const QUIET_MS = 250;
const LONGEST_NOTE = 1400;
const LONGEST_DID = 300;

const nameOf = (code: string) => /^\s*(\$?\w+)\s*=/.exec(code)?.[1];
const short = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

/** `fuelPump2` is "fuel pump". Names like `b1` say nothing, so they give undefined. */
export function wordsOf(id: string): string | undefined {
  const words = id.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\d]+/g, " ").trim().toLowerCase();
  return words.length >= 3 && /[aeiouy]/.test(words) ? words : undefined;
}

export class Play {
  private readonly host: PlayHost;
  private board: Board | undefined;
  private find: Find | undefined;
  /** What the labels call the parts: `lowTurbine` → "Low turbine". */
  private labels = new Map<string, string>();
  /** The `$values` as they are now, moved by the user or by Fiever. */
  private values: { [name: string]: unknown } = {};
  /** Values Fiever has just written, which win over what the user set. Handed out once. */
  private forced: { [name: string]: Value } | undefined;
  private selected: { id: string; words: string } | undefined;
  private canTouch = false;
  private touched = false;
  private waiting = false;
  private lastNote = "";
  private stopOwnMove: (() => void) | undefined;
  private stopReport: (() => void) | undefined;
  /** The pacer is showing new lines and draws them itself in a moment, so nothing is drawn in between. */
  private revealing = false;
  /** Pieces to let fall as soon as they are drawn. */
  private falling: { id: string; height: number }[] = [];

  constructor(host: PlayHost) {
    this.host = host;
  }

  // ---- lines from the AI ----

  /** A line has just appeared. True if it was an event, which is not part of the drawing. */
  reveal(code: string, isNewDrawing: boolean): boolean {
    if (BOARD.test(code)) this.newBoard(code);
    const state = code.trimStart().startsWith("$") ? readState(code) : undefined;
    if (state) {
      this.values[state.name] = state.value;
      if (!isNewDrawing) (this.forced ??= {})[state.name] = state.value;
      this.reportSoon();
    }
    if (!isEvent(code)) return false;
    const call = readCall(code);
    this.revealing = true;
    if (call?.type === "Move") this.moveByFiever(call.args);
    if (call?.type === "Find") this.ask(call.args);
    this.revealing = false;
    return true;
  }

  /** The program is on the page now. */
  drawn(): void {
    for (const { id, height } of this.falling.splice(0)) this.host.land(id, height);
    this.refresh();
  }

  /** main.ts draws, and then calls drawn(). */
  private redraw(): void {
    if (!this.revealing) this.host.redraw();
  }

  private newBoard(code: string): void {
    const call = readCall(code);
    if (!call) return;
    const first = call.args[0];
    const options = first && typeof first === "object" && !Array.isArray(first) && !isRef(first) ? first : {};
    if (this.board?.name === call.name && this.board.sameGame(options)) return this.refresh();
    this.board = new Board(call.name, options);
    this.refresh();
  }

  /** `Move("b2")` is Fiever's own move. "user" as well: the user said theirs aloud. */
  private moveByFiever(args: Value[]): void {
    const board = this.board;
    const what = typeof args[0] === "string" ? args[0].trim().toLowerCase() : "";
    if (!board) return;
    if (what === "undo") {
      board.undo();
    } else if (what === "new") {
      board.restart();
    } else if (args[1] === "user") {
      this.put(board.cellOf(what), "user");
    } else if (board.turn === "fiever" && !this.put(board.cellOf(what), "fiever")) {
      // Not allowed there: play a good one instead, so the game never hangs or bends its rules.
      this.put(board.best()[0], "fiever");
    }
    this.changed();
  }

  private ask(args: Value[]): void {
    const wanted = Array.isArray(args[0]) ? args[0] : [args[0]];
    const parts = wanted.filter(isRef).map(({ ref }) => ref);
    if (parts.length === 0 || typeof args[1] !== "string") return;
    this.find = newFind(parts, short(args[1], 120));
    this.select(null);
    this.changed();
  }

  /** The program for the renderer: every Board line becomes its squares and pieces. */
  program(text: string): string {
    const codes = text.split("\n").filter((code) => !isEvent(code));
    this.labels = labelsIn(codes);
    this.canTouch = codes.some((code) => TAPPABLE.test(code) || CONTROL.test(code));
    const line = codes.find((code) => BOARD.test(code));
    if (!line) return codes.join("\n");
    if (this.board?.name !== nameOf(line)) this.newBoard(line);
    const board = this.board;
    if (!board) return codes.join("\n");
    const uses = new RegExp(`\\b${board.name}\\b`);
    // Lying flat it is seen from above, and an upright one almost from the front.
    const view = `{tilt: ${board.rules.drop ? 9 : 47}}`;
    const inFigure = codes.some((code) => FIGURE.test(code) && uses.test(code));
    return codes
      .flatMap((code) => {
        if (code === line) return board.statements();
        if (inFigure && FIGURE.test(code) && uses.test(code)) {
          const options = readCall(code)?.args.length;
          return [options !== undefined && options < 3 ? code.replace(/\)\s*$/, `, ${view})`) : code];
        }
        // The AI put the board straight on the page, where only a Figure can hold 3D.
        if (!inFigure && nameOf(code) === "root") {
          return [code.replace(uses, `${board.name}_fig`), `${board.name}_fig = Figure("", [${board.name}], ${view})`];
        }
        return [code];
      })
      .join("\n");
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
    this.board = this.find = this.forced = this.selected = undefined;
    this.values = {};
    this.labels.clear();
    this.falling = [];
    this.touched = this.waiting = this.canTouch = false;
    this.host.offer(null);
    this.host.status(null);
  }

  // ---- the user ----

  /** Would a tap on this do something by itself? Then it lights up under the pointer. */
  invites({ ids, act }: Tap): boolean {
    if (this.find && !isFound(this.find)) return ids.length > 0;
    const cell = this.cellIn(ids);
    if (cell !== undefined) return this.board!.turn === "user" && this.board!.free().includes(this.landing(cell));
    return act !== undefined;
  }

  /** The parts worth a glint, so the user sees that they can be tapped. */
  inviting(): string[] {
    return this.board?.turn === "user" ? this.board.free().map((cell) => this.board!.partOf(cell)) : [];
  }

  /** Every free square with its name, for people who don't use a pointer. */
  squares(): { id: string; words: string }[] {
    const { board } = this;
    if (!board || board.turn !== "user") return [];
    return board.free().map((cell) => ({
      id: board.partOf(cell),
      words: board.rules.drop ? `Column ${board.cellName(cell)[0]!.toUpperCase()}` : `Square ${board.cellName(cell).toUpperCase()}`,
    }));
  }

  tap({ ids, act }: Tap): void {
    if (this.find && !isFound(this.find)) return this.tapFound(ids);
    const cell = this.cellIn(ids);
    if (cell !== undefined) return this.tapSquare(cell);
    if (act) {
      this.touched = true;
      this.select(null);
      act();
      return this.refresh();
    }
    if (this.board && ids.some((id) => id === this.board!.name || id.startsWith(`${this.board!.name}_`))) return;
    this.select(this.partIn(ids));
  }

  /** The user tapped a label: the same as the part it names. */
  tapLabel(text: string): void {
    const id = [...this.labels].find(([, label]) => label === text)?.[0];
    if (id) this.tap({ ids: [id] });
  }

  private tapFound(ids: string[]): void {
    if (ids.length === 0) return;
    const find = this.find!;
    const id = this.partIn(ids)?.id ?? ids[0]!;
    const called = this.called(id);
    const outcome = tapFind(find, ids);
    this.touched = true;
    this.host.flash([outcome === "wrong" ? id : find.parts[find.found - 1]!], outcome === "wrong" ? "wrong" : "right");
    // In the middle of a right order nothing needs saying, and stopping for a word would spoil it.
    if (outcome === "right") return this.changed();
    this.tell(outcome === "done" ? `tapped the ${called}, which is right` : `tapped the ${called}, which is not it`);
  }

  private tapSquare(cell: number): void {
    const board = this.board!;
    if (!this.put(this.landing(cell), "user")) {
      if (!board.result()) this.host.flash([board.partOf(cell)], "wrong");
      return;
    }
    this.touched = true;
    const last = board.moves.at(-1)!;
    const result = board.result();
    const end = !result ? "" : result.winner === "user" ? ", and won the game" : ", and the game ends in a draw";
    this.tell(`played ${board.cellName(last.cell)}${end}`);
  }

  /** In a drop game a tap anywhere in a column means its lowest free square. */
  private landing(cell: number): number {
    const board = this.board!;
    return board.rules.drop ? (board.cellOf(board.cellName(cell)) ?? cell) : cell;
  }

  private put(cell: number | undefined, side: "user" | "fiever"): boolean {
    const board = this.board!;
    if (!board.play(cell, side)) return false;
    this.stopOwnMove?.();
    const row = Math.floor(cell! / board.rules.cols);
    this.falling.push({ id: board.pieceOf(board.moves.length - 1), height: board.rules.drop ? row + 1.2 : 1.1 });
    this.redraw();
    return true;
  }

  undo(): void {
    if (this.waiting || !this.board?.undo()) return;
    this.changed();
  }

  again(): void {
    if (!this.board) return;
    this.board.restart();
    if (this.board.turn === "fiever") return this.tell("started a new game, and you go first");
    this.changed();
  }

  /** "Ask about the turbine" was clicked. */
  askAbout(): void {
    if (!this.selected) return;
    const { words } = this.selected;
    this.host.offer(null);
    this.tell(`tapped the ${words} and wants to know about it`);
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

  /** Fiever is quiet. If it owes a move (no internet, an answer without one), it still makes one. */
  settled(): void {
    this.waiting = false;
    this.refresh();
    const { board } = this;
    if (!board || board.turn !== "fiever" || board.result()) return;
    this.stopOwnMove?.();
    this.stopOwnMove = this.host.later(OWN_MOVE_MS, () => {
      if (this.board !== board || board.turn !== "fiever") return;
      this.put(board.best()[0], "fiever");
      this.changed();
    });
  }

  // ---- telling others ----

  private tell(did: string): void {
    this.waiting = true;
    this.stopReport?.();
    this.refresh();
    const note = this.note();
    this.lastNote = note;
    this.host.post({ did: short(did, LONGEST_DID), note });
  }

  private changed(): void {
    this.redraw();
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
    if (this.find) parts.push(findNote(this.find, (id) => this.called(id)));
    const values = Object.entries(this.values).slice(0, 20).map(([name, value]) => `${name} = ${short(JSON.stringify(value) ?? "null", 60)}`);
    if (values.length > 0) parts.push(`Values now: ${values.join(", ")}.`);
    if (this.selected) parts.push(`The user tapped the ${this.selected.words} (${this.selected.id}), so "this" may mean that part.`);
    return short(parts.join(" "), LONGEST_NOTE);
  }

  private refresh(): void {
    this.host.status(this.statusNow());
  }

  private statusNow(): Status | null {
    const { board, find } = this;
    if (find && !isFound(find)) {
      const count = find.parts.length > 1 ? `  ${find.found} of ${find.parts.length}` : "";
      return { text: find.question + count, thinking: this.waiting };
    }
    if (find && this.waiting) return { text: "Found it", tone: "good", thinking: true };
    if (board) {
      const result = board.result();
      if (result) {
        const text = result.winner === "user" ? "You win" : result.winner === "fiever" ? "Fiever wins" : "It's a draw";
        return { text, tone: result.winner === "user" ? "good" : "over", again: true };
      }
      const mine = board.turn === "fiever";
      return {
        text: mine ? "Fiever's turn" : "Your turn", dot: board.colorOf(board.turn), thinking: mine,
        undo: !mine && !this.waiting && board.canUndo(),
      };
    }
    // One hint, until the first touch shows that it isn't needed.
    if (this.canTouch) return this.waiting ? { text: "Fiever's thinking", thinking: true } : this.touched ? null : { text: "Tap or slide to try it" };
    return this.waiting ? { text: "Fiever's thinking", thinking: true } : null;
  }

  // ---- names ----

  private select(part: { id: string; words: string } | null | undefined): void {
    this.selected = part ?? undefined;
    this.host.offer(part ?? null);
    this.reportSoon();
  }

  private cellIn(ids: string[]): number | undefined {
    for (const id of ids) {
      const cell = this.board?.cellOfPart(id) ?? this.board?.cellUnderPiece(id);
      if (cell !== undefined) return cell;
    }
    return undefined;
  }

  /** What a tap on these most likely means: the innermost part with a label, or else with a real name. */
  private partIn(ids: string[]): { id: string; words: string } | undefined {
    const id = ids.find((i) => this.labels.has(i)) ?? ids.find((i) => wordsOf(i)) ?? ids[0];
    return id === undefined ? undefined : { id, words: this.called(id) };
  }

  private called(id: string): string {
    return this.labels.get(id)?.toLowerCase() ?? wordsOf(id) ?? "part";
  }
}

/** `l1 = Label(rotor, "Rotor")` says what the part is called. */
function labelsIn(codes: string[]): Map<string, string> {
  const labels = new Map<string, string>();
  for (const code of codes) {
    if (!/=\s*Label\(/.test(code)) continue;
    const [target, text] = readCall(code)?.args ?? [];
    if (isRef(target) && typeof text === "string" && text.trim()) labels.set(target.ref, text.trim());
  }
  return labels;
}
