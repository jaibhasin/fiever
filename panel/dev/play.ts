// play.ts: the real page, plus a way for dev/play.mjs and dev/albumPage.ts to find a part, to tap it.
// Development only.
import "../src/main.ts";
import { figures, pick } from "../src/play/touch.ts";

/** Where on its figure a tap would hit this part, from 0 to 1. */
export function pointOf(id: string): { x: number; y: number } | null {
  const steps = 60;
  for (const figure of figures.keys()) {
    const box = figure.element.getBoundingClientRect();
    const hits: { x: number; y: number }[] = [];
    for (let i = 1; i < steps * steps; i++) {
      const at = { x: (i % steps) / steps, y: Math.floor(i / steps) / steps };
      if (pick(figure, box.left + at.x * box.width, box.top + at.y * box.height)?.ids.includes(id)) hits.push(at);
    }
    // One in the middle of the list is well inside the part.
    if (hits.length > 0) return hits[Math.floor(hits.length / 2)]!;
  }
  return null;
}

/** The parts whose label really points at them. */
function labelled(): string[] {
  const parts = [...document.querySelectorAll<HTMLElement>(".oui3-label:not([hidden])")].filter((label) => {
    const dot = label.querySelector(".oui3-label-dot")?.getBoundingClientRect();
    return !!dot && [...figures.keys()].some((figure) => pick(figure, dot.x + dot.width / 2, dot.y + dot.height / 2)?.ids.includes(label.dataset.part ?? ""));
  });
  return parts.map((label) => label.dataset.part!).sort();
}
Object.assign(window, { __pointOf: pointOf, __labelled: labelled });
