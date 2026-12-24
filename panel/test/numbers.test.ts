import { describe, expect, it } from "vitest";
import { functions, withUnit } from "../src/play/numbers.ts";
import { inSentence, reachable } from "../src/play/program.ts";

const run = (name: string, args: Record<string, number>) => (functions.find((f) => f.name === name)!.fn as (a: unknown) => number)(args);

describe("sums and units", () => {
  it("works out the usual month's payment of a loan", () => {
    const growth = run("Pow", { base: 1 + 0.09 / 12, exponent: 240 });
    expect(Math.round((5_000_000 * (0.09 / 12) * growth) / (growth - 1))).toBe(44_986);
  });

  it("takes angles in degrees, and never gives a number that can't be drawn", () => {
    expect(run("Sin", { degrees: 30 })).toBeCloseTo(0.5);
    expect(run("Cos", { degrees: 60 })).toBeCloseTo(0.5);
    expect(run("Sqrt", { number: -4 })).toBe(0);
  });

  it("puts a unit where people put it", () => {
    expect([withUnit(2400, "rpm"), withUnit(44986.4, "₹"), withUnit(8.5, "%"), withUnit(-3, "$"), withUnit(45, "°")]).toEqual(["2,400 rpm", "₹44,986", "8.5%", "-$3", "45°"]);
  });
});

describe("reading a drawing", () => {
  it("knows what the page shows, and isn't fooled by words in a label", () => {
    const codes = ["root = Stack([fig])", 'fig = Figure("The heart", [l1])', 'l1 = Label(rotor, "heart")', "rotor = Cyl($r)", "$r = 1", "heart = Sphere(1)"];
    expect([...reachable(codes)].sort()).toEqual(["$r", "fig", "l1", "root", "rotor"]);
  });

  it("writes a name inside a sentence", () => {
    expect([inSentence("Main vein"), inSentence("DNA"), inSentence("aorta")]).toEqual(["main vein", "DNA", "aorta"]);
  });
});
