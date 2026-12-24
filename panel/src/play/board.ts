// board.ts: the referee for games on a grid where you try to get some pieces in a row, such as noughts and
// crosses, connect four and five in a row. Rules only: player.ts chooses Fiever's moves and boardDrawing.ts
// draws. The AI writes one line, Board({cols: 7, rows: 6, line: 4, drop: true}), and never the squares.
//
// The rules are here and not with the AI because a tap has to land at once, and an AI that must remember a
// position forgets pieces and plays on taken squares. Squares are named like on a chess board, but counted
// from the TOP: a1 is the top left.

import { goodMoves, LEVELS, type Level } from "./player.ts";
import type { Value } from "./words.ts";

export type Side = "user" | "fiever";
export const other = (side: Side): Side => (side === "user" ? "fiever" : "user");

export interface Rules {
  cols: number;
  rows: number;
  /** How many in a row win. */
  line: number;
  /** Pieces fall to the lowest free square of their column. */
  drop: boolean;
}

export interface Result {
  winner: Side | "nobody";
  /** The squares of the winning line. */
  cells: number[];
}

type Options = { [key: string]: Value };
const HEX = /^#[0-9a-f]{6}$/i;

function whole(value: Value | undefined, fallback: number, low: number, high: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, Math.round(value))) : fallback;
}

export class Board {
  readonly name: string;
  readonly rules: Rules;
  /** Every row of squares that wins. */
  readonly lines: readonly number[][];
  level: Level = "normal";
  colors: Record<Side, string>;
  /** Who begins. It changes with every new game. */
  first: Side;
  /** Goes up with every new game, so its first pieces are new parts and not old ones moved. */
  round = 1;
  private readonly grid: (Side | undefined)[];
  /** In the order they were played, so they can be taken back. */
  private played: { cell: number; side: Side }[] = [];
  /** How many pieces were there from the start. They can't be taken back. */
  private given = 0;
  private good: { at: string; moves: number[] } | undefined;

  constructor(name: string, options: Options = {}) {
    this.name = name;
    const cols = whole(options.cols, 3, 3, 9);
    const rows = whole(options.rows, 3, 3, 9);
    this.rules = { cols, rows, line: whole(options.line, 3, 3, Math.min(5, Math.max(cols, rows))), drop: options.drop === true };
    this.first = options.first === "fiever" ? "fiever" : "user";
    this.lines = allLines(this.rules);
    this.grid = new Array<Side | undefined>(cols * rows).fill(undefined);
    this.colors = this.readStyle(options);
    if (typeof options.start === "string") this.setUp(options.start);
  }

  /** The level and the colours may change in the middle of a game. */
  private readStyle(options: Options): Record<Side, string> {
    const { level } = options;
    if (LEVELS.includes(level as Level)) this.level = level as Level;
    const color = (value: Value | undefined, fallback: string) => (typeof value === "string" && HEX.test(value) ? value.toUpperCase() : fallback);
    const user = color(options.userColor, "#E8553D");
    const fiever = color(options.fieverColor, this.hasDiscs ? "#F2B632" : "#2F7FD8");
    // Two sides that look the same can't be told apart.
    return { user, fiever: fiever !== user ? fiever : user === "#2F7FD8" ? "#F2B632" : "#2F7FD8" };
  }

  /** The AI wrote this Board again. True if it is still the same game, maybe with another level or colours. */
  restyle(options: Options): boolean {
    const next = new Board(this.name, options);
    const same = JSON.stringify(next.rules) === JSON.stringify(this.rules) && (options.start === undefined || next.position() === this.position());
    if (same) this.colors = this.readStyle(options);
    return same;
  }

  /** Crosses and rings for three in a row, and discs for everything else. */
  get hasDiscs(): boolean {
    return this.rules.drop || this.rules.line > 3;
  }

  /** Put an earlier position back, written as position() gives it: rows from the top, "X.O/.../...". */
  private setUp(position: string): void {
    const { cols, rows, drop } = this.rules;
    const lines = position.trim().split("/");
    if (lines.length !== rows || lines.some((row) => row.length !== cols || /[^XO.]/.test(row))) return;
    const marks = [...lines.join("")];
    const count = (mark: string) => marks.filter((m) => m === mark).length;
    // Nobody can be more than one piece ahead, and in a drop game nothing hangs in the air.
    if (Math.abs(count("X") - count("O")) > 1 || (drop && marks.some((mark, i) => mark !== "." && marks[i + cols] === "."))) return;
    marks.forEach((mark, cell) => mark !== "." && this.put(cell, mark === "X" ? "user" : "fiever"));
    this.given = this.played.length;
  }

  // ---- squares ----

  at(cell: number): Side | undefined {
    return this.grid[cell];
  }

  cellName(cell: number): string {
    return `${String.fromCharCode(97 + (cell % this.rules.cols))}${Math.floor(cell / this.rules.cols) + 1}`;
  }

