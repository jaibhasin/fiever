/** Tests for using a widget as the user would: pressing by name or number, and filling in what is on the page (widgets/program.ts). */
import { describe, expect, it } from "vitest";
import { look, press } from "../src/widgets/program.ts";

/** A row of places that two sides take in turns. Every free one is called the same, as the AI often writes it. */
const PLACES = `root = Card("Places", [row, wait])
$taken = ["", "", ""]
$turn = "me"
row = Stack(@Each(@Range(3), "i", Button($taken[i] == "" ? "free" : $taken[i], $taken[i] == "" ? Action([@Set($taken, @Replace($taken, i, $turn)), @Set($turn, $turn == "me" ? "fiever" : "me")]) : Action([]))), "row")
wait = Timer(0, @ToAssistant("Take a place."), $turn == "fiever" && @Includes($taken, ""))`;

const STORY = `root = Card("Story", [lines, form, mood, length, done])
$lines = []
$draft = ""
$mood = "calm"
$length = 3
$done = false
lines = Stack(@Each($lines, "l", Text(l)))
form = Stack([Input("draft", "Next line", $draft), Button("Add", $draft == "" ? Action([]) : Action([@Set($lines, @Concat($lines, $draft)), @Reset($draft)]))], "row")
mood = Select("mood", [SelectItem("calm", "Calm"), SelectItem("wild", "Wild")], $mood)
length = Slider("length", 1, 10, 1, $length, "Length")
done = Toggle("done", "Finished", $done)`;

describe("what there is to press", () => {
  it("is listed in order, with what can't be pressed now", async () => {
    const { things, waits } = await look(PLACES, { $taken: ["me", "", ""], $turn: "fiever" });
    expect(things).toEqual([{ name: "me", ready: false }, { name: "free", ready: true }, { name: "free", ready: true }]);
    expect(waits).toBe("Take a place.");
    expect((await look(PLACES, {})).waits).toBeUndefined();
  });

  it("includes the fields, with what fits in them", async () => {
    const { fields, things } = await look(STORY, {});
    expect(fields).toEqual([
      { name: "$draft", takes: "text" },
      { name: "$mood", takes: 'one of "calm", "wild"' },
      { name: "$length", takes: "a number from 1 to 10" },
    ]);
    expect(things).toEqual([{ name: "Add", ready: false }, { name: "Finished", ready: true }]);
  });
});

describe("pressing", () => {
  const now = { $taken: ["me", "", ""], $turn: "fiever" };

  it("takes the one with that number, though others have the same name", async () => {
    const { state, asked } = await press(PLACES, now, ["#3"]);
    expect(state).toEqual({ $taken: ["me", "", "fiever"], $turn: "me" });
    expect(asked).toEqual([]);
  });

  it("goes by name when only one can be meant, with quotes or without", async () => {
    for (const line of ["Finished", '"Finished"']) expect((await press(STORY, {}, [line])).state.$done).toBe(true);
    expect((await press(PLACES, { $taken: ["me", "fiever", ""], $turn: "fiever" }, ["free"])).state.$taken).toEqual(["me", "fiever", "fiever"]);
  });

  it("presses a 3D part by its name", async () => {
    const parts = `root = Figure("", [a, b])
$n = 0
a = Box([1, 1, 1], [0, 0, 0], "steel", {name: "left"}, @Set($n, 1))
b = Box([1, 1, 1], [2, 0, 0], "steel", {name: "right"}, @Set($n, 2))`;
    expect((await press(parts, {}, ["right"])).state.$n).toBe(2);
  });

  it("types, chooses and slides, and then presses", async () => {
    const { state } = await press(STORY, {}, ['$draft = "It rained."', "Add", '$mood = "wild"', "$length = 7"]);
    expect(state).toMatchObject({ $lines: ["It rained."], $draft: "", $mood: "wild", $length: 7 });
  });

  it.each([
    [["#1"], /"#1" can't be pressed now. Can be pressed now: #2 "free", #3 "free"/],
    [["me"], /"me" can't be pressed now/],
    [["free"], /There are 2 called "free". Write the number/],
    [["#9"], /There is no "#9"/],
    [["Resign"], /There is no "Resign"/],
    [['$taken = ["fiever", "fiever", "fiever"]'], /\$taken isn't a field on the page now/],
    [[], /nothing in the block/],
  ])("refuses %j", async (lines, why) => {
    await expect(press(PLACES, now, lines)).rejects.toThrow(why);
  });

  it.each([
    [["$length = 11"], /takes a number from 1 to 10/],
    [['$mood = "angry"'], /takes one of "calm", "wild"/],
    [["$draft = rain"], /takes text. Write text in "double quotes"/],
    [["Add"], /"Add" can't be pressed now/],
  ])("refuses what doesn't fit: %j", async (lines, why) => {
    await expect(press(STORY, {}, lines)).rejects.toThrow(why);
  });

  it("refuses a press that the widget's own rule ignores", async () => {
    const ignoring = 'root = Card("x", [b])\n$n = 5\nb = Button("More", @Set($n, $n < 5 ? $n + 1 : $n))';
    await expect(press(ignoring, {}, ["More"])).rejects.toThrow(/changed nothing/);
  });

  it("stops at the end of Fiever's own turn, and at the end of the user's", async () => {
    await expect(press(PLACES, now, ["#2", "#3"])).rejects.toThrow(/After "#2" your turn is over/);
    await expect(press(PLACES, {}, ["#1", "#2"])).rejects.toThrow(/After "#1" it is your turn, and you are asked/);
  });

  it("tells what a pressed button asks, in words that are worked out", async () => {
    const asks = 'root = Card("x", [b])\n$n = 0\nb = Button("Add", Action([@Set($n, $n + 1), @ToAssistant("Comment on " + $n)]))';
    const { asked, state } = await press(asks, {}, ["Add"]);
    expect(state.$n).toBe(1);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^Comment on/);
  });

  it("doesn't let Fiever ask itself", async () => {
    const asking = 'root = Card("x", [b, c])\n$n = 0\nb = Button("Hint", @ToAssistant("Give a hint"))\nc = Button("More", @Set($n, $n + 1))';
    await expect(press(asking, {}, ["Hint"])).rejects.toThrow(/only asks you/);
  });
});
