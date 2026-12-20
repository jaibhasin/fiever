// remote.ts: Control, a hand-drawn button that works the video window, so a playing song can get a
// little OpenUI remote that the AI designs itself.
// Fits in: src/library.ts adds it to the picture language. A click posts `{ video: "pause" }` to the
// Mac app, which pauses, resumes or closes the video. Nothing else can be sent from here.
//
//   remote = Stack([Control("pause", "hold on"), Control("resume", "again!"), Control("close")], "row")
//
// The icon and the wobbly outline are drawn here. The words under the icon are the AI's, so each
// remote can fit its song.

import { z } from "zod/v4";
import { defineComponent } from "../vendor/threejs-lang.mjs";
import { el, text } from "./cards.ts";

const ACTIONS = ["pause", "resume", "close"] as const;
type Action = (typeof ACTIONS)[number];

/** Tells the app what was pressed. In a normal browser there is no app, so nothing happens. */
function postVideo(action: Action): void {
  try {
    const w = window as unknown as { webkit?: { messageHandlers?: { fiever?: { postMessage(m: unknown): void } } } };
    w.webkit?.messageHandlers?.fiever?.postMessage({ video: action });
  } catch {
    // The app is not listening: nothing to do.
  }
}

/** A slightly shaky line, as if drawn with a pen. Each icon is a few of these. */
const ICON_PATHS: Record<Action, string[]> = {
  pause: ["M9.2 6.4 C9.6 10.5 9.1 14.2 9.5 17.8", "M15.1 6.2 C14.7 10.1 15.3 13.9 14.8 17.6"],
  resume: ["M8.4 5.9 C8.9 10.1 8.3 14.3 8.7 18.2 C12.2 16.1 15.4 14.2 18.6 12.1 C15.3 10.2 11.9 8 8.4 5.9 Z"],
  close: ["M7 7.2 C10.1 10.4 13.6 13.9 17.1 17.3", "M17.2 6.8 C13.8 10.3 10.4 13.6 6.9 17"],
};

const DEFAULT_WORDS: Record<Action, string> = { pause: "pause", resume: "play", close: "close" };

function icon(action: Action): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("fv-control-icon");
  for (const d of ICON_PATHS[action]) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

interface ControlParts extends Record<string, unknown> {
  root: HTMLButtonElement;
  words: HTMLElement;
  action: Action | null;
}

export const Control = defineComponent<ControlParts>({
  name: "Control",
  props: z.object({ action: z.enum(ACTIONS), label: z.string().nullish() }),
  description:
    'A hand-drawn button for the video that is playing: Control("pause" | "resume" | "close", "handwritten words"). ' +
    "Put 2 or 3 in a Stack row under a short sketch about what is playing.",
  component: {
    kind: "html",
    create() {
      const root = el("button", "fv-control");
      root.type = "button";
      const inst: ControlParts = { root, words: el("span", "fv-control-words"), action: null };
      root.addEventListener("click", () => inst.action && postVideo(inst.action));
      return inst;
    },
    update(inst, p) {
      const action = ACTIONS.find((a) => a === p.action) ?? null;
      if (action !== inst.action) {
        inst.action = action;
        inst.root.replaceChildren(...(action ? [icon(action)] : []), inst.words);
        // A different tilt for each kind, so a row of them looks drawn by hand, not stamped.
        inst.root.style.setProperty("--fv-tilt", action === "pause" ? "-1.5deg" : action === "close" ? "1.2deg" : "0.6deg");
      }
      const words = (text(p.label).trim() || (action ? DEFAULT_WORDS[action] : "")).slice(0, 18);
      if (inst.words.textContent !== words) inst.words.textContent = words;
      inst.root.setAttribute("aria-label", words);
      inst.root.hidden = action === null;
    },
    dispose() {},
    node: (inst) => inst.root,
  },
});
