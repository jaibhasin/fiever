import { describe, expect, it } from "vitest";
import { checkScene, namesIn } from "../dev/play/checkScene.ts";
import * as saved from "../../panel/dev/playAnswers.ts";

const quiz = [...saved.HEART, saved.HEART_QUIZ];

describe("the names a line uses", () => {
  it("are told apart from texts, options, functions and choices", () => {
    expect(namesIn('a = Group([b, c], [0, d, 0], {spin: $rpm / 4, color: on ? red : "e"}, @Set($x, !$x))')).toEqual(["b", "c", "d", "$rpm", "on", "red", "$x"]);
    expect(namesIn("power = @Round($rpm * 0.05, 1)")).toEqual(["$rpm"]);
  });
});

describe("a drawing to play with", () => {
  it.each([
    ["noughts and crosses", saved.NOUGHTS, "game"], ["connect four", saved.CONNECT, "game"], ["the heart quiz", quiz, "quiz"],
    ["the engine", saved.ENGINE, "values"], ["the circuit", saved.CIRCUIT, "values"], ["the loans", saved.LOAN, "values"], ["the cannon", saved.LAUNCH, "values"],
  ] as const)("has nothing wrong: %s", (_, codes, kind) => {
    expect(checkScene([...codes], kind)).toEqual([]);
  });

  it("has everything it names", () => {
    expect(checkScene([], "game")).toEqual(["there is no root, so nothing shows"]);
    expect(checkScene(["root = Stack([fig])", "fig = Figure(\"Fan\", [fan])", "lid = Box([1, 1, 1])"], "game")).toEqual([
      "fig uses fan, which isn't there", "lid is written but never shown", "there is no Board to play on",
    ]);
  });

  it("lets the user begin soon", () => {
    expect(checkScene(saved.NOUGHTS, "game", "word ".repeat(60))).toEqual(["Fiever speaks 60 words before the user can play"]);
  });

  it("asks about parts that are there, without giving the answer away", () => {
    const codes = [...saved.HEART, 'l = Label(aorta, "Aorta")', 'quiz = Quiz([[aorta, "Aorta", "Where is the aorta?", ""], [spleen, "Spleen", "What cleans blood?", "It is soft."]])']
      .map((code) => code.replace("valve])", "valve, l])"));
    const problems = checkScene(codes, "quiz");
    expect(problems).toContain("the quiz has only 2 questions");
    expect(problems).toContain("a label already gives away Aorta");
    expect(problems).toContain("the question about Aorta has the answer in it");
    expect(problems).toContain("there is nothing to learn after finding Aorta");
    expect(problems).toContain("the quiz asks for spleen, which isn't in the drawing");
  });

  it("has controls that do something the user can see", () => {
    const poor = [
      'root = Stack([fig, s], "column")', "$heat = 900", "$idle = 1", 'fig = Figure("Stove", [pan])',
      "pan = Cyl($heat / 100, 1)", 's = Slider("heat", 0, 500, 1, $heat, "Heat")',
    ];
    expect(checkScene(poor, "values")).toEqual([
      "$heat changes only pan",
      "nothing changes $idle", "$idle changes nothing that shows",
      "s starts at 900, outside 0 to 500", "s has no unit",
    ]);
  });
});
