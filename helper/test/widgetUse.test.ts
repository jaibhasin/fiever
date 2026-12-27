/** Tests for acting in a widget by voice: Fiever does it first, and only then says that it is done (widgets/keeper.ts, turn.ts). */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ToolCalls } from "../src/models/types.ts";
import { WidgetKeeper } from "../src/widgets/keeper.ts";
import { startOf } from "../src/widgets/program.ts";
import { WidgetStore } from "../src/widgets/store.ts";
import { setupTurns } from "./setupTurns.ts";

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "fiever-use-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const LIST = `root = Card("To-do", [rows, form])
$items = [{id: 1, text: "Shoes", done: false}, {id: 2, text: "Sunglasses", done: false}]
$draft = ""
rows = @Each($items, "t", Toggle(t.id + "", t.text, t.done, @Set($items, @Each($items, "x", x.id == t.id ? @Merge(x, {done: !x.done}) : x))))
form = Stack([Input("draft", "New task", $draft), Button("Add", $draft == "" ? Action([]) : Action([@Set($items, @Concat($items, {id: @Count($items) + 1, text: $draft, done: false})), @Reset($draft)]))], "row")`;
const SHOES = { id: 1, text: "Shoes", done: true };
const SUNGLASSES = { id: 2, text: "Sunglasses", done: false };

type Input = { widget?: string; steps?: { fill?: { control: string; value: unknown }[]; press?: string }[]; change?: string[] };
const use = (...inputs: Input[]): ToolCalls => ({ calls: inputs.map((input, i) => ({ id: `c${i}`, name: "use_widget", input: { widget: "To-Do List", ...input } })), replay: [] });
const press = (name: string): Input => ({ steps: [{ press: name }] });
const block = (verb: string, text: string, name = "To-Do List") => `\`\`\`${verb} ${name}\n${text}\n\`\`\`\n`;

/** A list that the user has used, so it has things saved in it. With other `kept` things, it is as they are. */
function setup(kept: { program?: string; state?: Record<string, unknown> } = {}) {
  const store = () => new WidgetStore(folder);
  const id = store().newId();
  store().save({ id, name: "To-Do List", program: LIST, checks: [], state: { $items: [SHOES, SUNGLASSES] }, ...kept });
  const t = setupTurns((send) => new WidgetKeeper({ store: store(), send }));
  t.keeper.openById(id);
  t.sent.length = 0;
  const items = () => store().get(id)!.state.$items as { text: string; done: boolean }[];
  /** What the AI heard back from its last tool use. */
  const heard = () => t.calls.flatMap(({ messages }) => messages).filter((m) => m.role === "tools").at(-1)!.results.map(({ text }) => text).join("\n");
  return { ...t, id, store, items, heard };
}

