// @vitest-environment jsdom
// motion.test.ts: checks which movement each change on the page gets (src/motion.ts), and when the app hears
// how tall the page is. A test page has no layout, so every part says for itself where it is: `place` below.
// How it looks is checked by dev/buildup.mjs, in a real browser.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMotion, type Motion } from "../src/motion.ts";

interface Played {
  part: string;
  from: Keyframe;
  composite?: string;
}
let played: Played[];
let sizes: [height: number, fresh: boolean][];
let stage: HTMLElement;
let motion: Motion;

/** Puts a part at `top`, this tall. */
function place(part: HTMLElement, top: number, height: number): void {
  part.getBoundingClientRect = () => ({ left: 0, top, width: 100, height }) as DOMRect;
  Object.defineProperties(part, {
    offsetTop: { value: top, configurable: true },
    offsetHeight: { value: height, configurable: true },
  });
}

function add(id: string, top: number, height: number, className = ""): HTMLElement {
  const part = Object.assign(document.createElement("div"), { id, className });
  place(part, top, height);
  stage.firstElementChild!.append(part);
  return part;
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="stage"><div class="openui-three-root"></div></div>';
  stage = document.getElementById("stage")!;
  played = [];
  sizes = [];
  Element.prototype.animate = function (this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    played.push({ part: this.id, from: frames[0]!, ...(options.composite ? { composite: options.composite } : {}) });
    return { cancel() {}, pause() {}, play() {} } as Animation;
  } as unknown as Element["animate"];
  motion = createMotion(stage, { size: (height, fresh) => sizes.push([height, fresh]), isLoneFigure: () => false });
});

afterEach(() => {
  vi.useRealTimers();
  delete (Element.prototype as Partial<Element>).animate;
});

describe("motion", () => {
  it("fades a new part in, and slides what it pushed away from where it was", () => {
    const old = add("old", 0, 50);
    motion.change(() => {
      add("new", 0, 40);
      place(old, 40, 50);
    });
    expect(played).toEqual([
      { part: "old", from: { translate: "0px -40px" }, composite: "add" },
      { part: "new", from: { opacity: 0, translate: "0 10px" } },
    ]);
  });

  it("grows a part that got taller, and leaves alone what didn't change", () => {
    const card = add("card", 0, 50);
    add("other", 200, 50);
    motion.change(() => place(card, 0, 90));
    expect(played.map(({ part, from }) => [part, from.height])).toEqual([["card", "50px"]]);
  });

  it("only fades a 3D figure, whose picture can't follow it", () => {
    motion.change(() => add("figure", 0, 300, "oui3-figure"));
    expect(played).toEqual([{ part: "figure", from: { opacity: 0 } }]);
  });

  it("asks for more room at once, before anything moves", () => {
    motion.change(() => {
      add("a", 0, 80);
      expect(sizes).toEqual([]);
    });
    expect(sizes).toEqual([[80, false]]);
  });

  it("gives room back only when everything has come to rest", () => {
    add("a", 0, 80);
    const b = add("b", 80, 20);
    motion.change(() => {});
    motion.change(() => b.remove());
    expect(sizes).toEqual([[100, false]]);
    vi.advanceTimersByTime(500);
    expect(sizes).toEqual([[100, false], [80, false]]);
  });

  it("says once that a new drawing took the old one's place", () => {
    motion.replace();
    motion.change(() => add("a", 0, 80));
    motion.change(() => add("b", 80, 20));
    expect(sizes).toEqual([[80, true], [100, false]]);
  });

  it("says nothing while there is nothing to see", () => {
    motion.change(() => add("a", 0, 0));
    expect(sizes).toEqual([]);
  });

  it("leaves a new drawing alone when a photo of the old one comes late", async () => {
    const card = add("card", 0, 50, "fv-card");
    const image = Object.assign(document.createElement("img"), { decode: () => Promise.resolve() });
    const steps: string[] = [];
    motion.change(() => {});
    motion.latePhoto(card, image, () => steps.push("load"), () => steps.push("show"));
    card.remove();
    motion.replace();
    motion.change(() => add("next", 0, 80));
    const [playedBefore, sizesBefore] = [played.length, sizes.length];
    await vi.advanceTimersByTimeAsync(500);
    expect(steps).toEqual(["load", "show"]);
    expect(played.slice(playedBefore).filter((p) => p.part === "card" || p.part === "next")).toEqual([]);
    expect(sizes.length).toBe(sizesBefore);
  });
});
