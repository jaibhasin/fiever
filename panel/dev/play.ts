// play.ts: the real page, plus a way for dev/play.mjs to find a part so that it can tap it. Development only.
import "../src/main.ts";
import { figures, pick } from "../src/play/touch.ts";

/** Where on its figure a tap would hit this part, from 0 to 1. */
function pointOf(id: string): { x: number; y: number } | null {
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
(window as unknown as { __pointOf: typeof pointOf }).__pointOf = pointOf;
