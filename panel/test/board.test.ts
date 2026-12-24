import { describe, expect, it } from "vitest";
import { Board } from "../src/play/board.ts";
import { drawBoard, pieceId, squareOf } from "../src/play/boardDrawing.ts";
import { LEVELS } from "../src/play/player.ts";

const noughts = (options = {}) => new Board("board", { cols: 3, rows: 3, line: 3, ...options });
const four = () => new Board("board", { cols: 7, rows: 6, line: 4, drop: true });
/** Play squares in turn, starting with the user. */
function playAll(board: Board, ...names: string[]) {
  for (const name of names) expect(board.play(board.cellOf(name), board.turn), name).toBe(true);
}

describe("the rules", () => {
  it("counts squares from the top left", () => {
    const board = noughts();
    expect([board.cellOf("a1"), board.cellOf("C1"), board.cellOf("b2"), board.cellOf("c3")]).toEqual([0, 2, 4, 8]);
    expect(["d1", "a4", "a0", "", "b", "b22"].map((name) => board.cellOf(name))).toEqual(Array(6).fill(undefined));
  });

  it("lets nobody play twice, on a taken square, or after the end", () => {
    const board = noughts();
    expect(board.play(4, "fiever")).toBe(false);
    expect(board.play(4, "user")).toBe(true);
    expect(board.play(0, "user")).toBe(false);
    expect(board.play(4, "fiever")).toBe(false);
    playAll(board, "a1", "b1", "a2", "b3");
    expect(board.result()).toEqual({ winner: "user", cells: [1, 4, 7] });
    expect(board.free()).toEqual([]);
    expect(board.play(2, "fiever")).toBe(false);
  });

  it("sees rows, columns, both diagonals and a draw", () => {
    const winner = (start: string) => noughts({ start }).result()?.winner;
    expect(winner("XXX/OO./...")).toBe("user");
    expect(winner("OX./OX./O.X")).toBe("fiever");
    expect(winner("X.O/OX./..X")).toBe("user");
    expect(winner("XXO/.O./O.X")).toBe("fiever");
    expect(winner("XOX/XOO/OXX")).toBe("nobody");
    expect(winner("XO./.../...")).toBeUndefined();
  });

  it("lets pieces fall in a drop game, and fills a column from the bottom", () => {
    const board = four();
    expect(board.cellName(board.cellOf("d")!)).toBe("d6");
    playAll(board, "d", "d", "d", "d", "d", "d");
    expect(board.cellOf("d")).toBeUndefined();
    expect(board.moves.map(({ cell }) => board.cellName(cell))).toEqual(["d6", "d5", "d4", "d3", "d2", "d1"]);
    expect(board.free()).toHaveLength(6);
  });

  it("takes back the user's move together with the answer to it", () => {
    const board = noughts();
    expect(board.undo()).toBe(false);
    playAll(board, "a1", "b2", "c3", "a3");
    expect(board.undo()).toBe(true);
    expect(board.position()).toBe("X../.O./...");
    expect(board.turn).toBe("user");
    playAll(board, "c3");
    expect(board.undo()).toBe(true); // before Fiever answered
    expect(board.position()).toBe("X../.O./...");
  });

  it("lets the other side begin the next game", () => {
    const board = noughts();
    playAll(board, "b2");
    board.restart();
    expect([board.position(), board.turn]).toEqual([".../.../...", "fiever"]);
    board.restart();
    expect(board.turn).toBe("user");
  });

  it("lets Fiever begin", () => {
    const board = noughts({ first: "fiever" });
    expect(board.turn).toBe("fiever");
    expect(board.play(4, "fiever")).toBe(true);
    expect(board.turn).toBe("user");
    expect(board.undo()).toBe(false); // there is no move of the user's yet
  });

  it("carries on from a position, and ignores one that can't be", () => {
    const board = noughts({ start: "X.O/.X./..." });
    expect(board.turn).toBe("fiever");
    expect(board.undo()).toBe(false);
    for (const start of ["XXX/.../...", "X.O/.X.", "X?O/.../...", ""]) expect(noughts({ start }).position()).toBe(".../.../...");
    const floating = new Board("b", { cols: 4, rows: 4, line: 3, drop: true, start: "X.../..../..../...." });
    expect(floating.moves).toHaveLength(0);
  });

  it("keeps silly sizes within what can be drawn and played", () => {
    expect(new Board("b", { cols: 500, rows: -1, line: 99 }).rules).toMatchObject({ cols: 9, rows: 3, line: 5 });
    expect(new Board("b", { cols: "many" }).rules).toMatchObject({ cols: 3, rows: 3, line: 3 });
  });

  it("keeps the game when only its look changes", () => {
    const board = noughts();
    playAll(board, "b2");
    expect(board.restyle({ cols: 3, rows: 3, line: 3, userColor: "#ffd700", level: "hard" })).toBe(true);
    expect(board.level).toBe("hard");
    expect(drawBoard(board).join("\n")).toContain("paint:#FFD700");
    expect(board.position()).toBe(".../.X./...");
    expect(board.restyle({ cols: 3, rows: 3, line: 3, start: board.position() })).toBe(true); // copied from the note
    expect(board.restyle({ cols: 3, rows: 3, line: 3, start: "X../.../..." })).toBe(false);
    expect(board.restyle({ cols: 4, rows: 4, line: 4 })).toBe(false);
  });

  it("never gives both sides the same colour", () => {
    const board = noughts({ userColor: "#2F7FD8", fieverColor: "#2f7fd8" });
    expect(board.colors.user).not.toBe(board.colors.fiever);
  });
});

