// soon.test.ts: checks that a place is kept free for each part that is named but not shown (src/soon.ts).
import { describe, expect, it } from "vitest";
import { withPlaces } from "../src/soon.ts";

const added = (program: string, waiting: string[] = []) => withPlaces(program, waiting).slice(program.length).trim();

describe("withPlaces", () => {
  it("keeps a place for each story that is still to come", () => {
    expect(added('root = Stack([a, b, c])\na = News(1, "First")')).toBe('b = Soon("news")\nc = Soon("news")');
  });

  it("goes by what a part will be, when the AI has written it already", () => {
    expect(added('root = Stack([a, b], "row")\na = Text("Hi")', ['b = Card([x])'])).toBe('b = Soon("box")');
  });

  it("keeps none in a column, where a new part changes nothing above it", () => {
    expect(added("root = Stack([a, b])\na = Table([x])")).toBe("");
  });

  it("keeps none before the first part is there, or once all are", () => {
    expect(added("root = Stack([a, b])", ['a = News(1, "First")'])).toBe("");
    expect(added('root = Stack([a, b])\na = Fact("1", "x")\nb = Fact("2", "y")')).toBe("");
  });

  it("finds a row that is written inside another part", () => {
    expect(added('root = Card([Stack([a, b], "row")])\na = Metric("Sales", 1)')).toBe('b = Soon("box")');
  });
});
