// board.ts: games on a grid where you try to get some pieces in a row: noughts and crosses, connect
// four, five in a row, and any mix the AI thinks of. Rules and looks only, no browser, so all is tested.
// Fits in: src/play/play.ts keeps one Board per game and draws what `statements()` gives back.
//
// The AI writes one line, and never the squares or the pieces:
//
//   board = Board({cols: 3, rows: 3, line: 3})                 noughts and crosses
//   board = Board({cols: 7, rows: 6, line: 4, drop: true})     connect four: pieces fall down
//
// Why the rules are here and not with the AI: a tap has to land at once, and an AI that has to remember a
// position forgets pieces, plays on taken squares and miscounts lines. So this file is the referee. The AI
// reads the position from note(), chooses a move, and a move that isn't allowed is simply not played.
//
// Squares are named like on a chess board, but counted from the TOP: a1 is the top left.

import type { Value } from "./words.ts";

export type Side = "user" | "fiever";
export type Shape = "cross" | "ring" | "disc" | "ball" | "cube";
const SHAPES: readonly Shape[] = ["cross", "ring", "disc", "ball", "cube"];

interface Look {
  shape: Shape;
  color: string;
}

export interface Rules {
  cols: number;
  rows: number;
  /** How many in a row win. */
  line: number;
  /** Pieces fall to the lowest free square of their column. */
  drop: boolean;
  first: Side;
}

export interface Placed {
  cell: number;
  side: Side;
}

export interface Result {
  winner: Side | "nobody";
  /** The squares of the winning line. */
  cells: number[];
}

const HEX = /^#[0-9a-f]{6}$/i;
const other = (side: Side): Side => (side === "user" ? "fiever" : "user");

function whole(value: Value | undefined, fallback: number, low: number, high: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, Math.round(value))) : fallback;
}

export class Board {
  readonly name: string;
  readonly rules: Rules;
  private looks: Record<Side, Look>;
  private readonly grid: (Side | undefined)[];
  /** In the order they were played, so they can be taken back. */
  private played: Placed[] = [];
  /** How many pieces were there from the start. They can't be taken back. */
  private given = 0;
  private lines: number[][] = [];
  /** Goes up with every new game, so its first pieces are new parts and not old ones moved. */
  private round = 1;

  constructor(name: string, options: { [key: string]: Value } = {}) {
    this.name = name;
    const cols = whole(options.cols, 3, 3, 9);
    const rows = whole(options.rows, 3, 3, 9);
    this.rules = {
      cols,
      rows,
      line: whole(options.line, 3, 3, Math.min(5, Math.max(cols, rows))),
      drop: options.drop === true,
      first: options.first === "fiever" ? "fiever" : "user",
    };
    this.looks = this.readLooks(options);
    this.grid = new Array<Side | undefined>(cols * rows).fill(undefined);
    this.lines = allLines(this.rules);
    if (typeof options.start === "string") this.setUp(options.start);
  }

  private readLooks(options: { [key: string]: Value }): Record<Side, Look> {
    const shape = (value: Value | undefined, fallback: Shape) => (SHAPES.includes(value as Shape) ? (value as Shape) : fallback);
    const color = (value: Value | undefined, fallback: string) => (typeof value === "string" && HEX.test(value) ? value : fallback);
    const plain = this.rules.drop || this.rules.line > 3;
    const looks = {
      user: { shape: shape(options.user, plain ? "disc" : "cross"), color: color(options.userColor, "#E8553D") },
      fiever: { shape: shape(options.fiever, plain ? "disc" : "ring"), color: color(options.fieverColor, plain ? "#F2B632" : "#2F7FD8") },
    };
    // Two sides that look the same can't be told apart.
    if (looks.user.shape === looks.fiever.shape && looks.user.color.toLowerCase() === looks.fiever.color.toLowerCase()) {
      looks.fiever.color = looks.user.color.toLowerCase() === "#2f7fd8" ? "#F2B632" : "#2F7FD8";
    }
    return looks;
  }

  /** The AI wrote this Board again. The same rules mean a new look for the game that is going on. */
  sameGame(options: { [key: string]: Value }): boolean {
    if (typeof options.start === "string") return false;
    const next = new Board(this.name, options);
    if (JSON.stringify(next.rules) !== JSON.stringify(this.rules)) return false;
    this.looks = next.looks;
    return true;
  }

  /** Put an earlier position back, written as note() gives it: rows from the top, "X.O/.../...". */
  private setUp(position: string): void {
    const { cols, rows } = this.rules;
    const lines = position.trim().split("/");
    if (lines.length !== rows || lines.some((row) => row.length !== cols || /[^XO.]/.test(row))) return;
    const marks = lines.join("");
    const count = (mark: string) => marks.split(mark).length - 1;
    // Nobody can be more than one piece ahead.
    if (Math.abs(count("X") - count("O")) > 1) return;
    if (this.rules.drop && [...marks].some((mark, i) => mark !== "." && marks[i + cols] === ".")) return;
    [...marks].forEach((mark, cell) => {
      if (mark !== ".") this.put(cell, mark === "X" ? "user" : "fiever");
    });
    this.given = this.played.length;
  }

