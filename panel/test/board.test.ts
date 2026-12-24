import { describe, expect, it } from "vitest";
import { Board, type Side } from "../src/play/board.ts";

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
    expect(board.sameGame({ cols: 3, rows: 3, line: 3, userColor: "#FFD700" })).toBe(true);
    expect(board.statements().join("\n")).toContain("paint:#FFD700");
    expect(board.position()).toBe(".../.X./...");
    expect(board.sameGame({ cols: 4, rows: 4, line: 4 })).toBe(false);
  });

  it("never gives both sides the same look", () => {
    const board = noughts({ user: "ball", fiever: "ball", userColor: "#2F7FD8", fieverColor: "#2f7fd8" });
    expect(board.colorOf("user")).not.toBe(board.colorOf("fiever"));
  });
});

describe("Fiever's moves", () => {
  it("wins when it can, and stops the user otherwise", () => {
    const win = noughts({ start: "OO./XX./X.." });
    expect(win.cellName(win.best()[0]!)).toBe("c1");
    const stop = noughts({ start: "XX./.O./..." });
    expect(stop.cellName(stop.best()[0]!)).toBe("c1");
  });

  it("never loses at noughts and crosses, whatever the user does", () => {
    let games = 0;
    const tryAll = (moves: number[]) => {
      const board = noughts();
      for (const cell of moves) {
        board.play(cell, "user");
        if (!board.result()) board.play(board.best()[0], "fiever");
      }
      const result = board.result();
      if (result) {
        games++;
        expect(result.winner).not.toBe("user");
        return;
      }
      for (const cell of board.free()) tryAll([...moves, cell]);
    };
    // Three openings stand for all nine: corner, edge and middle look the same from every side.
    for (const opening of [0, 1, 4]) tryAll([opening]);
    expect(games).toBeGreaterThan(50);
  }, 30_000);

  it("stops three in a row at connect four, quickly", () => {
    const board = four();
    playAll(board, "a", "g", "b", "g", "c");
    const began = performance.now();
    expect(board.cellName(board.best()[0]!)).toBe("d6");
    expect(performance.now() - began).toBeLessThan(500);
  });
});

describe("the note for the AI", () => {
  it("says where everything is and what matters", () => {
    const note = noughts({ start: "XX./.O./..." }).note();
    expect(note).toContain("Rows from the top: XX./.O./...");
    expect(note).toContain("YOUR turn");
    expect(note).toContain("The user would win with c1.");
    expect(note).toContain("Strongest: c1");
  });

  it("gives no advice when the user is to move, or the game is over", () => {
    expect(noughts().note()).not.toContain("Strongest");
    expect(noughts({ start: "XXX/OO./..." }).note()).toContain("the user won with a1, b1, c1");
  });

  it("uses column letters when pieces fall", () => {
    expect(four().note()).toContain("Free: a, b, c, d, e, f, g.");
  });
});

describe("the drawing", () => {
  it("is one statement per part, and every part is listed", () => {
    for (const board of [noughts({ start: "XO./.../..." }), four()]) {
      const [group, ...parts] = board.statements();
      for (const code of parts) expect(group).toContain(code.split(" = ")[0]);
      expect(parts.filter((code) => /_c\d+ = /.test(code))).toHaveLength(board.rules.cols * board.rules.rows);
      for (const code of [group!, ...parts]) expect(code).not.toContain("\n");
    }
  });

  it("knows which square a tapped part is", () => {
    const board = noughts({ start: "X../.../..." });
    expect(board.cellOfPart("board_c8")).toBe(8);
    expect(board.cellOfPart("board_c9")).toBeUndefined();
    expect(board.cellOfPart("other_c1")).toBeUndefined();
    expect(board.cellUnderPiece(board.pieceOf(0))).toBe(0);
  });

  it("lights up the winning line and lets the rest step back", () => {
    const codes = noughts({ start: "XXX/OO./..." }).statements();
    expect(codes.filter((code) => code.includes("pulse: true"))).toHaveLength(3);
    expect(codes.filter((code) => code.includes("opacity: 0.35"))).toHaveLength(2);
  });

  it("gives a new game new pieces", () => {
    const board = noughts();
    const before = board.pieceOf(0);
    board.restart();
    expect(board.pieceOf(0)).not.toBe(before);
  });

  it.each(["cross", "ring", "disc", "ball", "cube"])("can stand a %s on both kinds of board", (shape) => {
    for (const drop of [false, true]) {
      const board = noughts({ user: shape, drop });
      board.play(board.free()[0], "user" satisfies Side);
      expect(board.statements().at(-1)).toMatch(/^board_p1_0 = Group\(\[(Box|Torus|Cyl|Sphere)\(/);
    }
  });
});