describe("Fiever's moves", () => {
  const first = (board: Board) => board.cellName(board.goodMoves()[0]!);

  it("wins when it can, and stops the user otherwise", () => {
    for (const level of ["normal", "hard"]) {
      expect(first(noughts({ level, start: "OO./XX./X.." }))).toBe("c1");
      expect(first(noughts({ level, start: "XX./.O./..." }))).toBe("c1");
    }
    expect(first(noughts({ level: "easy", start: "OO./XX./X.." }))).toBe("c1");
  });

  /** Every game the user can play against this level, whichever of its moves Fiever picks. */
  function games(level: string): Record<string, number> {
    const ends: Record<string, number> = { user: 0, fiever: 0, nobody: 0 };
    const seen = new Set<string>();
    const go = (start: string, turn: "user" | "fiever") => {
      const board = noughts({ level, start, first: turn });
      const result = board.result();
      if (seen.has(start + turn)) return;
      seen.add(start + turn);
      if (result) return void ends[result.winner]!++;
      for (const cell of turn === "user" ? board.free() : board.goodMoves()) {
        const next = noughts({ start, first: turn });
        next.play(cell, turn);
        go(next.position(), turn === "user" ? "fiever" : "user");
      }
    };
    go(".../.../...", "user");
    return ends;
  }

  it("never loses at noughts and crosses when it plays hard", () => {
    const { user, fiever, nobody } = games("hard");
    expect(user).toBe(0);
    expect(fiever! + nobody!).toBeGreaterThan(20);
  });

  it("can be beaten at the other levels", () => {
    expect(games("normal").user).toBeGreaterThan(0);
    expect(games("easy").user).toBeGreaterThan(games("normal").user!);
  });

  it("is quick on every board, because the page stands still meanwhile", () => {
    for (let size = 3; size <= 9; size += 2) {
      for (const level of LEVELS) {
        for (const drop of [false, true]) {
          const board = new Board("b", { cols: size, rows: Math.min(9, size + 1), line: Math.min(5, size), drop, level });
          board.play(board.free()[2], "user");
          const began = performance.now();
          expect(board.free()).toContain(board.goodMoves()[0]);
          expect(performance.now() - began, `${size} ${level}`).toBeLessThan(600); // about 50 ms on a laptop
        }
      }
    }
  });

  it("stops three in a row at connect four", () => {
    const board = four();
    playAll(board, "a", "g", "b", "g", "c");
    expect(first(board)).toBe("d6");
  });

  it("gives the same moves for the same position", () => {
    const moves = () => noughts({ start: "X../.../..." }).goodMoves();
    expect(moves()).toEqual(moves());
  });
});

describe("the note for the AI", () => {
  it("says where everything is, and which moves fit", () => {
    const note = noughts({ start: "XX./.O./..." }).note();
    expect(note).toContain('start: "XX./.O./..."');
    expect(note).toContain("YOUR turn. Play one of these, which fit the level: c1.");
  });

  it("holds a line that brings the same game back", () => {
    const board = new Board("board", { cols: 7, rows: 6, line: 4, drop: true, first: "fiever", level: "hard" });
    playAll(board, "d", "d");
    const options = Object.fromEntries([.../(\w+): ("[^"]*"|\w+)/g[Symbol.matchAll](/Board\(\{(.*?)\}\)/.exec(board.note())![1]!)].map(([, key, value]) => [key, JSON.parse(value!)]));
    const back = new Board("board", options);
    expect([back.position(), back.turn, back.level, back.rules]).toEqual([board.position(), "fiever", "hard", board.rules]);
  });

  it("gives no advice when the user is to move, or the game is over", () => {
    expect(noughts().note()).not.toContain("Play one of");
    expect(noughts({ start: "XXX/OO./..." }).note()).toContain("It is over: the user won with a1, b1, c1");
  });
});

describe("the drawing", () => {
  it("is one statement per part, and every part is listed", () => {
    for (const board of [noughts({ start: "XO./.../..." }), four()]) {
      const [group, ...parts] = drawBoard(board);
      for (const code of parts) expect(group).toContain(code.split(" = ")[0]);
      expect(parts.filter((code) => /_c\d+ = /.test(code))).toHaveLength(board.rules.cols * board.rules.rows);
      for (const code of [group!, ...parts]) expect(code).not.toContain("\n");
    }
  });

  it("knows which square a tapped part is", () => {
    const board = noughts({ start: "X../.../..." });
    expect(squareOf(board, "board_c8")).toBe(8);
    expect(squareOf(board, "board_c9")).toBeUndefined();
    expect(squareOf(board, "other_c1")).toBeUndefined();
    expect(squareOf(board, pieceId(board, 0))).toBe(0);
  });

  it("lights up the winning line and lets the rest step back", () => {
    const codes = drawBoard(noughts({ start: "XXX/OO./..." }));
    expect(codes.filter((code) => code.includes("pulse: true"))).toHaveLength(3);
    expect(codes.filter((code) => code.includes("opacity: 0.35"))).toHaveLength(2);
  });

  it("gives a new game new pieces", () => {
    const board = noughts();
    const before = pieceId(board, 0);
    board.restart();
    expect(pieceId(board, 0)).not.toBe(before);
  });
});
