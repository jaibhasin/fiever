// @vitest-environment jsdom
// changes.test.ts: what lights up in a widget after Fiever changed something in it (src/widget/changes.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { look, showChanges } from "../src/widget/changes.ts";

const lit: { words: string; kind: string; delay: number }[] = [];
let calm = false;
beforeEach(() => {
  lit.length = 0;
  calm = false;
  vi.stubGlobal("matchMedia", () => ({ matches: calm }));
  Element.prototype.animate = function (this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const kind = frames.some((frame) => "transform" in frame) ? "slide" : "glow";
    lit.push({ words: this.textContent || (this.querySelector("input")?.value ?? ""), kind, delay: Number(options.delay) });
    return {} as Animation;
  } as typeof Element.prototype.animate;
});
afterEach(() => vi.unstubAllGlobals());

const page = (html: string) => {
  document.body.innerHTML = `<div id="stage">${html}</div>`;
  return document.getElementById("stage")!;
};
const row = (words: string, on = false) =>
  `<div class="oui3-stack oui3-stack--row"><label class="oui3-field oui3-toggle"><input type="checkbox" class="oui3-toggle-input"${on ? " checked" : ""}><span class="oui3-field-label">${words}</span></label><button class="oui3-button">✕</button></div>`;
const add = (stage: Element, html: string) => stage.insertAdjacentHTML("beforeend", html);
const kinds = (kind: string) => lit.filter((one) => one.kind === kind).map(({ words }) => words);

describe("what Fiever changed lights up", () => {
  it("only the one that was ticked", () => {
    const stage = page(row("Shoes") + row("Sunglasses"));
    const before = look(stage);
    stage.querySelectorAll("input")[1]!.checked = true;
    showChanges(stage, before);
    expect(kinds("glow")).toEqual(["Sunglasses"]);
  });

  it("a new one comes in as a whole, once, and then glows", () => {
    const stage = page(row("Shoes"));
    const before = look(stage);
    add(stage, row("Milk"));
    showChanges(stage, before);
    expect(kinds("slide")).toEqual(["Milk✕"]);
    expect(kinds("glow")).toEqual(["Milk✕"]);
  });

  it("a field of a board, also when the same sign is somewhere else", () => {
    const stage = page('<button class="oui3-button">O</button><button class="oui3-button"></button><button class="oui3-button"></button>');
    const before = look(stage);
    stage.querySelectorAll("button")[2]!.textContent = "O";
    showChanges(stage, before);
    expect(lit).toHaveLength(1);
  });

  it("a sum that comes out differently, and a value", () => {
    const stage = page('<div class="oui3-text">2 left</div><div class="oui3-field"><input class="oui3-input" value="a"></div>');
    const before = look(stage);
    stage.querySelector("div")!.textContent = "1 left";
    stage.querySelector("input")!.value = "b";
    showChanges(stage, before);
    expect(kinds("glow")).toEqual(["1 left", "b"]);
  });

  it("nothing that only moved up when another was taken away", () => {
    const stage = page(row("Shoes") + row("Milk") + row("Eggs"));
    const before = look(stage);
    // The renderer keeps the first rows and takes away the last one.
    stage.querySelectorAll(".oui3-field-label")[0]!.textContent = "Milk";
    stage.querySelectorAll(".oui3-field-label")[1]!.textContent = "Eggs";
    stage.lastElementChild!.remove();
    showChanges(stage, before);
    expect(lit).toEqual([]);
  });

  it("one after the other, and never the whole widget", () => {
    const stage = page(Array.from({ length: 20 }, (_, i) => row(`Thing ${i}`)).join(""));
    const before = look(stage);
    [...stage.querySelectorAll("input")].slice(0, 3).forEach((input) => void (input.checked = true));
    showChanges(stage, before);
    expect(lit.map(({ delay }) => delay)).toEqual([...lit.map(({ delay }) => delay)].sort((a, b) => a - b));
    expect(new Set(lit.map(({ delay }) => delay)).size).toBe(3);
    lit.length = 0;
    const again = look(stage);
    stage.querySelectorAll("input").forEach((input) => void (input.checked = !input.checked));
    showChanges(stage, again);
    expect(lit).toEqual([]);
  });

  it("doesn't move for somebody who wants less motion, but still glows", () => {
    calm = true;
    const stage = page(row("Shoes"));
    const before = look(stage);
    add(stage, row("Milk"));
    showChanges(stage, before);
    expect(lit.map(({ kind }) => kind)).toEqual(["glow"]);
  });
});
