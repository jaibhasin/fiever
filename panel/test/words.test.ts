import { describe, expect, it } from "vitest";
import { readCall, readState } from "../src/play/words.ts";

describe("reading a call", () => {
  it("reads text, numbers, names, lists and objects", () => {
    expect(readCall('b = Board({cols: 3, "drop": true, start: "X.O"})')).toEqual({ name: "b", type: "Board", args: [{ cols: 3, drop: true, start: "X.O" }] });
    expect(readCall('f = Find([intake, squeeze], "Tap them, in order (all 2)")')).toEqual({
      name: "f", type: "Find", args: [[{ ref: "intake" }, { ref: "squeeze" }], "Tap them, in order (all 2)"],
    });
    expect(readCall("m = Move('it\\'s', -1.5, null)")?.args).toEqual(["it's", -1.5, null]);
    expect(readCall("m = Move()")?.args).toEqual([]);
  });

  it.each(["m = Move(", 'm = Move("a"', "m = Move(1 + 2)", "m = Move(a b)", "Move(1)", "m = 5", 'm = Move("a")) x', "m = Move({a})"])("leaves %s alone", (code) => {
    expect(readCall(code)).toBeUndefined();
  });

  it("keeps odd keys harmless", () => {
    const board = readCall('b = Board({__proto__: {drop: true}, constructor: 1})')!.args[0] as Record<string, unknown>;
    expect(board.drop).toBeUndefined();
  });
});

describe("reading a value", () => {
  it("reads plain values", () => {
    expect(readState("$throttle = 0.3")).toEqual({ name: "$throttle", value: 0.3 });
    expect(readState('$seen = ["a", 2]')).toEqual({ name: "$seen", value: ["a", 2] });
    expect(readState("$on = false")).toEqual({ name: "$on", value: false });
  });
  it.each(["$a = $b", "$a = 1 + 2", "$a == 3", "a = 3", "$a = b", "$a ="])("leaves %s to the renderer", (code) => {
    expect(readState(code)).toBeUndefined();
  });
});
