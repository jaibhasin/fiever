/** Tests for the line that says what Fiever does in a widget while it does it (widgets/announce.ts, turn.ts). */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ChatModel, ToolCalls } from "../src/models/types.ts";
import type { AnnounceAsk } from "../src/widgets/announce.ts";
import { writeAnnouncement } from "../src/widgets/announce.ts";
import { WidgetKeeper } from "../src/widgets/keeper.ts";
import { WidgetStore } from "../src/widgets/store.ts";
import type { Answer } from "./setupTurns.ts";
import { setupTurns } from "./setupTurns.ts";

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "fiever-announce-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const LIST = `root = Card("To-do", [rows])
$items = [{id: 1, text: "Shoes", done: false}]
rows = @Each($items, "t", Toggle(t.id + "", t.text, t.done, @Set($items, @Each($items, "x", x.id == t.id ? @Merge(x, {done: !x.done}) : x))))`;
const press = (name: string): ToolCalls => ({ calls: [{ id: "c", name: "use_widget", input: { widget: "To-do", steps: [{ press: name }] } }], replay: [] });
const soon = (ms = 20) => new Promise((done) => setTimeout(done, ms));
/** The AI takes a moment, as the real one does. */
async function* slowly(...pieces: (string | ToolCalls)[]): AsyncGenerator<string | ToolCalls> {
  await soon();
  yield* pieces;
}

function setup({ line = "Ticking off shoes." as string | undefined, takes = 0, open = true } = {}) {
  const store = () => new WidgetStore(folder);
  const id = store().newId();
  store().save({ id, name: "To-do", program: LIST, checks: [], state: { $items: [{ id: 1, text: "Shoes", done: false }] } });
  const asks: AnnounceAsk[] = [];
  const t = setupTurns((send) => new WidgetKeeper({ store: store(), send }), {
    announce: async (ask) => {
      asks.push(ask);
      if (takes) await soon(takes);
      return line;
    },
  });
  if (open) t.keeper.openById(id);
  t.sent.length = 0;
  const done = () => (store().get(id)!.state.$items as { done: boolean }[])[0]!.done;
  const say = (question: string, ...answers: Answer[]) => t.say(question, ...answers);
  return { ...t, say, asks, done };
}

describe("saying what it does, while it does it", () => {
  it("is heard before the change, and then the change speaks for itself", async () => {
    const t = setup();
    await t.say("I got the shoes", slowly("Ticked them off.", press("Shoes")), "OK");
    expect(t.spoken()).toEqual(["Ticking off shoes."]);
    expect(t.done()).toBe(true);
    const order = t.sent.map(({ type }) => type).filter((type) => type === "turn.speech" || type === "widget.show");
    expect(order[0]).toBe("turn.speech");
    expect(t.sent.at(-1)!.type).toBe("turn.done");
  });

  it("still says what can't be seen", async () => {
    const t = setup();
    await t.say("I got the shoes. How is the weather there?", slowly("Ticked.", press("Shoes")), "It is warm there.");
    expect(t.spoken()).toEqual(["Ticking off shoes.", "It is warm there."]);
    expect(JSON.stringify(t.calls[1]!.messages.at(-1))).toContain("Ticking off shoes.");
  });

  it("says that it is done when the widget isn't on the screen", async () => {
    const t = setup({ open: false });
    await t.say("I got the shoes, says my to-do", slowly("Ticked them off.", press("Shoes")), "");
    expect(t.spoken()).toEqual(["Ticking off shoes.", "Ticked them off."]);
  });

  it("always says so when it didn't work", async () => {
    const t = setup({ line: "Ticking off the hat." });
    await t.say("I got the hat", slowly("Ticked it off.", press("Hat")), "", "There is no hat on your list.");
    expect(t.spoken()).toEqual(["Ticking off the hat.", "There is no hat on your list."]);
    expect(t.done()).toBe(false);
  });

  it("isn't said any more when the change was quicker", async () => {
    const t = setup({ takes: 500 });
    await t.say("I got the shoes", ["Ticked them off.", press("Shoes")], "");
    expect(t.spoken()).toEqual(["Ticked them off."]);
  });

  it("isn't said any more when the answer has begun", async () => {
    const t = setup({ takes: 500 });
    await t.say("What's left?", "Shoes.", "NO");
    expect(t.spoken()).toEqual(["Shoes."]);
  });

  it("is a promise: what was announced has to be done", async () => {
    const t = setup();
    await t.say("I got the shoes", slowly("Great choice."), "YES", [press("Shoes")]);
    expect(t.calls[1]!.user).toContain("Ticking off shoes.");
    expect(JSON.stringify(t.calls[2]!.messages.at(-1))).toContain("Ticking off shoes.");
    expect(t.done()).toBe(true);
  });

  it("waits for the user when the answer asks them something", async () => {
    const t = setup();
    await t.say("I got them", slowly("Which ones do you mean?"), "NO");
    expect(t.calls[1]!.user).not.toContain("Ticking off shoes.");
    expect(t.done()).toBe(false);
  });

  it("knows what is in the widget, and is only asked for when there is one", async () => {
    const t = setup();
    await t.say("I got the shoes", slowly(press("Shoes")), "OK");
    expect(t.asks[0]).toMatchObject({ question: "I got the shoes" });
    expect(t.asks[0]!.widgets).toContain('"Shoes"');
    expect(t.asks[0]!.widgets).not.toContain("@Each"); // the program would only slow it down
    const none = setupTurns(undefined, { announce: async () => "Doing it now." });
    await none.say("Hello", "Hi.");
    expect(none.spoken()).toEqual(["Hi."]);
  });

  it("is remembered as something that was done", async () => {
    const t = setup();
    await t.say("I got the shoes", slowly(press("Shoes")), "OK");
    await t.say("Thanks", "You're welcome.", "NO");
    const before = JSON.stringify(t.calls[2]!.messages.slice(0, 2));
    expect(before).toContain("Ticking off shoes.");
    expect(before).toContain("use_widget");
  });
});

describe("writeAnnouncement", () => {
  const saying = (text: string): ChatModel => ({ async *stream() { yield text; } });
  const ask = { question: "I got milk", past: [], widgets: "a list" };
  const write = (text: string) => writeAnnouncement(saying(text), ask, new AbortController().signal);

  it("takes a short phrase, and nothing that isn't one", async () => {
    expect(await write("Adding milk")).toBe("Adding milk.");
    expect(await write("SKIP")).toBeUndefined();
    expect(await write("Which milk do you want?")).toBeUndefined();
    expect(await write("@Set($items, [])")).toBeUndefined();
  });
});