  /** The square this name means, or undefined. In a drop game the column alone is enough. */
  cellOf(name: string): number | undefined {
    const [, letter, number] = /^\s*([a-i])\s*([1-9])?\s*$/i.exec(name) ?? [];
    const col = letter ? letter.toLowerCase().charCodeAt(0) - 97 : Infinity;
    if (col >= this.rules.cols) return undefined;
    if (this.rules.drop) return this.lowest(col);
    const row = Number(number ?? 0) - 1;
    return row >= 0 && row < this.rules.rows ? row * this.rules.cols + col : undefined;
  }

  /** The free square a piece falls to in this column. */
  private lowest(col: number): number | undefined {
    for (let cell = (this.rules.rows - 1) * this.rules.cols + col; cell >= 0; cell -= this.rules.cols) if (!this.grid[cell]) return cell;
    return undefined;
  }

  /** Where a piece ends up when this square is tapped. */
  landing(cell: number): number | undefined {
    return this.rules.drop ? this.lowest(cell % this.rules.cols) : cell;
  }

  free(): number[] {
    if (this.result()) return [];
    if (!this.rules.drop) return this.grid.flatMap((side, cell) => (side ? [] : [cell]));
    return Array.from({ length: this.rules.cols }, (_, col) => this.lowest(col)).filter((cell) => cell !== undefined);
  }

  // ---- the game ----

  get turn(): Side {
    const ahead = this.played.reduce((n, { side }) => n + (side === "user" ? 1 : -1), 0);
    // Also right for a position that was set up: whoever is behind moves.
    return ahead === 0 ? this.first : ahead > 0 ? "fiever" : "user";
  }

  get moves(): readonly { cell: number; side: Side }[] {
    return this.played;
  }

  result(): Result | undefined {
    for (const cells of this.lines) {
      const side = this.grid[cells[0]!];
      if (side && cells.every((cell) => this.grid[cell] === side)) return { winner: side, cells };
    }
    return this.grid.every(Boolean) ? { winner: "nobody", cells: [] } : undefined;
  }

  /** Play one piece. False if it isn't that side's turn, the square is taken, or the game is over. */
  play(cell: number | undefined, side: Side): boolean {
    if (cell === undefined || side !== this.turn || !this.free().includes(cell)) return false;
    this.put(cell, side);
    return true;
  }

  private put(cell: number, side: Side): void {
    this.grid[cell] = side;
    this.played.push({ cell, side });
  }

  canUndo(): boolean {
    return this.played.some(({ side }, i) => side === "user" && i >= this.given);
  }

  /** Take back the user's last piece, and Fiever's answer to it. False if there is none. */
  undo(): boolean {
    if (!this.canUndo()) return false;
    const last = this.played.map(({ side }) => side).lastIndexOf("user");
    for (const { cell } of this.played.splice(last)) this.grid[cell] = undefined;
    return true;
  }

  /** An empty board, and the other side begins. */
  restart(): void {
    this.grid.fill(undefined);
    this.played = [];
    this.given = 0;
    this.first = other(this.first);
    this.round++;
  }

  /** Up to three moves for Fiever that fit the level, best first. Worked out once for each position. */
  goodMoves(): number[] {
    const at = `${this.round} ${this.level} ${this.position()}`;
    if (this.good?.at !== at) this.good = { at, moves: goodMoves(this) };
    return this.good.moves;
  }

  // ---- in words ----

  /** The rows from the top. X is the user, O is Fiever. */
  position(): string {
    const marks = this.grid.map((side) => (side ? (side === "user" ? "X" : "O") : ".")).join("");
    return Array.from({ length: this.rules.rows }, (_, row) => marks.slice(row * this.rules.cols, (row + 1) * this.rules.cols)).join("/");
  }

  /** Everything the AI has to know. The Board line in it is what it can write to bring this game back. */
  note(): string {
    const { cols, rows, line, drop } = this.rules;
    const names = (cells: number[]) => cells.map((cell) => (drop ? this.cellName(cell)[0]! : this.cellName(cell))).join(", ");
    const parts = [
      `Game: ${this.name} = Board({cols: ${cols}, rows: ${rows}, line: ${line}, drop: ${drop}, first: "${this.first}", level: "${this.level}", start: "${this.position()}"}).`,
      `Rows go from the top, a1 is the top left, X is the user and O is you.`,
    ];
    const last = this.played.at(-1);
    if (last && this.played.length > this.given) parts.push(`Last move: ${last.side === "user" ? "the user" : "you"}, ${this.cellName(last.cell)}.`);
    const result = this.result();
    if (result) {
      parts.push(result.winner === "nobody" ? "It is over: a draw." : `It is over: ${result.winner === "user" ? "the user won" : "you won"} with ${names(result.cells)}.`);
    } else if (this.turn === "user") {
      parts.push("It is the user's turn.");
    } else {
      parts.push(`It is YOUR turn. Play one of these, which fit the level: ${names(this.goodMoves())}.`);
    }
    return parts.join(" ");
  }
}

/** Every row, column and diagonal of `line` squares. */
function allLines({ cols, rows, line }: Rules): number[][] {
  const lines: number[][] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
        const endCol = col + dx * (line - 1);
        if (endCol < 0 || endCol >= cols || row + dy * (line - 1) >= rows) continue;
        lines.push(Array.from({ length: line }, (_, i) => (row + dy * i) * cols + col + dx * i));
      }
    }
  }
  return lines;
}