describe("Fiever acts first, then says it", () => {
  it("speaks only when the change is saved", async () => {
    const t = setup();
    const doneWhenSpoken: boolean[] = [];
    const push = t.sent.push.bind(t.sent);
    t.sent.push = (...messages) => {
      if (messages.some(({ type }) => type === "turn.speech")) doneWhenSpoken.push(t.items()[1]!.done);
      return push(...messages);
    };
    await t.say("I just ordered sunglasses", ["Ticked it off.", use(press("Sunglasses"))], "");
    expect(t.items()[1]!.done).toBe(true);
    expect(t.spoken()).toEqual(["Ticked it off."]);
    expect(doneWhenSpoken[0]).toBe(true);
    expect(t.heard()).toContain('1: {"id":2,"text":"Sunglasses","done":true}');
  });

  it("never says done when the change failed, but that it failed", async () => {
    const t = setup();
    await t.say("I just ordered a hat", ["Ticked it off.", use(press("Hat"))], "There is no hat on your list.");
    expect(t.spoken()).toEqual(["There is no hat on your list."]);
    expect(t.heard()).toMatch(/^Not done/);
    expect(t.heard()).toContain("hasn't heard");
    expect(t.items()).toEqual([SHOES, SUNGLASSES]);
  });

  it("drops the words when only one of two changes worked", async () => {
    const t = setup();
    await t.say("Tick both", ["Both are ticked.", use(press("Sunglasses"), press("Hat"))], "Only the sunglasses are ticked.");
    expect(t.spoken()).toEqual(["Only the sunglasses are ticked."]);
    expect(t.items()[1]!.done).toBe(true);
  });

  it("asks for words when a change failed and the AI says nothing", async () => {
    const t = setup();
    await t.say("Tick the hat", [use(press("Hat"))], "", "That didn't work.");
    expect(t.spoken()).toEqual(["That didn't work."]);
  });

  it("fills in and presses, and changes values when nothing on the page can", async () => {
    const t = setup();
    await t.say("Add milk", [use({ steps: [{ fill: [{ control: "New task", value: "Milk" }], press: "Add" }] })], "Milk is on it.");
    await t.say("Milk first", [use({ change: ['@Set($items, @Each([2, 0, 1], "i", $items[i]))'] })], "Done.");
    expect(t.items().map(({ text }) => text)).toEqual(["Milk", "Shoes", "Sunglasses"]);
  });

  it("does two changes of one step one after the other", async () => {
    const t = setup();
    const add = (text: string) => use({ steps: [{ fill: [{ control: "New task", value: text }], press: "Add" }] }).calls[0]!.input as Input;
    await t.say("Add milk and eggs", [use(add("Milk"), add("Eggs"))], "Both are on it.");
    expect(t.items().map(({ text }) => text)).toEqual(["Shoes", "Sunglasses", "Milk", "Eggs"]);
  });

  it("takes no block for it any more, and nobody hears that it is done", async () => {
    const t = setup();
    await t.say("I just ordered sunglasses", `Ticked it off.\n${block("press", "Sunglasses")}`, [use(press("Sunglasses"))], "It's ticked.");
    expect(t.spoken()).toEqual(["It's ticked."]);
    expect(t.items()[1]!.done).toBe(true);
  });

  it("does what it only said it did, without another word", async () => {
    const t = setup();
    await t.say("I just ordered sunglasses", "Ticked it off.", "YES", [use(press("Sunglasses"))]);
    expect(t.items()[1]!.done).toBe(true);
    expect(t.spoken()).toEqual(["Ticked it off."]);
  });

  it("says so when that can't be done after all", async () => {
    const t = setup();
    await t.say("I just ordered a hat", "Ticked it off.", "YES", [use(press("Hat"))], "Sorry, there is no hat on it.");
    expect(t.spoken()).toEqual(["Ticked it off.", "Sorry, there is no hat on it."]);
  });

  it("doesn't take it for done when nothing is different", async () => {
    const t = setup();
    await t.say("I ordered shoes", ["Ticked it off.", use({ change: ["@Set($items, $items)"] })], "Shoes were ticked already.");
    expect(t.heard()).toMatch(/^Not done.*changes nothing/);
    expect(t.spoken()).toEqual(["Shoes were ticked already."]);
  });

  it("doesn't take a switch for used that is set to what it is", async () => {
    const t = setup();
    await t.say("Shoes are off the list", [use({ steps: [{ fill: [{ control: "Shoes", value: true }] }] })], "Shoes were ticked already.");
    expect(t.heard()).toMatch(/^Not done.*changes nothing/);
  });

  it("may answer that all is as it said", async () => {
    const t = setup();
    await t.say("What's left?", "Shoes are ticked, sunglasses are left.", "YES", "OK");
    expect(JSON.stringify(t.calls[2]!.messages.at(-1))).toContain("already");
    expect(t.spoken()).toEqual(["Shoes are ticked, sunglasses are left."]);
    expect(t.items()).toEqual([SHOES, SUNGLASSES]);
  });

  it.each([
    ["untick what is ticked", press("Shoes")],
    ["untick it by its value", { change: ['@Set($items, @Each($items, "x", x.id == 1 ? @Merge(x, {done: !x.done}) : x))'] }],
    ["take something out", { change: ['@Set($items, @Filter($items, "id", "!=", 1))'] }],
    ["rename something", { change: ['@Set($items, @Replace($items, 0, @Merge($items[0], {text: "Boots"})))'] }],
    ["tick one and untick another", { steps: [{ press: "Sunglasses" }, { press: "Shoes" }] }],
  ])("doesn't %s when it only makes true what it said", async (_, input) => {
    const t = setup();
    await t.say("I ordered shoes", "Ticked shoes off.", "YES", [use(input)], "OK");
    expect(t.items()).toEqual([SHOES, SUNGLASSES]);
    expect(t.heard()).toMatch(/^Not done.*undo/);
    expect(t.spoken()).toEqual(["Ticked shoes off."]); // that is true, so there is nothing to add
    expect(t.calls).toHaveLength(4);
  });

  it("says so when it would have to undo something for that", async () => {
    const t = setup();
    await t.say("Untick the shoes", "Unticked them.", "YES", [use(press("Shoes"))], "Sorry, the shoes are still ticked.");
    expect(t.items()).toEqual([SHOES, SUNGLASSES]);
    expect(t.spoken()).toEqual(["Unticked them.", "Sorry, the shoes are still ticked."]);
  });

  it("doesn't untick a switch that is no list either", async () => {
    const program = 'root = Card("Today", [Toggle("ran", "Went running", $ran)])\n$ran = true';
    const t = setup({ program, state: {} });
    await t.say("I went running", "Ticked it off.", "YES", [use(press("Went running"))], "OK");
    expect(t.store().get(t.id)!.state).toEqual({});
    expect(t.heard()).toMatch(/^Not done.*undo/);
  });

  it("still unticks when it is asked and does it at once", async () => {
    const t = setup();
    await t.say("Untick the shoes", [use(press("Shoes"))], "They're open again.");
    expect(t.items()[0]!.done).toBe(false);
  });

  describe("when it only brought the widget up and said that it changed it", () => {
    const MILK = use({ steps: [{ fill: [{ control: "New task", value: "Milk" }], press: "Add" }] });
    const texts = (t: ReturnType<typeof setup>) => t.items().map(({ text }) => text);

    it.each([
      ["a show block", block("show", "")],
      ["a show block with the new list in it", block("show", LIST.replace("}]\n", '}, {id: 3, text: "Milk", done: false}]\n'))],
      ["a hide block", block("hide", "")],
    ])("does it after %s", async (_, written) => {
      const t = setup();
      await t.say("Add milk", `Added milk.\n${written}`, "YES", [MILK]);
      expect(texts(t)).toEqual(["Shoes", "Sunglasses", "Milk"]);
      expect(t.spoken()).toEqual(["Added milk."]);
    });

    it("does it also in one that was put away, and that it knew only by name", async () => {
      const t = setup();
      t.keeper.closed(`kept:${t.id}`);
      const { messages } = await t.say("Put milk on my list and show it", `Added milk.\n${block("show", "")}`, "YES", [MILK]);
      expect(JSON.stringify(messages)).toContain("Sunglasses"); // now it has seen what is in it
      expect(JSON.stringify(messages)).toContain('"use_widget"');
      expect(texts(t)).toEqual(["Shoes", "Sunglasses", "Milk"]);
      expect(t.spoken()).toEqual(["Added milk."]);
    });

    it("leaves it alone when it only said that here it is", async () => {
      const t = setup();
      t.keeper.closed(`kept:${t.id}`);
      await t.say("Show me my list", `Here it is.\n${block("show", "")}`, "NO");
      expect(t.calls).toHaveLength(2);
      expect(t.items()).toEqual([SHOES, SUNGLASSES]);
    });

    it("isn't asked about a widget that it really wrote or deleted", async () => {
      for (const written of [block("widget", 'root = Card("Jobs", [rows, form])'), block("delete", "")]) {
        const t = setup();
        await t.say("Do it", `Done with that.\n${written}`);
        expect(t.calls).toHaveLength(1);
      }
    });
  });

  it("leaves a plain question alone", async () => {
    const t = setup();
    await t.say("What's left?", "Only the sunglasses.", "NO");
    expect(t.calls).toHaveLength(2); // whether these words say that something was changed
    expect(t.calls[1]!.effort).toBe("low");
    expect(JSON.stringify(t.calls[1]!.messages)).toContain("Only the sunglasses.");
    expect(JSON.stringify(t.calls[1]!.messages)).not.toContain("What's left?"); // or it would do what was asked
    expect(t.spoken()).toEqual(["Only the sunglasses."]);
    expect(t.items()).toEqual([SHOES, SUNGLASSES]);
  });

  it("doesn't wait with its words for a whole drawing", async () => {
    const t = setup();
    let heardBefore: unknown[] = [];
    await t.say("Why is the sky blue?", (async function* () {
      yield "Air scatters blue light.\nroot = Stack([fig])\n";
      await new Promise((done) => setTimeout(done, 20));
      heardBefore = t.spoken();
      yield 'fig = Figure("Sky", [sun])\nsun = Sphere(1)\n';
    })());
    expect(heardBefore).toEqual(["Air scatters blue light."]);
  });

  it("has the tool only when it knows what is in a widget", async () => {
    const t = setup();
    const offers = () => JSON.stringify(t.calls[0]!.messages).includes('"use_widget"');
    await t.say("What's left?", "Sunglasses.");
    expect(offers()).toBe(true);
    t.calls.length = 0;
    t.keeper.closed(`kept:${t.id}`);
    await t.say("Why is the sky blue?", "Because.");
    expect(offers()).toBe(false);
  });

  it("can also act after a tap on something it drew, with no other tool", async () => {
    const t = setup();
    await t.tap('pressed "Add to my list"', [use(press("Sunglasses"))], "Ticked.");
    expect(t.items()[1]!.done).toBe(true);
    expect(t.calls[0]!.tools).toEqual(["use_widget"]);
  });
});

