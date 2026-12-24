// play.ts: the real page, plus a way for dev/play.mjs and dev/albumPage.ts to find a part, to tap it.
// Development only.
import * as THREE from "three";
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

/** Is the whole model inside the picture? The camera follows a part that grows. */
function fits(): boolean {
  return [...figures.keys()].every(({ root, camera }) => {
    const seen = new THREE.Box3();
    root.traverseVisible((object) => {
      if (!(object instanceof THREE.Mesh) || object.userData.oui3NoBounds) return;
      const corner = object.geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
      const at = new THREE.Vector3();
      for (let i = 0; i < (corner?.count ?? 0); i += 5) seen.expandByPoint(at.fromBufferAttribute(corner!, i).applyMatrix4(object.matrixWorld).project(camera));
    });
    return seen.min.x > -1 && seen.max.x < 1 && seen.min.y > -1 && seen.max.y < 1;
  });
}
Object.assign(window, { __pointOf: pointOf, __labelled: labelled, __fits: fits });
