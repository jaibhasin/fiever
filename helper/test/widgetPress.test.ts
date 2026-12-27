/**
 * Tests for using a widget as the user would (Live in widgets/program.ts): what the AI is shown, that it can only do
 * what the page allows, and that it never hits another item than the one it saw.
 */
import { describe, expect, it } from "vitest";
import type { ControlStep } from "../vendor/widget-language.mjs";
import { Live } from "../src/widgets/program.ts";
import type { State } from "../src/widgets/program.ts";
import { listed, readSteps } from "../src/widgets/words.ts";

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

/** Two rows look just the same. Only the program knows that they are two. */
const TWINS = `root = Card("Things", [rows, clear])
$things = [{id: 1, name: "Milk"}, {id: 2, name: "Milk"}, {id: 3, name: "Eggs"}]
$picked = "Milk"
rows = Stack(@Each($things, "t", Stack([Text(t.name), Button("Delete", @Set($things, @Filter($things, "id", "!=", t.id)))], "row")))
clear = Stack([Text($picked), Button("Clear", @Set($things, @Filter($things, "name", "!=", $picked)))], "row")`;
const MILK_1 = { id: 1, name: "Milk" }, MILK_2 = { id: 2, name: "Milk" }, EGGS = { id: 3, name: "Eggs" };

/** A copy that the AI has just looked at. */
async function seen(program: string, state: State = {}) {
  const live = await Live.start(program, state);
  return { live, view: live.look() };
}
const use = async (program: string, state: State, ...steps: ControlStep[]) => {
  const { live } = await seen(program, state);
  const asked = await live.use(steps);
  return { state: live.state, asked };
};
const press = (control: string): ControlStep => ({ control });