describe("a list that has things in it", () => {
  const NEW_ITEMS = LIST.replace(/\$items = .*/, '$items = [{id: 1, text: "Milk", done: false}, {id: 2, text: "Eggs", done: false}]');

  it("tells the AI when new starting items would never show, and it adds them", async () => {
    const t = setup();
    const { messages } = await t.say("Update my to-do list with milk", `Your list has milk.\n${block("widget", NEW_ITEMS)}`, [use({ change: ['@Set($items, @Concat($items, {id: 3, text: "Milk", done: false}))'] })], "Milk is on it.");
    const told = JSON.stringify(messages);
    expect(told).toContain("$items");
    expect(told).toMatch(/already has/);
    expect(told).toContain("Milk");
    expect(t.items().map(({ text }) => text)).toEqual(["Shoes", "Sunglasses", "Milk"]);
    expect(t.store().list()).toHaveLength(1);
  });

  it("makes a separate one under another name, and leaves the old one as it was", async () => {
    const t = setup();
    await t.say("Make a new to-do list with milk and eggs", `Here it is.\n${block("widget", NEW_ITEMS)}`, block("widget", NEW_ITEMS, "Groceries"));
    expect(t.store().list().map(({ name }) => name).sort()).toEqual(["Groceries", "To-Do List"]);
    expect(t.store().get(t.id)).toMatchObject({ program: LIST, state: { $items: [SHOES, SUNGLASSES] } });
  });

  it("isn't written over with other things under the same ids", async () => {
    const t = setup();
    const other = '@Set($items, [{id: 1, text: "Milk", done: false}, {id: 2, text: "Eggs", done: false}])';
    await t.say("Make me a to-do list with milk and eggs", [use({ change: [other] })], "That didn't work.");
    expect(t.items()).toEqual([SHOES, SUNGLASSES]);
    expect(t.heard()).toContain('$items would lose {"id":1,"text":"Shoes","done":true}.');
  });

  it("isn't written over with other plain texts", async () => {
    const program = `root = Card("To-do", [rows])\n$items = []\nrows = Stack(@Each($items, "t", Text(t)))`;
    const t = setup({ program, state: { $items: ["Shoes", "Sunglasses"] } });
    const add = use({ change: ['@Set($items, @Concat($items, ["Milk", "Eggs"]))'] });
    await t.say("Make me a to-do list with milk and eggs", [use({ change: ['@Set($items, ["Milk", "Eggs"])'] })], [add], "They're on it.");
    expect(t.items()).toEqual(["Shoes", "Sunglasses", "Milk", "Eggs"]);
    await t.say("Call the shoes boots", [use({ change: ['@Set($items, @Replace($items, 0, "Boots"))'] })], "Done.");
    expect(t.items()).toEqual(["Boots", "Sunglasses", "Milk", "Eggs"]);
  });

  it("isn't written over with other things when they have no ids", async () => {
    const t = setup({ state: { $items: [{ text: "Shoes", done: false }, { text: "Sunglasses", done: false }] } });
    const add = use({ change: ['@Set($items, @Concat($items, [{text: "Milk", done: false}, {text: "Eggs", done: false}]))'] });
    await t.say("Make me a to-do list with milk and eggs", [use({ change: ['@Set($items, [{text: "Milk", done: false}, {text: "Eggs", done: false}])'] })], [add], "They're on it.");
    expect(t.items().map(({ text }) => text)).toEqual(["Shoes", "Sunglasses", "Milk", "Eggs"]);
  });

  it.each([
    ["renamed all at once", '@Set($items, @Each($items, "x", @Merge(x, {text: "Milk"})))'],
    ["replaced by others that are made from a list", '@Set($items, @Each(["Milk", "Eggs"], "x", {id: 1, text: x, done: false}))'],
  ])("isn't %s", async (_, action) => {
    const t = setup();
    await t.say("Make me a to-do list with milk and eggs", [use({ change: [action] })], "That didn't work.");
    expect(t.heard()).toContain('$items would lose {"id":1,"text":"Shoes","done":true}.');
    expect(t.items()).toEqual([SHOES, SUNGLASSES]);
  });

  it("still lets one be renamed, and all of them be ticked in a list that is written out", async () => {
    const t = setup();
    await t.say("Call the shoes boots", [use({ change: ['@Set($items, @Each($items, "x", x.id == 1 ? @Merge(x, {text: "Boots"}) : x))'] })], "Done.");
    await t.say("Tick all", [use({ change: ['@Set($items, [{id: 1, text: "Boots", done: true}, {id: 2, text: "Sunglasses", done: true}])'] })], "Done.");
    expect(t.items()).toEqual([{ ...SHOES, text: "Boots" }, { ...SUNGLASSES, done: true }]);
  });

  it("makes a separate one at once when its name is only close to the old one", async () => {
    const t = setup();
    await t.say("Make a new to-do list with milk and eggs", `Here it is.\n${block("widget", NEW_ITEMS, "To-Do")}`);
    expect(t.calls).toHaveLength(1);
    expect(t.store().list().map(({ name }) => name).sort()).toEqual(["To-Do", "To-Do List"]);
    expect(t.store().find("To-Do")!.program).toContain("Milk");
    expect(t.store().get(t.id)).toMatchObject({ program: LIST, state: { $items: [SHOES, SUNGLASSES] } });
  });

  it("still changes how it looks, also when the starting items are written again", async () => {
    const t = setup();
    await t.say("Call it Jobs", `Done.\n${block("widget", LIST.replace('"To-do"', '"Jobs"'))}`);
    expect(t.calls).toHaveLength(1);
    expect(t.store().get(t.id)!.program).toContain('"Jobs"');
    expect(t.items()).toEqual([SHOES, SUNGLASSES]);
  });
});

