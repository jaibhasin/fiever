// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Control } from "../src/remote.ts";

type Inst = { root: HTMLButtonElement; words: HTMLElement; action: string | null };
const html = (Control as unknown as { component: { create(): Inst; update(i: Inst, p: object): void } }).component;

describe("Control", () => {
  it("draws its icon and the AI's words, and tells the app what was pressed", () => {
    const posted: unknown[] = [];
    (window as unknown as { webkit: unknown }).webkit = { messageHandlers: { fiever: { postMessage: (m: unknown) => posted.push(m) } } };
    const inst = html.create();
    html.update(inst, { action: "pause", label: "hold on" });
    expect(inst.root.querySelector("svg")).not.toBeNull();
    expect(inst.words.textContent).toBe("hold on");
    inst.root.click();
    expect(posted).toEqual([{ video: "pause" }]);
  });

  it("uses plain words when the AI gives none, and hides an unknown action", () => {
    const inst = html.create();
    html.update(inst, { action: "resume" });
    expect(inst.words.textContent).toBe("play");
    html.update(inst, { action: "explode" });
    expect(inst.root.hidden).toBe(true);
  });
});