describe("what the AI is shown", () => {
  it("is everything that can be used now, with the words next to it, and whose turn it is", async () => {
    const { view } = await seen(PLACES, { $taken: ["me", "", ""], $turn: "fiever" });
    expect(view.controls.map(({ name }) => name)).toEqual(["free", "free"]);
    expect(view.waits).toBe("Take a place.");
    expect((await seen(PLACES)).view.waits).toBeUndefined();
  });

  it("says what fits in a field, and tells two of the same name apart", async () => {
    expect(listed((await seen(STORY)).view.controls)).toBe([
      '  "Next line" (text field, now "") next to "Story"',
      '  "mood" (choice, now "calm", one of "calm", "wild") next to "Story"',
      '  "Length" (slider, now 3, from 1 to 10 in steps of 1) next to "Story"',
      '  "Finished" (switch, now off) next to "Story"',
    ].join("\n"));
    const [first, second, third] = listed((await seen(TWINS)).view.controls).split("\n");
    expect(first).toMatch(/^  "Delete" \(button\) next to "Milk": #\S+$/);
    expect(second).toMatch(/next to "Milk": #/);
    expect(second).not.toBe(first);
    expect(third).toMatch(/next to "Eggs": #/);
  });
});

describe("the lines of a press block", () => {
  it.each<[string, ControlStep]>([
    ["Add", { control: "Add" }],
    ['"Add"', { control: "Add" }],
    ["#rows.2:1", { control: "#rows.2:1" }],
    ["=", { control: "=" }],
    ['Add a task = "Buy = milk"', { control: "Add a task", value: "Buy = milk" }],
    ['"Next line" = It rained.', { control: "Next line", value: "It rained." }],
    ["Length = 7", { control: "Length", value: 7 }],
    ["Finished = true", { control: "Finished", value: true }],
  ])("%s", (line, step) => expect(readSteps(`\n${line}\n`)).toEqual([step]));
});

describe("using it", () => {
  const now = { $taken: ["me", "", ""], $turn: "fiever" };

  it("takes the one with that id, though others have the same name", async () => {
    const { live, view } = await seen(PLACES, now);
    expect(await live.use([press(view.controls[1]!.id)])).toBeUndefined();
    expect(live.state).toEqual({ $taken: ["me", "", "fiever"], $turn: "me" });
  });

  it("takes the name and the id together, as a small model may write them", async () => {
    const { live, view } = await seen(TWINS);
    await live.use([press(`"Delete" ${view.controls[1]!.id}`)]);
    expect(live.state.$things).toEqual([MILK_1, EGGS]);
    // Not when they don't belong together, and not when that id is from somewhere else.
    await expect(live.use([press(`Clear ${view.controls[0]!.id}`)])).rejects.toThrow(/Nothing is called/);
    await expect((await Live.start(TWINS, {})).use([press(`Delete ${view.controls[0]!.id}`)])).rejects.toThrow(/not from the list as it is now/);
  });

  it("goes by name when only one can be meant", async () => {
    expect((await use(STORY, {}, press("Finished"))).state.$done).toBe(true);
    expect((await use(PLACES, { $taken: ["me", "fiever", ""], $turn: "fiever" }, press("free"))).state.$taken).toEqual(["me", "fiever", "fiever"]);
  });

  it("presses a 3D part by its name", async () => {
    const parts = `root = Figure("", [a, b])
$n = 0
a = Box([1, 1, 1], [0, 0, 0], "steel", {name: "left"}, @Set($n, 1))
b = Box([1, 1, 1], [2, 0, 0], "steel", {name: "right"}, @Set($n, 2))`;
    expect((await use(parts, {}, press("right"))).state.$n).toBe(2);
  });

  it("types, chooses and slides, and presses what only comes up by that", async () => {
    const { state } = await use(STORY, {}, { control: "Next line", value: "It rained." }, press("Add"), { control: "mood", value: "wild" }, { control: "Length", value: 7 });
    expect(state).toMatchObject({ $lines: ["It rained."], $draft: "", $mood: "wild", $length: 7 });
  });

  it("does all steps or none", async () => {
    const { live } = await seen(STORY);
    await expect(live.use([{ control: "Next line", value: "It rained." }, press("Add"), { control: "Length", value: 99 }])).rejects.toThrow(/Step 3/);
    expect(live.state).toMatchObject({ $lines: [], $draft: "", $length: 3 });
  });

  // The words come from the renderer, and the AI gets them as they are. Here only what the AI has to learn from them.
  it.each<[string, ControlStep, RegExp]>([
    [PLACES, press("me"), /"me" can't be used now/],
    [PLACES, press("free"), /2 controls are called "free"\. Use an id: #/],
    [PLACES, press("Resign"), /Nothing is called "Resign"\. There is "free"/],
    [STORY, { control: "Length", value: 11 }, /takes a number from 1 to 10/],
    [STORY, { control: "mood", value: "angry" }, /takes one of "calm", "wild"/],
    [STORY, press("Add"), /"Add" can't be used now/],
    [STORY, { control: "$lines", value: "x" }, /Nothing is called "\$lines"/],
  ])("says why not: %#", async (program, step, why) => {
    await expect(use(program, program === PLACES ? now : {}, step)).rejects.toThrow(why);
  });

  it("wants something to do", async () => {
    await expect(use(PLACES, now)).rejects.toThrow(/nothing in the block/);
  });

  it("refuses a press that the widget's own rule ignores", async () => {
    const ignoring = 'root = Card("x", [b])\n$n = 5\nb = Button("More", @Set($n, $n < 5 ? $n + 1 : $n))';
    await expect(use(ignoring, {}, press("More"))).rejects.toThrow(/changed nothing/);
  });

  it("can't press a button without an action, because the page turns it off", async () => {
    const two = 'root = Card("x", [one, reset])\n$n = 0\none = Button("One", @Set($n, $n + 1))\nreset = Button("Reset", $n > 5 ? @Set($n, 0) : null)';
    const { live, view } = await seen(two);
    expect(view.controls.map(({ name }) => name)).toEqual(["One"]);
    await expect(live.use([press("Reset")])).rejects.toThrow('"Reset" can\'t be used now');
    await expect(live.use([press("One"), press("Reset")])).rejects.toThrow('"Reset" can\'t be used now'); // and asks nobody
    expect((await use(two, { $n: 6 }, press("Reset"))).state.$n).toBe(0);
  });

  it("can press a button that works only once, also when it asks with its own words", async () => {
    // After the press it has no action any more, just like one that never had one.
    const once = 'root = Card("x", [hint, more])\n$used = false\n$n = 0\nhint = Button("Give me a hint", $used ? null : Action([@Set($used, true), @ToAssistant("Give me a hint")]))\nmore = Button("More", @Set($n, $n + 1))';
    expect(await use(once, {}, press("Give me a hint"))).toMatchObject({ asked: "Give me a hint", state: { $used: true } });
    expect(await use(once, {}, press("More"), press("Give me a hint"))).toMatchObject({ asked: "Give me a hint", state: { $n: 1 } });
    await expect(use(once, { $used: true }, press("Give me a hint"))).rejects.toThrow("can't be used now");
  });

  it("goes on in a widget that was saved with a $name nothing sets", async () => {
    const old = 'root = Card("x", [Text($over ? "over" : "on"), one])\n$n = 0\none = Button("One", @Set($n, $n + 1))';
    for (const state of [{}, { $n: 0, $over: null }]) expect((await use(old, state, press("One"))).state.$n).toBe(1);
  });

  it("stops at the end of Fiever's own turn, and at the end of the user's", async () => {
    const his = await seen(PLACES, now);
    await expect(his.live.use(his.view.controls.map(({ id }) => press(id)))).rejects.toThrow(/your turn is over/);
    const mine = await seen(PLACES);
    await expect(mine.live.use(mine.view.controls.slice(0, 2).map(({ id }) => press(id)))).rejects.toThrow(/it is your turn, and you are asked/);
  });

  it("tells what a pressed button asks, in words that are worked out", async () => {
    const asks = 'root = Card("x", [b])\n$n = 0\nb = Button("Add", Action([@Set($n, $n + 1), @ToAssistant("Comment on " + $n)]))';
    const { asked, state } = await use(asks, {}, press("Add"));
    expect(state.$n).toBe(1);
    expect(asked).toMatch(/^Comment on/);
  });

  it("doesn't let Fiever ask itself", async () => {
    const asking = 'root = Card("x", [b, c])\n$n = 0\nb = Button("Hint", @ToAssistant("Give a hint"))\nc = Button("More", @Set($n, $n + 1))';
    await expect(use(asking, {}, press("Hint"))).rejects.toThrow(/only asks you/);
  });

  it("fills in a Form that has no $names, and checks it as the page does", async () => {
    const form = 'root = Card("x", [f])\nf = Form("f", [Input("mail", "Email", null, {email: true, required: true}), Button("Send", @ToAssistant("Handle it"))])';
    await expect(use(form, {}, press("Send"))).rejects.toThrow(/"Email" isn't right/);
    const { asked, state } = await use(form, {}, { control: "Email", value: "asha@example.com" }, press("Send"));
    expect(asked).toBe("Handle it");
    expect(JSON.stringify(state)).toContain("asha@example.com");
  });
});

describe("when the widget changes after the AI has looked", () => {
  it("looks again before anything is pressed", async () => {
    const { live, view } = await seen(TWINS);
    await expect(live.follow(TWINS, { $things: [MILK_2, EGGS] })).rejects.toThrow(/has changed since you looked/);
    // The id of the second milk still means the second milk, though it is the first row now.
    await live.use([press(view.controls[1]!.id)]);
    expect(live.state.$things).toEqual([EGGS]);
  });

  it("never takes the row that moved up for the one that is gone", async () => {
    const { live, view } = await seen(TWINS);
    await live.follow(TWINS, { $things: [MILK_2, EGGS] }).catch(() => {});
    await expect(live.use([press(view.controls[0]!.id)])).rejects.toThrow(/Nothing has the id/);
    expect(live.state.$things).toEqual([MILK_2, EGGS]);
  });

  it("isn't disturbed by what is no change", async () => {
    const { live } = await seen(TWINS);
    await live.follow(TWINS, { $things: [MILK_1, MILK_2, EGGS], $picked: "Milk" });
    await live.follow(TWINS, {});
  });

  const CLOCK = `${TWINS.replace("[rows, clear]", "[rows, clear, time, tick]")}
$s = 0
time = Stack([Text("0:" + $s), Button("Stop", @Set($picked, "none"))], "row")
tick = Timer(1, @Set($s, $s + 1))`;

  it("goes on when only a clock has moved, and presses what it saw", async () => {
    const { live } = await seen(CLOCK, { $s: 41 });
    await live.follow(CLOCK, { $s: 43 });
    await live.use([press("Stop")]);
    expect(live.state).toMatchObject({ $s: 43, $picked: "none" });
  });

  it("isn't fooled by a clock: a name means what had it when the AI looked", async () => {
    // One "Delete" is left, but the AI saw three, and it can't know which.
    const gone = await seen(CLOCK);
    await gone.live.follow(CLOCK, { $things: [EGGS], $s: 2 });
    await expect(gone.live.use([press("Delete")])).rejects.toThrow(/has changed since you looked/);
    // The same button now clears something else than what stood next to it.
    const other = await seen(CLOCK);
    await other.live.follow(CLOCK, { $picked: "Eggs", $s: 2 });
    await expect(other.live.use([press("Clear")])).rejects.toThrow(/has changed since you looked/);
  });

  it("doesn't take ids from a copy that is gone, or from nowhere", async () => {
    const { live, view } = await seen(TWINS);
    await expect(live.follow(`${TWINS}\nmore = null`, { $things: [MILK_2, EGGS] })).rejects.toThrow(/has changed/);
    const again = live.look();
    await expect(live.use([press(view.controls[0]!.id)])).rejects.toThrow(/not from the list as it is now/);
    // What it sees now, it can use.
    await live.use([press(again.controls[1]!.id)]);
    expect(live.state.$things).toEqual([MILK_2]);
    await expect((await Live.start(TWINS, {})).use([press(view.controls[0]!.id)])).rejects.toThrow(/not from the list as it is now/);
  });

  it("doesn't take the id of a row that it never saw", async () => {
    const { live } = await seen(TWINS, { $things: [MILK_1, MILK_2] });
    const rows = (await seen(TWINS)).view.controls;
    await expect(live.use([press(rows[2]!.id)])).rejects.toThrow(/not from the list as it is now/);
    // The user has added it since then, and a clock may do that without the AI looking again.
    const clock = await seen(CLOCK, { $things: [MILK_1, MILK_2] });
    await clock.live.follow(CLOCK, { $things: [MILK_1, MILK_2, EGGS] });
    await expect(clock.live.use([press(rows[2]!.id)])).rejects.toThrow(/not from the list as it is now/);
  });

  it("doesn't press another row when a new copy started without the AI looking", async () => {
    // Emptying a Form needs a new copy. In it, Eggs has the id that a Milk had before.
    const program = `${TWINS.replace("[rows, clear]", "[f, rows, clear]")}\nf = Form("f", [Input("mail", "Email"), Button("Send", @Set($picked, "sent"))])`;
    const milk = await seen(program);
    await milk.live.use([{ control: "Email", value: "a" }]);
    const row = milk.view.controls.filter(({ name }) => name === "Delete")[1]!;
    await milk.live.put({ $things: [MILK_2, EGGS] });
    await expect(milk.live.use([press(row.id)])).rejects.toThrow(/has changed since you looked/);
    expect(milk.live.state.$things).toEqual([MILK_2, EGGS]);
    // The same by a name that only one row has.
    const named = await seen(program.replace('Button("Delete"', 'Button("Delete " + t.name'), { $things: [MILK_1, EGGS] });
    await named.live.use([{ control: "Email", value: "a" }]);
    await named.live.put({ $things: [EGGS, MILK_2] });
    await expect(named.live.use([press("Delete Milk")])).rejects.toThrow(/has changed since you looked/);
  });

  it("can put back everything, also what was typed into a Form", async () => {
    const form = 'root = Card("x", [f])\n$n = 0\nf = Form("f", [Input("mail", "Email"), Button("More", @Set($n, $n + 1))])';
    const { live } = await seen(form);
    const before = live.state;
    await live.use([{ control: "Email", value: "a" }, press("More")]);
    await live.put({});
    expect(live.state).toEqual(before);
  });
});