  // ---- squares ----

  /** a1 is the top left. */
  cellName(cell: number): string {
    return `${String.fromCharCode(97 + (cell % this.rules.cols))}${Math.floor(cell / this.rules.cols) + 1}`;
  }

  /** The square this name means, or undefined. In a drop game the column alone is enough. */
  cellOf(name: string): number | undefined {
    const match = /^\s*([a-i])\s*([1-9])?\s*$/i.exec(name);
    if (!match) return undefined;
    const col = match[1]!.toLowerCase().charCodeAt(0) - 97;
    if (col >= this.rules.cols) return undefined;
    if (this.rules.drop) return this.lowest(col);
    const row = Number(match[2] ?? 0) - 1;
    return row >= 0 && row < this.rules.rows ? row * this.rules.cols + col : undefined;
  }

  /** The free square a piece falls to in this column. */
  private lowest(col: number): number | undefined {
    for (let row = this.rules.rows - 1; row >= 0; row--) {
      const cell = row * this.rules.cols + col;
      if (!this.grid[cell]) return cell;
    }
    return undefined;
  }

  // ---- the game ----

  get turn(): Side {
    const { first } = this.rules;
    const ahead = this.count("user") - this.count("fiever");
    // Also right for a position that was set up: whoever is behind moves.
    if (ahead === 0) return first;
    return ahead > 0 ? "fiever" : "user";
  }

  private count(side: Side): number {
    return this.played.filter((p) => p.side === side).length;
  }

  get moves(): readonly Placed[] {
    return this.played;
  }

  free(): number[] {
    if (this.result()) return [];
    if (!this.rules.drop) return this.grid.flatMap((side, cell) => (side ? [] : [cell]));
    return Array.from({ length: this.rules.cols }, (_, col) => this.lowest(col)).filter((cell) => cell !== undefined);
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
    return this.played.some((p, i) => p.side === "user" && i >= this.given);
  }

  /** Take back the user's last piece, and Fiever's answer to it. False if there is none. */
  undo(): boolean {
    if (!this.canUndo()) return false;
    const last = this.played.map(({ side }) => side).lastIndexOf("user");
    for (const { cell } of this.played.splice(last)) this.grid[cell] = undefined;
    return true;
  }

  restart(): void {
    this.grid.fill(undefined);
    this.played = [];
    this.given = 0;
    this.round++;
  }

  // ---- good moves ----

  /** Squares where `side` would win at once. */
  private winsFor(side: Side): number[] {
    return this.free().filter((cell) => {
      this.grid[cell] = side;
      const wins = this.lines.some((line) => line.includes(cell) && line.every((c) => this.grid[c] === side));
      this.grid[cell] = undefined;
      return wins;
    });
  }

  /**
   * The free squares for Fiever, best first. A small search looks a few moves ahead: all the way in noughts
   * and crosses, less on a big board so it always takes well under a tenth of a second.
   */
  best(): number[] {
    const free = this.free();
    const big = this.grid.length > 16;
    const depth = big ? (this.rules.drop ? 4 : 2) : 9;
    const scored = free.map((cell) => {
      this.grid[cell] = "fiever";
      const score = this.wonThrough(cell) ? 1000 : -this.search("user", depth - 1, -Infinity, Infinity);
      this.grid[cell] = undefined;
      return { cell, score: score + this.worth(cell) / 100 };
    });
    return scored.sort((a, b) => b.score - a.score).map(({ cell }) => cell);
  }

  private wonThrough(cell: number): boolean {
    const side = this.grid[cell];
    return this.lines.some((line) => line.includes(cell) && line.every((c) => this.grid[c] === side));
  }

  /** How good the position is for `side`, who moves now. */
  private search(side: Side, depth: number, low: number, high: number): number {
    const free = this.rules.drop
      ? Array.from({ length: this.rules.cols }, (_, col) => this.lowest(col)).filter((cell) => cell !== undefined)
      : this.near();
    if (free.length === 0) return 0;
    if (depth <= 0) return this.guess(side);
    let best = -Infinity;
    for (const cell of free.sort((a, b) => this.worth(b) - this.worth(a))) {
      this.grid[cell] = side;
      // Winning sooner is better, and losing later.
      const score = this.wonThrough(cell) ? 900 + depth : -this.search(other(side), depth - 1, -high, -Math.max(low, best));
      this.grid[cell] = undefined;
      best = Math.max(best, score);
      if (best >= high) break;
    }
    return best;
  }

