// player.ts: chooses Fiever's moves on a Board, at three levels. The AI picks one of them and says something
// about it, and the page plays the first one itself when no answer comes.
//
//   easy     wins when it can, but often doesn't see that the user is about to
//   normal   never misses a win or a threat, and otherwise plays by feel, so it can be beaten with a plan
//   hard     looks as far ahead as it can. Nobody beats it at noughts and crosses

import type { Board } from "./board.ts";

export const LEVELS = ["easy", "normal", "hard"] as const;
export type Level = (typeof LEVELS)[number];

/** How many positions "hard" looks at. It keeps the longest think near 50 ms on any board. */
const MOST_POSITIONS = 30_000;
const WON = 100_000;
/** What a line is worth to a side that has this many pieces in it, and the other side none. */
const WORTH = [0, 1, 5, 25, 125];

export function goodMoves(board: Board): number[] {
  const search = new Search(board);
  const free = search.moves(false);
  const wins = free.filter((cell) => search.wins(cell, 1));
  if (wins.length > 0) return wins.slice(0, 3);
  const mustStop = free.filter((cell) => search.wins(cell, -1));
  const luck = chance(`${board.round}${board.position()}`);
  if (board.level === "hard") return search.best(free);
  if (mustStop.length > 0 && (board.level === "normal" || luck(0) < 0.5)) return mustStop.slice(0, 1);
  if (board.level === "easy") return shuffled(free, luck).slice(0, 3);
  const safe = search.ranked(free).filter((cell) => !search.losesAtOnce(cell));
  if (safe.length === 0) return free.slice(0, 1);
  // By feel: one of the better half. A small board has so few squares that any will do, or nobody ever wins.
  const pool = safe.slice(0, free.length <= 9 && !board.rules.drop ? undefined : Math.ceil(safe.length / 2));
  return shuffled(pool, luck).slice(0, 3);
}

/** The same numbers for the same position, so the note, the AI and the page all see the same moves. */
function chance(seed: string): (i: number) => number {
  let hash = 2166136261;
  for (const c of seed) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return (i) => {
    let x = Math.imul(hash ^ (i * 0x9e3779b1), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
  };
}

const shuffled = (cells: number[], luck: (i: number) => number): number[] =>
  cells.map((cell) => ({ cell, at: luck(cell + 1) })).sort((a, b) => a.at - b.at).map(({ cell }) => cell);

/** Which side: Fiever is 1 and the user is -1. */
type Sign = 1 | -1;

/** A look ahead (negamax with alpha-beta). It counts pieces per line, so a move costs only the lines through it. */
class Search {
  private readonly cols: number;
  private readonly drop: boolean;
  private readonly length: number;
  private readonly grid: Int8Array;
  /** The numbers of the lines through each square. */
  private readonly through: number[][];
  private readonly mine: Int8Array;
  private readonly theirs: Int8Array;
  private score = 0;
  private left = 0;

  constructor(board: Board) {
    const size = board.rules.cols * board.rules.rows;
    this.cols = board.rules.cols;
    this.drop = board.rules.drop;
    this.length = board.rules.line;
    this.grid = new Int8Array(size);
    this.mine = new Int8Array(board.lines.length);
    this.theirs = new Int8Array(board.lines.length);
    this.through = Array.from({ length: size }, () => []);
    board.lines.forEach((line, i) => line.forEach((cell) => this.through[cell]!.push(i)));
    for (let cell = 0; cell < size; cell++) if (board.at(cell)) this.put(cell, board.at(cell) === "fiever" ? 1 : -1);
  }

  /** Free squares, the busiest first. `near`: on an open board only those beside a piece, because the rest can wait. */
  moves(near: boolean): number[] {
    const { grid, cols } = this;
    const free: number[] = [];
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] || (this.drop && cell + cols < grid.length && !grid[cell + cols])) continue;
      if (!near || this.drop || grid.length <= 16 || this.isNear(cell)) free.push(cell);
    }
    return free.length === 0 && near ? this.moves(false) : free.sort((a, b) => this.through[b]!.length - this.through[a]!.length);
  }

  private isNear(cell: number): boolean {
    const { grid, cols } = this;
    for (const row of [-cols, 0, cols]) {
      for (const col of [-1, 0, 1]) {
        const beside = cell + row + col;
        if (grid[beside] && Math.abs((beside % cols) - (cell % cols)) <= 1) return true;
      }
    }
    return false;
  }

  private put(cell: number, side: Sign, by: 1 | -1 = 1): void {
    this.grid[cell] = by === 1 ? side : 0;
    const count = side === 1 ? this.mine : this.theirs;
    for (const line of this.through[cell]!) {
      this.score -= this.worth(line);
      count[line]! += by;
      this.score += this.worth(line);
    }
  }

  private worth(line: number): number {
    const mine = this.mine[line]!;
    const theirs = this.theirs[line]!;
    return theirs === 0 ? (WORTH[mine] ?? 0) : mine === 0 ? -(WORTH[theirs] ?? 0) : 0;
  }

  /** Would a piece here end the game for this side? */
  wins(cell: number, side: Sign): boolean {
    const count = side === 1 ? this.mine : this.theirs;
    return this.through[cell]!.some((line) => count[line] === this.length - 1);
  }

  /** After this move, can the user win at once? Matters when a piece opens the square above it. */
  losesAtOnce(cell: number): boolean {
    this.put(cell, 1);
    const loses = this.moves(false).some((reply) => this.wins(reply, -1));
    this.put(cell, 1, -1);
    return loses;
  }

  /** All these moves, the best first, after a short look: Fiever's move and the user's answer. */
  ranked(cells: number[]): number[] {
    this.left = Infinity;
    const scored = cells.map((cell) => ({ cell, score: this.after(cell, 1, 1, -Infinity, Infinity) }));
    return scored.sort((a, b) => b.score - a.score).map(({ cell }) => cell);
  }

  /** The best of these moves, or up to three as good. It looks one step further each time, as far as it may. */
  best(cells: number[]): number[] {
    this.left = MOST_POSITIONS;
    let order = cells;
    for (let depth = 1; depth <= cells.length; depth++) {
      const scored: { cell: number; score: number }[] = [];
      let top = -Infinity;
      for (const cell of order) {
        // Just below the best so far: a worse move needn't be worked out, but one as good still shows.
        const score = this.after(cell, 1, depth - 1, top - 1, Infinity);
        if (this.left <= 0) return order.slice(0, 1);
        top = Math.max(top, score);
        scored.push({ cell, score });
      }
      order = scored.sort((a, b) => b.score - a.score).map(({ cell }) => cell);
      if (depth === cells.length || Math.abs(top) >= WON) return order.slice(0, Math.min(3, scored.filter(({ score }) => score === top).length));
    }
    return order;
  }

  /** What this move is worth to the side that makes it. */
  private after(cell: number, side: Sign, depth: number, low: number, high: number): number {
    if (this.wins(cell, side)) return WON + depth; // sooner is better
    this.put(cell, side);
    const score = -this.search(-side as Sign, depth, -high, -low);
    this.put(cell, side, -1);
    return score;
  }

  private search(side: Sign, depth: number, low: number, high: number): number {
    if (--this.left <= 0 || depth <= 0) return this.score * side;
    const cells = this.moves(true);
    if (cells.length === 0) return 0;
    let best = -Infinity;
    for (const cell of cells) {
      best = Math.max(best, this.after(cell, side, depth - 1, Math.max(low, best), high));
      if (best >= high) break;
    }
    return best;
  }
}
