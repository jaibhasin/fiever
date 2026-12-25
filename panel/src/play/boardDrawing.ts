// boardDrawing.ts: turns a Board into ordinary lines of the drawing language, and finds the square that a
// tapped part belongs to. Fits in: play.ts puts these lines in the place of the AI's one Board line.

import type { Board, Side } from "./board.ts";

export const squareId = (board: Board, cell: number): string => `${board.name}_c${cell}`;
export const pieceId = (board: Board, index: number): string => `${board.name}_p${board.round}_${index}`;

/** The square this part is, or the one this piece stands on, because a tap often lands on the piece. */
export function squareOf(board: Board, id: string): number | undefined {
  const cell = board.rules.cols * board.rules.rows;
  const [, square] = new RegExp(`^${board.name}_c(\\d+)$`).exec(id) ?? [];
  if (square !== undefined && Number(square) < cell) return Number(square);
  return board.moves.find((_, index) => pieceId(board, index) === id)?.cell;
}

/** How the camera looks at a board: at one lying flat from above, at an upright one almost from the front. */
export const viewOf = (board: Board): string => `{tilt: ${board.rules.drop ? 10 : 47}}`;

/** A Figure with a tilt is looked at from this many degrees to the right, so a board turns as far to face the user. */
const FACING = 28.65;

const n = (value: number) => String(Math.round(value * 1000) / 1000);

export function drawBoard(board: Board): string[] {
  const { cols, rows, drop } = board.rules;
  const result = board.result();
  const parts: string[] = [];
  const codes: string[] = [];
  const add = (name: string, code: string) => {
    parts.push(name);
    codes.push(`${name} = ${code}`);
  };
  const at = (cell: number) => ({ x: (cell % cols) - (cols - 1) / 2, y: (rows - 1) / 2 - Math.floor(cell / cols) });

  // Seen by nobody: `room` keeps space free, so the camera doesn't move with the first piece.
  if (drop) {
    // Upright, like the real thing: a frame, and a dark hole behind every ring. A piece falls in from above.
    add(`${board.name}_room`, `Box([${n(cols + 1)}, ${n(rows + 2.1)}, 1.5], [0, 0.4, 0], "plastic", {opacity: 0, outline: false})`);
    add(`${board.name}_frame`, `Box([${n(cols + 0.3)}, ${n(rows + 0.3)}, 0.22], [0, 0, -0.16], "paint:#2C62C9", {bevel: 0.1})`);
    add(`${board.name}_foot`, `Box([${n(cols + 0.9)}, 0.22, 1.5], [0, ${n(-rows / 2 - 0.24)}, 0], "paint:#234FA3", {bevel: 0.08})`);
  } else {
    // Longer in front, which leaves a free strip under the board for whose turn it is.
    add(`${board.name}_room`, `Box([${n(cols + 0.2)}, 0.4, ${n(rows + 0.7)}], [0, 0.2, 0.35], "plastic", {opacity: 0, outline: false})`);
    add(`${board.name}_base`, `Box([${n(cols + 0.24)}, 0.16, ${n(rows + 0.24)}], [0, -0.16, 0], "paint:#4A3F35", {bevel: 0.07})`);
  }
  for (let cell = 0; cell < cols * rows; cell++) {
    const { x, y } = at(cell);
    const light = (Math.floor(cell / cols) + (cell % cols)) % 2 === 0;
    add(
      squareId(board, cell),
      drop
        ? `Group([Cyl(0.39, 0.05, [0, 0, -0.03], "paint:#17356F", {axis: "z", outline: false}), Torus(0.41, 0.045, [0, 0, 0.02], "paint:#3E78E6", {axis: "z", outline: false})], [${n(x)}, ${n(y)}, 0])`
        : `Box([0.94, 0.14, 0.94], [${n(x)}, 0, ${n(-y)}], "paint:${light ? "#EFE3CF" : "#DDCBAE"}", {bevel: 0.06, outline: false})`,
    );
  }
  board.moves.forEach(({ cell, side }, i) => {
    const { x, y } = at(cell);
    const won = result?.cells.includes(cell) ?? false;
    const faded = !!result && result.winner !== "nobody" && !won;
    const place = drop ? `[${n(x)}, ${n(y)}, 0.04]` : `[${n(x)}, 0.07, ${n(-y)}]`;
    add(pieceId(board, i), `Group([${piece(board, side, won ? ", pulse: true" : faded ? ", opacity: 0.35" : "")}], ${place})`);
  });
  return [`${board.name} = Group([${parts.join(", ")}], [0, 0, 0], {rotate: [0, ${FACING}, 0]})`, ...codes];
}

function piece(board: Board, side: Side, look: string): string {
  const paint = `"paint:${board.colors[side]}"`;
  if (board.hasDiscs) return `Cyl(0.37, 0.13, ${board.rules.drop ? "[0, 0, 0.02]" : "[0, 0.08, 0]"}, ${paint}, {axis: "${board.rules.drop ? "z" : "y"}", bevel: 0.04${look}})`;
  if (side === "fiever") return `Torus(0.27, 0.1, [0, 0.11, 0], ${paint}, {outline: true${look}})`;
  return [45, -45].map((turn) => `Box([0.8, 0.16, 0.19], [0, 0.1, 0], ${paint}, {bevel: 0.05, rotate: [0, ${turn}, 0]${look}})`).join(", ");
}
