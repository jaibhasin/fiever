// @vitest-environment jsdom
// widget.test.ts: runs the page of a kept widget (src/widget/page.ts) in a fake browser page, the way the Mac app
// does. The programs are written for these tests: the page has no widget of its own.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { WidgetApi } from "../src/widget/page.ts";

// There is no graphics card in a test, so three gets a renderer that draws nothing. Everything else of it is real.
vi.mock("three", async (importOriginal) => {
  const real = await importOriginal<typeof import("three")>();
  // Whatever is asked of it, it gives something that can be called and asked again.
  const anything: object = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : anything), apply: () => anything });
  class FakeWebGLRenderer {
    domElement = document.createElement("canvas");
    constructor() {
      return new Proxy(this, { get: (target, key) => (key in target ? Reflect.get(target, key) : anything), set: (target, key, value) => Reflect.set(target, key, value) });
    }
  }
  return { ...real, WebGLRenderer: FakeWebGLRenderer };
});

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
  vi.useFakeTimers(); // once: the page goes on between the tests, and must not lose a frame it waits for
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  document.body.innerHTML = '<div id="stage"></div>';
  (window as unknown as { webkit: unknown }).webkit = { messageHandlers: { fiever: { postMessage: (m: unknown) => posted.push(m) } } };
  await import("../src/widget/page.ts");
  api = (window as unknown as { fiever: WidgetApi }).fiever;
  expect(posted).toEqual(["ready"]);
});
beforeEach(async () => {
  await vi.advanceTimersByTimeAsync(1000); // what the test before told the app is no news any more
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

  it("lights up what Fiever changed, and nothing when it is opened or written", async () => {
    const lit: string[] = [];
    Element.prototype.animate = function (this: Element) { lit.push(this.textContent!); return {} as Animation; } as typeof Element.prototype.animate;
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    api.show(LIST, '{"$items": [{"text": "Milk"}]}', true);
    api.show(LIST, '{"$items": [{"text": "Milk"}]}', false);
    await drawn();
    expect(lit).toEqual([]);
    api.show(LIST, '{"$items": [{"text": "Milk"}, {"text": "Oats"}]}', false);
    await drawn();
    expect(lit).toEqual(["Oats"]);
    api.show(LIST, null, false); // it only waits, or not any more
    await drawn();
    expect(lit).toEqual(["Oats"]);
  });

  it("lights up what is new when Fiever wrote the widget anew", async () => {
    const lit: string[] = [];
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const two = 'root = Card("Trip", [a, b])\na = Text("Tent")\nb = Text("Rope")';
    const three = `${two.replace("[a, b]", "[a, b, c]")}\nc = Text("Lamp")`;
    api.show(two, null, false);
    await drawn();
    Element.prototype.animate = function (this: Element) { lit.push(this.textContent!); return {} as Animation; } as typeof Element.prototype.animate;
    api.show(three.slice(0, -3), "{}", true); // still arriving
    api.show(three, "{}", true);
    expect(lit).toEqual([]);
    api.show(three, null, false);
    await drawn();
    expect(lit).toEqual(["Lamp"]);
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

  it("resets an open widget to program defaults and discards its pending report", async () => {
    const list = LIST.replace("$items = []", '$items = [{text: "Apples"}]');
    api.show(list, '{"$items": [{"text": "Milk"}], "$draft": ""}', false);
    await drawn();
    const field = document.querySelector("input")!;
    field.value = "Eggs";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    const animate = vi.fn(() => ({} as Animation));
    const originalAnimate = Element.prototype.animate;
    Element.prototype.animate = animate;
    try {
      api.show(list, null, false, null, true);
      await vi.advanceTimersByTimeAsync(1000);
      expect(animate).not.toHaveBeenCalled();
    } finally {
      Element.prototype.animate = originalAnimate;
    }
    expect(text()).toContain("Apples");
    expect(text()).not.toContain("Milk");
    expect(document.querySelector("input")?.value).toBe("");
    expect(JSON.stringify(states())).not.toMatch(/Milk|Eggs/);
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

  it("plays a 3D part that a list made, when it is tapped", async () => {
    const board = `root = Stack([fig])
$cells = ["", "", ""]
fig = Figure("", [squares], {tilt: 60})
squares = Group(@Each(@Range(3), "i", Box([1, 0.1, 1], [(i - 1) * 1.1, 0, 0], "steel", {name: "square " + (i + 1)}, $cells[i] != "" ? Action([]) : @Set($cells, @Replace($cells, i, "X")))))`;
    const box = { left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0 };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(box as DOMRect);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
    Element.prototype.setPointerCapture = Element.prototype.releasePointerCapture = () => {};
    api.show(board, '{"$cells": ["", "", ""]}', false);
    await vi.advanceTimersByTimeAsync(1500);
    const figure = document.querySelector<HTMLElement>(".oui3-figure-viewport")!;
    const tap = (x: number, y: number) => {
      for (const type of ["pointerdown", "pointerup"]) figure.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }));
    };
    tap(200, 150);
    await vi.advanceTimersByTimeAsync(500);
    expect(states().at(-1)).toMatchObject({ $cells: ["", "X", ""] });
    tap(200, 150); // it is taken now
    tap(2, 2); // beside the board
    await vi.advanceTimersByTimeAsync(500);
    expect(states()).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it("tells the app about a press at once, so Fiever never acts on how it was before", async () => {
    api.show(LIST, '{"$items": [], "$draft": "Tea"}', false);
    await vi.advanceTimersByTimeAsync(1000);
    posted.length = 0;
    click("Add");
    await vi.advanceTimersByTimeAsync(20);
    expect(states()).toEqual([expect.objectContaining({ $items: [{ text: "Tea" }] })]);
  });

  it("opens one that was saved with a $name nothing sets, and it goes on working", async () => {
    // The renderer warns about these since 0.3.0. Widgets from before can have them.
    api.show(`root = Card("Old", [Text($over ? "Over" : "On"), Button("More", @Set($n, $n + 1)), Text("Count " + $n)])\n$n = 0`, '{"$n": 4, "$over": null}', false);
    await drawn();
    expect(text()).toContain("On");
    click("More");
    await drawn();
    expect(text()).toContain("Count 5");
  });

  it("survives a program that makes no sense", () => {
    expect(() => api.show("nonsense (((", null, false)).not.toThrow();
    api.show(LIST, '{"$items": [{"text": "Still here"}]}', false);
    expect(text()).toContain("Still here");
  });
});

/** The program hands over to Fiever, and the page waits (page.ts, "waiting for Fiever"). */
describe("a widget that asks Fiever", () => {
  const TURNS = `root = Card("Turns", [more, count, help, yours])
$n = 0
more = Button("More", @Set($n, $n + 1))
count = Text("n is " + $n)
help = Button("Help", @ToAssistant("Help with this"))
yours = Timer(0, @ToAssistant("Your turn"), $n % 2 == 1)`;
  const asked = () => posted.flatMap((m) => (typeof m === "object" && m && "asked" in m ? [(m as { asked: string }).asked] : []));
  /** The renderer's own lock: it makes what it drew `inert`. */
  const isLocked = () => document.querySelector(".openui-three-root")!.hasAttribute("inert");
  const sign = () => document.getElementById("waiting")!.textContent;
  const later = () => vi.advanceTimersByTimeAsync(3000);
  beforeEach(async () => {
    api.show(TURNS, '{"$n": 0}', false, null);
    await later();
    posted.length = 0;
  });

  it("asks when it is Fiever's turn, tells how things stand first, and takes no press until it is over", async () => {
    click("More");
    await later();
    expect(posted).toEqual([{ state: expect.stringContaining('"$n":1') }, { asked: "Your turn" }]);
    expect(sign()).toBe("Fiever is thinking");
    expect(isLocked()).toBe(true);
    click("More");
    click("Help");
    await later();
    expect(text()).toContain("n is 1");
    expect(asked()).toEqual(["Your turn"]);
    api.show(TURNS, null, false, { locked: true }); // the helper has heard it
    api.show(TURNS, '{"$n": 2}', false, { locked: true }); // Fiever acts
    api.show(TURNS, null, false, null);
    await later();
    expect(text()).toContain("n is 2");
    expect(sign()).toBe("");
    expect(isLocked()).toBe(false);
    click("More");
    await later();
    expect(asked()).toEqual(["Your turn", "Your turn"]);
  });

  it("doesn't ask again when it comes back while Fiever thinks", async () => {
    api.show(TURNS, '{"$n": 3}', false, { locked: true });
    await later();
    expect(asked()).toEqual([]);
    expect(sign()).toBe("Fiever is thinking");
  });

  it("opens again when it failed, also in Fiever's own turn, and offers to try again", async () => {
    click("More");
    await later();
    expect(isLocked()).toBe(true);
    api.show(TURNS, null, false, { locked: false, failed: "That took too long." });
    await later();
    expect(sign()).toBe("That took too long.Try again");
    expect(isLocked()).toBe(false);
    expect(asked()).toEqual(["Your turn"]); // and doesn't ask again by itself
    click("Try again");
    expect(posted).toContainEqual({ retry: true });
    expect(sign()).toBe("Fiever is thinking");
    expect(isLocked()).toBe(true);
    api.show(TURNS, null, false, { locked: false, failed: "That took too long." });
    click("More"); // or the user goes on without Fiever
    await later();
    expect(text()).toContain("n is 2");
  });

  it("doesn't ask by itself when it comes back after a failure", async () => {
    api.show(`${TURNS}\nother = null`, '{"$n": 7}', false, { locked: false, failed: "That took too long." });
    await later();
    expect(asked()).toEqual([]);
    expect(isLocked()).toBe(false);
  });

  it("stays locked when the program is another one while Fiever thinks", async () => {
    api.show(TURNS, null, false, { locked: true });
    api.show(`${TURNS}\nanother = null`, null, false, { locked: true });
    await drawn();
    expect(isLocked()).toBe(true);
    api.show(`${TURNS}\nanother = null`, null, false, null);
    expect(isLocked()).toBe(false);
  });

  it("tells everything again when a change of its own crossed one of the app's", async () => {
    click("More"); // it is Fiever's turn, so the page tells the app at once
    await drawn();
    expect(states().at(-1)).toMatchObject({ $n: 1 });
    api.show(TURNS, '{"$n": 5}', false, { locked: true });
    posted.length = 0;
    await vi.advanceTimersByTimeAsync(500);
    expect(states().at(-1)).toMatchObject({ $n: 5 });
  });
});
