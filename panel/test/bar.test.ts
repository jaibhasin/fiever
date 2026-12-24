// @vitest-environment jsdom
// bar.test.ts: the strip under a drawing, the "Ask about" button and the buttons for VoiceOver (src/play/bar.ts).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Bar } from "../src/play/bar.ts";

let stage: HTMLElement;
let bar: Bar;
const actions = { press: vi.fn(), ask: vi.fn(), target: vi.fn() };
const strip = () => stage.querySelector<HTMLElement>(".fv-turn");
const buttons = () => [...strip()!.querySelectorAll("button")].filter((b) => !b.hidden).map((b) => b.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = '<div id="stage"><figure class="oui3-figure"></figure></div>';
  stage = document.querySelector("#stage")!;
  bar = new Bar(stage, actions);
});

describe("the strip", () => {
  it("says whose turn it is, and offers only what makes sense now", () => {
    bar.show({ text: "Your turn", dot: "#E8553D", aloud: "Fiever played A1." });
    expect(strip()!.querySelector('[role="status"]')!.textContent).toBe("Fiever played A1.Your turn");
    expect(buttons()).toEqual([]);
    bar.show({ text: "You win", good: true, buttons: ["undo", "again"] });
    expect(buttons()).toEqual(["Undo", "Play again"]);
    [...strip()!.querySelectorAll("button")].find((b) => b.textContent === "Play again")!.click();
    expect(actions.press).toHaveBeenCalledWith("again");
    bar.show(null);
    expect(strip()).toBeNull();
  });

  it("moves over to the next figure, and is on no page without one", () => {
    bar.show({ text: "Your turn" });
    stage.innerHTML = '<figure class="oui3-figure" id="next"></figure>';
    bar.show({ text: "Your turn" });
    expect(strip()!.parentElement!.id).toBe("next");
    stage.innerHTML = "";
    bar.show({ text: "Your turn" });
    expect(strip()).toBeNull();
  });

  it("shares no class with the play button of a video card, which would restyle it", () => {
    bar.show({ text: "Your turn" });
    expect(strip()!.classList.contains("fv-play")).toBe(false);
  });
});

describe("asking about a part", () => {
  it("writes the AI's words as text, never as HTML", () => {
    bar.offer("<img src=x onerror=alert(1)>", { x: 10, y: 10 });
    const chip = stage.querySelector<HTMLButtonElement>(".fv-ask")!;
    expect(chip.children).toHaveLength(0);
    expect(chip.textContent).toBe("Ask about the <img src=x onerror=alert(1)>");
    chip.click();
    expect(actions.ask).toHaveBeenCalledOnce();
    bar.offer(null);
    expect(stage.querySelector(".fv-ask")).toBeNull();
  });
});

describe("the buttons for VoiceOver", () => {
  const list = () => [...stage.querySelectorAll<HTMLButtonElement>(".fv-targets button")];

  it("stand for everything that can be tapped", () => {
    bar.list([{ id: "board_c0", words: "Square A1" }, { id: "board_c1", words: "Square B1" }]);
    expect(list().map((b) => b.textContent)).toEqual(["Square A1", "Square B1"]);
    list()[1]!.click();
    expect(actions.target).toHaveBeenCalledWith("board_c1");
    bar.list([]);
    expect(list()).toEqual([]);
  });

  it("stay the same buttons when one goes, so VoiceOver keeps its place", () => {
    bar.list([{ id: "a", words: "A" }, { id: "b", words: "B" }]);
    const kept = list()[1];
    bar.list([{ id: "b", words: "B" }]);
    expect(list()).toEqual([kept]);
  });
});