  /** On a big open board only squares beside a piece matter. */
  private near(): number[] {
    const { cols } = this.rules;
    const free = this.grid.flatMap((side, cell) => (side ? [] : [cell]));
    if (this.grid.length <= 16) return free;
    const close = free.filter((cell) =>
      this.grid.some((side, o) => side && Math.abs((o % cols) - (cell % cols)) <= 1 && Math.abs(Math.floor(o / cols) - Math.floor(cell / cols)) <= 1),
    );
    return close.length > 0 ? close : free;
  }

  /** Lines still open to one side count more the fuller they are. */
  private guess(side: Side): number {
    let score = 0;
    for (const line of this.lines) {
      const mine = line.filter((c) => this.grid[c] === side).length;
      const theirs = line.filter((c) => this.grid[c] === other(side)).length;
      if (mine && !theirs) score += mine * mine;
      if (theirs && !mine) score -= theirs * theirs;
    }
    return Math.max(-800, Math.min(800, score));
  }

  /** How many lines go through this square: the middle is worth the most. */
  private worth(cell: number): number {
    return this.lines.reduce((n, line) => n + (line.includes(cell) ? 1 : 0), 0);
  }

  // ---- in words ----

  /** The rows from the top. X is the user, O is Fiever. The AI can write it back as `start`. */
  position(): string {
    const marks = this.grid.map((side) => (side ? (side === "user" ? "X" : "O") : ".")).join("");
    return Array.from({ length: this.rules.rows }, (_, row) => marks.slice(row * this.rules.cols, (row + 1) * this.rules.cols)).join("/");
  }

  /** Everything the AI has to know about the game, in as few words as possible. */
  note(): string {
    const { cols, rows, line, drop } = this.rules;
    const names = (cells: number[]) => cells.map((cell) => (drop ? this.cellName(cell)[0]! : this.cellName(cell))).join(", ");
    const corner = this.cellName(cols * rows - 1);
    const parts = [
      `Game "${this.name}": ${line} in a row, ${cols} by ${rows}${drop ? ", pieces fall down" : ""}. ` +
        `a1 is the top left, ${corner} the bottom right. X is the user, O is you.`,
      `Rows from the top: ${this.position()}`,
    ];
    const last = this.played.at(-1);
    if (last && this.played.length > this.given) parts.push(`Last move: ${last.side === "user" ? "the user" : "you"}, ${this.cellName(last.cell)}.`);
    const result = this.result();
    if (result) {
      parts.push(result.winner === "nobody" ? "It is over: a draw." : `It is over: ${result.winner === "user" ? "the user won" : "you won"} with ${result.cells.map((c) => this.cellName(c)).join(", ")}.`);
    } else if (this.turn === "user") {
      parts.push(`It is the user's turn. Free: ${names(this.free())}.`);
    } else {
      const wins = this.winsFor("fiever");
      const stops = this.winsFor("user");
      parts.push(`It is YOUR turn. Free: ${names(this.free())}.`);
      if (wins.length) parts.push(`You win with ${names(wins)}.`);
      if (stops.length) parts.push(`The user would win with ${names(stops)}.`);
      parts.push(`Strongest: ${names(this.best().slice(0, 3))}.`);
    }
    return parts.join(" ");
  }

  // ---- in 3D ----

  /** The part of the drawing a tap on `id` belongs to: a square, or undefined. */
  cellOfPart(id: string): number | undefined {
    const cell = new RegExp(`^${this.name}_c(\\d+)$`).exec(id)?.[1];
    return cell === undefined || Number(cell) >= this.grid.length ? undefined : Number(cell);
  }

  /** The names of the squares' parts, for tapping. */
  partOf(cell: number): string {
    return `${this.name}_c${cell}`;
  }

  /** The square a piece stands on, because a tap often lands on the piece. */
  cellUnderPiece(id: string): number | undefined {
    const index = this.played.findIndex((_, i) => this.pieceOf(i) === id);
    return this.played[index]?.cell;
  }

  colorOf(side: Side): string {
    return this.looks[side].color;
  }

  pieceOf(index: number): string {
    return `${this.name}_p${this.round}_${index}`;
  }

