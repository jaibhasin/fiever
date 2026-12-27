/** Tests for acting in a widget by voice: Fiever does it first, and only then says that it is done (widgets/keeper.ts, turn.ts). */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ToolCalls } from "../src/models/types.ts";
import { WidgetKeeper } from "../src/widgets/keeper.ts";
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

/** A list that the user has used, so it has things saved in it. */
function setup() {
  const store = () => new WidgetStore(folder);
  const id = store().newId();
  store().save({ id, name: "To-Do List", program: LIST, checks: [], state: { $items: [SHOES, SUNGLASSES] } });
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

  it("leaves a plain question alone", async () => {
    const t = setup();
    await t.say("What's left?", "Only the sunglasses.");
    expect(t.calls).toHaveLength(1);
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
    const offers = () => JSON.stringify(t.calls.at(-1)!.messages).includes('"use_widget"');
    await t.say("What's left?", "Sunglasses.");
    expect(offers()).toBe(true);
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
