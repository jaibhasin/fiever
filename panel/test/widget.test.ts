// @vitest-environment jsdom
// widget.test.ts: runs the page of a kept widget (src/widget/page.ts) in a fake browser page, the way the Mac app
// does. The programs are written for these tests: the page has no widget of its own.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { WidgetApi } from "../src/widget/page.ts";

const posted: unknown[] = [];
let api: WidgetApi;
const LIST = `root = Card("Shopping", [items, Input("draft", "Add something", $draft), add])
$items = []
$draft = ""
items = Stack(@Each($items, "t", Text(t.text)))
add = Button("Add", $draft == "" ? Action([]) : Action([@Set($items, @Concat($items, {text: $draft})), @Reset($draft)]))
help = Button("What goes well with this?", @ToAssistant("What goes well with these?"))`;

const text = () => document.getElementById("stage")!.textContent;
const click = (words: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === words)!.click();
/** The page draws a change right after the code that made it. */
const drawn = () => vi.advanceTimersByTimeAsync(0);
const states = () => posted.flatMap((m) => (typeof m === "object" && m && "state" in m ? [JSON.parse((m as { state: string }).state)] : []));

beforeAll(async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  document.body.innerHTML = '<div id="stage"></div>';
  (window as unknown as { webkit: unknown }).webkit = { messageHandlers: { fiever: { postMessage: (m: unknown) => posted.push(m) } } };
  await import("../src/widget/page.ts");
  api = (window as unknown as { fiever: WidgetApi }).fiever;
  expect(posted).toEqual(["ready"]);
});
beforeEach(() => {
  vi.useFakeTimers();
  posted.length = 0;
});

describe("the page of a widget", () => {
  it("shows what was in it, and tells the app what changes", async () => {
    api.show(LIST, '{"$items": [{"text": "Milk"}]}', false);
    await drawn();
    expect(text()).toContain("Milk");
    vi.advanceTimersByTime(500);
    const field = document.querySelector("input")!;
    field.value = "Eggs";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await drawn();
    click("Add");
    await drawn();
    expect(text()).toContain("Eggs");
    vi.advanceTimersByTime(500);
    expect(states().at(-1)).toMatchObject({ $items: [{ text: "Milk" }, { text: "Eggs" }], $draft: "" });
  });

  it("never tells the app what the app has just told it, so opening a widget can't empty it", async () => {
    api.show(LIST, '{"$items": [{"text": "Milk"}], "$draft": ""}', false);
    vi.advanceTimersByTime(1000);
    api.show(LIST, '{"$items": [{"text": "Tea"}]}', false); // said aloud
    await drawn();
    vi.advanceTimersByTime(1000);
    expect(text()).toContain("Tea");
    expect(states()).toEqual([]);
  });

  it("tells it once for many changes, as in a game that runs", async () => {
    const running = 'root = Card("x", [Text($n), tick])\n$n = 0\ntick = Timer(0.05, @Set($n, $n + 1), $n < 20)';
    api.show(running, "{}", false);
    await vi.advanceTimersByTimeAsync(3000);
    expect(states().length).toBeLessThan(6);
    expect(states().at(-1)).toMatchObject({ $n: 20 });
  });

  it("doesn't lose the last thing when the window closes right after it", async () => {
    api.show(LIST, '{"$items": [], "$draft": "Rice"}', false);
    await drawn();
    click("Add");
    expect(states()).toEqual([]);
    api.leave();
    expect(states()).toMatchObject([{ $items: [{ text: "Rice" }], $draft: "" }]);
  });

  it("changes how it looks and keeps what is in it", () => {
    api.show(LIST, '{"$items": [{"text": "Milk"}], "$draft": ""}', false);
    api.show(LIST.replace("Text(t.text)", 'Text("• " + t.text)'), null, false);
    expect(text()).toContain("• Milk");
  });

  it("draws while the AI is still writing, but keeps nothing of it yet", () => {
    api.show(LIST.slice(0, LIST.indexOf("add =") + 8), null, true);
    vi.advanceTimersByTime(1000);
    expect(states()).toEqual([]);
  });

  it("asks Fiever only when a button says so, after telling it how things stand", async () => {
    api.show(LIST.replace("add]", "add, help]"), '{"$items": []}', false);
    const field = document.querySelector("input")!;
    field.value = "Bread";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await drawn();
    click("What goes well with this?");
    expect(posted.slice(-2)).toEqual([{ state: expect.stringContaining("Bread") }, { asked: "What goes well with these?" }]);
  });

  it("wants the keyboard for a text field only, and gives it back", () => {
    api.show(LIST, null, false);
    const press = (node: Element) => node.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    press(document.querySelector("button")!);
    expect(posted).toEqual([]);
    const field = document.querySelector("input")!;
    press(field);
    field.focus();
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(posted.filter((m) => typeof m === "object" && m && "typing" in m)).toEqual([{ typing: true }, { typing: false }]);
  });

  it("survives a program that makes no sense", () => {
    expect(() => api.show("nonsense (((", null, false)).not.toThrow();
    api.show(LIST, '{"$items": [{"text": "Still here"}]}', false);
    expect(text()).toContain("Still here");
  });
});