  /** The whole board as ordinary statements of the drawing language, in place of the Board line. */
  statements(): string[] {
    const { cols, rows, drop } = this.rules;
    const result = this.result();
    const at = (cell: number): [number, number] => [(cell % cols) - (cols - 1) / 2, (rows - 1) / 2 - Math.floor(cell / cols)];
    const parts: string[] = [];
    const codes: string[] = [];
    const add = (name: string, code: string) => {
      parts.push(name);
      codes.push(`${name} = ${code}`);
    };
    const n = (value: number) => String(Math.round(value * 1000) / 1000);

    // Seen by nobody: it keeps room for the pieces, so the camera doesn't move with the first one. It is a bit
    // longer in front, which leaves a free strip under the board for whose turn it is.
    if (!drop) add(`${this.name}_room`, `Box([${n(cols + 0.2)}, 0.4, ${n(rows + 0.7)}], [-0.1, 0.2, 0.35], "plastic", {opacity: 0, outline: false})`);
    if (drop) {
      // Upright, like the real thing: a frame, and a dark hole behind every ring.
      add(`${this.name}_frame`, `Box([${n(cols + 0.3)}, ${n(rows + 0.3)}, 0.22], [0, 0, -0.16], "paint:#2C62C9", {bevel: 0.1})`);
      add(`${this.name}_foot`, `Box([${n(cols + 0.9)}, 0.22, 1.5], [0, ${n(-rows / 2 - 0.24)}, 0], "paint:#234FA3", {bevel: 0.08})`);
    } else {
      add(`${this.name}_base`, `Box([${n(cols + 0.24)}, 0.16, ${n(rows + 0.24)}], [0, -0.16, 0], "paint:#4A3F35", {bevel: 0.07})`);
    }
    this.grid.forEach((_, cell) => {
      const [x, y] = at(cell);
      if (drop) {
        add(this.partOf(cell), `Group([Cyl(0.39, 0.05, [0, 0, -0.03], "paint:#17356F", {axis: "z", outline: false}), Torus(0.41, 0.045, [0, 0, 0.02], "paint:#3E78E6", {axis: "z", outline: false})], [${n(x)}, ${n(y)}, 0])`);
      } else {
        const light = (Math.floor(cell / cols) + (cell % cols)) % 2 === 0;
        add(this.partOf(cell), `Box([0.94, 0.14, 0.94], [${n(x)}, 0, ${n(-y)}], "paint:${light ? "#EFE3CF" : "#DDCBAE"}", {bevel: 0.06, outline: false})`);
      }
    });
    this.played.forEach(({ cell, side }, i) => {
      const [x, y] = at(cell);
      const won = result?.cells.includes(cell) ?? false;
      const faded = !!result && result.winner !== "nobody" && !won;
      const options = [won ? "pulse: true" : "", faded ? "opacity: 0.35" : ""].filter(Boolean).join(", ");
      const place = drop ? `[${n(x)}, ${n(y)}, 0.04]` : `[${n(x)}, 0.07, ${n(-y)}]`;
      add(this.pieceOf(i), piece(this.looks[side], place, drop, options));
    });
    const turned = drop ? "" : ", {rotate: [0, 20, 0]}";
    return [`${this.name} = Group([${parts.join(", ")}], [0, 0, 0]${turned})`, ...codes];
  }
}

/** One piece, standing on its square (or in its hole, in a drop game). */
function piece({ shape, color }: Look, place: string, upright: boolean, extra: string): string {
  const mat = `"paint:${color.toUpperCase()}"`;
  const with_ = (own: string) => `{${[own, extra].filter(Boolean).join(", ")}}`;
  const axis = upright ? 'axis: "z"' : "";
  const lift = (h: number) => (upright ? "[0, 0, 0.02]" : `[0, ${h}, 0]`);
  switch (shape) {
    case "cross": {
      const arm = (turn: number) =>
        upright
          ? `Box([0.74, 0.17, 0.14], [0, 0, 0.02], ${mat}, ${with_(`bevel: 0.05, rotate: [0, 0, ${turn}]`)})`
          : `Box([0.8, 0.16, 0.19], [0, 0.1, 0], ${mat}, ${with_(`bevel: 0.05, rotate: [0, ${turn}, 0]`)})`;
      return `Group([${arm(45)}, ${arm(-45)}], ${place})`;
    }
    case "ring":
      return `Group([Torus(0.27, 0.1, ${lift(0.11)}, ${mat}, ${with_(axis)})], ${place})`;
    case "disc":
      return `Group([Cyl(0.37, 0.13, ${lift(0.08)}, ${mat}, ${with_([axis, "bevel: 0.04"].filter(Boolean).join(", "))})], ${place})`;
    case "ball":
      return `Group([Sphere(0.33, ${upright ? "[0, 0, 0.1]" : "[0, 0.33, 0]"}, ${mat}, ${with_("")})], ${place})`;
    case "cube":
      return `Group([Box([0.52, 0.52, 0.52], ${upright ? "[0, 0, 0.1]" : "[0, 0.27, 0]"}, ${mat}, ${with_("bevel: 0.07")})], ${place})`;
  }
}

function allLines({ cols, rows, line }: Rules): number[][] {
  const lines: number[][] = [];
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const [endX, endY] = [x + dx * (line - 1), y + dy * (line - 1)];
        if (endX >= cols || endY < 0 || endY >= rows) continue;
        lines.push(Array.from({ length: line }, (_, i) => (y + dy * i) * cols + x + dx * i));
      }
    }
  }
  return lines;
}
