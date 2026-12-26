/** Tests for trying a widget out without a page (widgets/program.ts). */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { act, change, findProblems, tidy } from "../src/widgets/program.ts";

const problemsOf = async (text: string, state = {}) => findProblems(await tidy(text), state);
const COUNTER = `root = Card("Glasses", [count, more])
$n = 0
count = Text($n + " of 8", "heading")
more = Button("One more", $n >= 8 ? Action([]) : @Set($n, $n + 1))
adds = Check("a tap adds one", {n: 3}, ["One more"], $n == 4)`;

describe("a widget that works", () => {
  // Written by hand, to stand in for the AI. None of them is in the app: see dev/widgets/README.md.
  const folder = new URL("../dev/widgets/", import.meta.url);
  const samples = readdirSync(folder).filter((name) => name.endsWith(".txt"));

  it.each(samples)("%s: runs, passes its own checks, and has nothing to correct", async (name) => {
    const block = /```widget [^\n]*\n([\s\S]*?)```/.exec(readFileSync(new URL(name, folder), "utf8"))![1]!;
    const code = await tidy(block);
    expect(code.checks.length).toBeGreaterThan(0);
    expect(code.program).not.toContain("Check(");
    expect(await findProblems(code)).toEqual([]);
  });
});

describe("a widget with a mistake", () => {
  it("fails its own check, and says how things stood", async () => {
    const [problem] = await problemsOf(COUNTER.replace("$n + 1)", "$n + 2)"));
    expect(problem).toContain('Check adds ("a tap adds one") is not true');
    expect(problem).toContain('{"$n":5}');
    expect(problem).toContain("It compares 5 with 4.");
    // The kind that can't be seen in the state.
    const [fraction] = await problemsOf(COUNTER.replace("$n == 4)", "10000 * @Pow(1 + 10 / 100, 2) == 12100)"));
    expect(fraction).toContain("It compares 12100.000000000002 with 12100.");
  });

  it.each([
    ["a name that isn't there", 'root = Card("x", [missing])', "missing"],
    ["a part that doesn't exist", 'root = Card("x", [Gauge(3)])', "Gauge"],
    ["a check that stands on the page", COUNTER.replace("[count, more]", "[count, more, adds]"), "adds is a Check"],
    ["an object where words should be", 'root = Card("x", [note])\nitems = [{name: "Milk"}]\nnote = Text("Buy " + @First(items))', "note shows a whole object as text"],
    ["a part inside a Text", 'root = Card("x", [note])\n$n = 1\nfact = $n == 1 ? Text("Big") : null\nnote = Text(fact)', "note shows a whole object as text"],
    ["no root", "$n = 1", "no root"],
    ["nothing on the page", "root = Stack([])\n$n = 1", undefined],
    ["a Timer left out of every list", 'root = Card("x", [Text($n)])\n$n = 0\ntick = Timer(1, @Set($n, $n + 1))', "Nothing uses tick"],
    ["a random start that the language can't do", 'root = Card("x", [Text(@Count($d))])\n$d = @Shuffle([1, 2, 3])', "$d can't start with @Shuffle"],
    ["a setup that would run each time it is opened", 'root = Card("x", [Text($n), t])\n$n = 0\nt = Timer(0, @Set($n, 5))', "third argument"],
    ["a mistake that only shows after a tap", 'root = Card("x", [go, show])\n$n = 3\ngo = Button("Go", @Set($n, "ten"))\nshow = Text(@Count(@Range($n)))', 'after a tap on "Go"'],
    ["a check that taps something that isn't there", `${COUNTER}\nbad = Check("reset", {}, ["Reset"], $n == 0)`, 'nothing that can be tapped is called "Reset"'],
    ["a check that isn't valid", `${COUNTER}\nbad = Check("x", {}, [], nope)`, "nope"],
  ])("%s", async (_, text, expected) => {
    const problems = await problemsOf(text);
    if (expected === undefined) expect(problems).toEqual([]); // it is dull, but not wrong
    else expect(problems.join("\n")).toContain(expected);
  });

  const OVER = `root = Card("x", [more, late])
$n = 0
over = $n > 1
more = Button("More", $n > 5 ? Action([]) : @Set($n, $n + 1))
late = Text($over ? "over" : "on")`;

  it("says once that nothing sets a $name, and what was meant", async () => {
    const problems = await problemsOf(OVER);
    expect(problems.filter((problem) => problem.includes("$over"))).toEqual(["late: $over is read, but nothing gives it a value. Did you mean over, without the $?"]);
  });

  it("isn't fooled by a value that is left from before", async () => {
    // The page saves every $name it reads, so after one use there is a value for $over in the file.
    expect((await problemsOf(OVER, { $n: 1, $over: null })).join()).toContain("Did you mean over");
    expect((await problemsOf(OVER, { $n: 1, $over: true })).join()).toContain("Did you mean over");
  });

  it("gives a handful at once, not a wall", async () => {
    const text = `root = Card("x", [${Array.from({ length: 30 }, (_, i) => `gone${i}`).join(", ")}])`;
    expect((await problemsOf(text)).length).toBeLessThanOrEqual(6);
  });
});