describe("a list that nobody has touched since it was written", () => {
  const NEW_ITEMS = LIST.replace(/\$items = .*/, '$items = [{id: 1, text: "Milk", done: false}, {id: 2, text: "Eggs", done: false}]');
  const add = use({ change: ['@Set($items, @Concat($items, {id: 3, text: "Milk", done: false}))'] });
  const texts = (t: ReturnType<typeof setup>) => t.items().map(({ text }) => text);

  it("isn't replaced by a new one of the same name, and the new things are added", async () => {
    const t = setup({ state: {} });
    const { messages } = await t.say("Make a to-do list with milk", `Here it is.\n${block("widget", NEW_ITEMS)}`, [add], "Milk is on it.");
    expect(JSON.stringify(messages)).toContain("Sunglasses");
    expect(t.store().get(t.id)!.program).toBe(LIST);
    expect(texts(t)).toEqual(["Shoes", "Sunglasses", "Milk"]);
  });

  const OTHERS = {
    "an empty one": LIST.replace(/\$items = .*/, "$items = []"),
    "one that keeps its things under another name": NEW_ITEMS.replaceAll("$items", "$todos"),
    "one whose list was taken out": `${NEW_ITEMS.replaceAll("$items", "$todos")}\n$items = null`,
  };
  it.each(Object.entries(OTHERS).flatMap(([what, program]) => [{ what, program, state: {} }, { what: `${what}, also when it was touched`, program, state: { $items: [SHOES, SUNGLASSES] } }]))("isn't replaced by $what", async ({ program, state }) => {
    const t = setup({ state });
    await t.say("Make a to-do list", `Here it is.\n${block("widget", program)}`, "OK");
    const now = t.store().get(t.id)!;
    expect({ ...(await startOf(now.program)), ...now.state }.$items).toMatchObject([{ text: "Shoes" }, { text: "Sunglasses" }]);
    expect(now.program).toContain("@Each($items"); // and it still shows them
  });

  it("isn't replaced either when the user interrupts right behind the block", async () => {
    const t = setup({ state: {} });
    await t.say("Make a to-do list with milk", (async function* () {
      yield `Here it is.\n${block("widget", NEW_ITEMS)}`;
      await new Promise((done) => setTimeout(done, 50));
      t.runner.cancel("turn-1", 0);
    })());
    expect(t.store().get(t.id)!.program).toBe(LIST);
  });

  it("may get more things and another look in a block, because nothing is lost then", async () => {
    const t = setup({ state: {} });
    const more = LIST.replace('"To-do"', '"Jobs"').replace('done: false}]', 'done: false}, {id: 3, text: "Milk", done: false}]');
    await t.say("Call it Jobs and add milk", `Done.\n${block("widget", more)}`);
    expect(t.calls).toHaveLength(1);
    expect(t.store().get(t.id)!.program).toContain("Milk");
  });

  it.each([[3, 4], [4, 3]])("may become another board, from %i squares to %i, because empty ones are nothing to lose", async (from, to) => {
    const board = (size: number) => `root = Card("Board", [row])\n$cells = [${Array(size).fill('""').join(", ")}]\nrow = Stack(@Each(@Range(${size}), "i", Button("Square " + i, @Set($cells, @Replace($cells, i, "X")))), "row")`;
    const t = setup({ program: board(from), state: {} });
    await t.say("Another size", `Done.\n${block("widget", board(to))}`);
    expect(t.calls).toHaveLength(1);
    expect(t.store().get(t.id)!.program).toContain(`@Range(${to})`);
  });
});
