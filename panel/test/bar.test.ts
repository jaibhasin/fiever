// @vitest-environment jsdom
// bar.test.ts: the strip under a game, the "Ask about" button and the squares for VoiceOver (src/play/bar.ts).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Bar } from "../src/play/bar.ts";

let stage: HTMLElement;
let bar: Bar;
const actions = { undo: vi.fn(), again: vi.fn(), ask: vi.fn(), square: vi.fn() };
const strip = () => stage.querySelector<HTMLElement>(".fv-turn");

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = '<div id="stage"><figure class="oui3-figure"></figure></div>';
  stage = document.querySelector("#stage")!;
  bar = new Bar(stage, actions);
});

describe("the strip under a game", () => {
  it("says whose turn it is, and offers only what makes sense now", () => {
    bar.show({ text: "Your turn", dot: "#E8553D" });
    expect(strip()!.textContent).toContain("Your turn");
    const [undo, again] = strip()!.querySelectorAll("button");
    expect([undo!.hidden, again!.hidden]).toEqual([true, true]);
    bar.show({ text: "You win", again: true, tone: "good" });
    expect([undo!.hidden, again!.hidden]).toEqual([true, false]);
    again!.click();
    expect(actions.again).toHaveBeenCalledOnce();
    bar.show(null);
    expect(strip()).toBeNull();
  });

  it("moves over to the next figure", () => {
    bar.show({ text: "Your turn" });
    stage.innerHTML = '<figure class="oui3-figure" id="next"></figure>';
    bar.show({ text: "Your turn" });
    expect(strip()!.parentElement!.id).toBe("next");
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

describe("the squares for VoiceOver", () => {
  it("has a named button for every free square, and none when it isn't your turn", () => {
    bar.list([{ id: "board_c0", words: "Square A1" }, { id: "board_c1", words: "Square B1" }]);
    const buttons = [...stage.querySelectorAll<HTMLButtonElement>(".fv-squares button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Square A1", "Square B1"]);
    buttons[1]!.click();
    expect(actions.square).toHaveBeenCalledWith("board_c1");
    bar.list([]);
    expect(stage.querySelector(".fv-squares")).toBeNull();
  });
});