describe("a check", () => {
  it("starts from its own state, with or without the $", async () => {
    expect(await problemsOf(`${COUNTER}\nb = Check("x", {"$n": 7}, ["One more"], $n == 8)`)).toEqual([]);
  });

  it("lets the clock run for a number", async () => {
    const text = 'root = Card("x", [Text($n), t])\n$n = 10\nt = Timer(1, @Set($n, $n - 1), $n > 0)';
    expect(await problemsOf(`${text}\nends = Check("it stops at zero", {}, [15], $n == 0)`)).toEqual([]);
  });
});

describe("changing one", () => {
  it("puts the new lines in, drops what nothing uses, and keeps the checks", async () => {
    const old = await tidy(COUNTER);
    const now = await change(old, 'more = Button("Add a glass", @Set($n, $n + 1), "secondary")\nadds = Check("a tap adds one", {}, ["Add a glass"], $n == 1)');
    expect(now.program).toContain('"Add a glass"');
    expect(now.program).not.toContain('"One more"');
    expect(now.checks).toHaveLength(1);
    expect(await findProblems(now, { $n: 5 })).toEqual([]);
    const without = await change(old, 'root = Card("Glasses", [count])\nmore = null');
    expect(without.program).not.toContain("more =");
  });

  it("must work with what is in it already", async () => {
    const code = await tidy('root = Card("x", [Text(@Join(@Range($n), ", "))])\n$n = 3');
    expect(await findProblems(code)).toEqual([]);
    expect((await findProblems(code, { $n: "three" })).join()).toContain("Range"); // it held a word before
  });
});

describe("acting in one", () => {
  it("does what a button could, and gives the new state", async () => {
    const { program } = await tidy(COUNTER);
    expect(await act(program, { $n: 2 }, "@Set($n, $n + 1)")).toEqual({ $n: 3 });
    expect(await act(program, { $n: 2 }, "Action([@Set($n, 7), @Set($n, $n + 1)])")).toEqual({ $n: 8 });
    expect(await act(program, { $n: 2 }, "@Reset($n)")).toEqual({ $n: 0 });
  });

  it("asks its conditions after what the step before did, as the guide says", async () => {
    // Written like widgets that were saved before: the other side only answers when the game isn't won by now.
    const game = `root = Card("Row", [Text(won ? "You win" : "Go on")])
$row = ["X", "", ""]
won = $row[0] == "X" && $row[1] == "X"`;
    const play = (at: number) => act(game, {}, `Action([@Set($row, @Replace($row, ${at}, "X")), won ? Action([]) : @Set($row, @Replace($row, 1, "O"))])`);
    expect((await play(1)).$row).toEqual(["X", "X", ""]);
    expect((await play(2)).$row).toEqual(["X", "O", "X"]);
  });

  it("refuses anything else, in words the AI can use", async () => {
    const { program } = await tidy(COUNTER);
    await expect(act(program, {}, "@Set($n, nope)")).rejects.toThrow("nope");
    await expect(act(program, {}, "$n")).rejects.toThrow("not an action");
    // Links and questions to the assistant are actions too, but nobody listens to them here.
    expect(await act(program, { $n: 1 }, '@OpenUrl("https://example.com")')).toEqual({ $n: 1 });
  });
});
