// main.ts: the page's entry point. It creates `window.fiever`, the four functions the Mac app calls,
// and connects the pieces: Pacer (when parts may appear) -> renderer (draws them) -> guide cursor.
// Fits in: runs inside the WKWebView of the floating panel. The app calls
//   start() / draw(line, code) / lineStarted(line, seconds) / finish()
// and the page posts "ready" back once these exist. Text from the AI only ever goes to the renderer,
// never into the page as HTML or script.

import { createRenderer, type Renderer } from "../vendor/threejs-lang.mjs";
import { tagAnchors, watchAnchors, type Box } from "./anchors.ts";
import { AskChip } from "./askChip.ts";
import { Asking, type Report } from "./asking.ts";
import { forgetOldPhotos, onLatePhoto, setPhoto, startAnswer, watchNewestCard } from "./cards.ts";
import { watchGpu } from "./gpu.ts";
import { createGuide } from "./guide.ts";
import { keepLabelsInside } from "./labelFit.ts";
import { library } from "./library.ts";
import { createMotion } from "./motion.ts";
import { Pacer } from "./pacer.ts";
import { cleanStatement } from "./sanitize.ts";
import { withPlaces } from "./soon.ts";
import { hover, keepLit, listen, makeTouchable, tapOn } from "./touch.ts";
import { watchZoom } from "./zoom.ts";

/** The functions the app calls (see Tasks 3 and 5 of the plans). */
export interface FieverApi {
  /** A new answer. It may replace the drawing or change parts of it; the pacer finds out which. */
  start(): void;
  /** The old drawing's window was closed, so there is nothing left of it for this answer to replace. */
  forget(): void;
  /** One statement of the drawing, such as `fan = Cyl(0.2, 0.5)`, belonging to spoken sentence `line`. */
  draw(line: number, code: string): void;
  /** The voice began sentence `line`; it lasts about `seconds`. */
  lineStarted(line: number, seconds: number): void;
  /** The answer ended or was interrupted: show what is left and let the user turn the model. */
  finish(): void;
  /**
   * A picture for the card with this number, as a `data:image/jpeg|png|webp;base64,...` URL. It may
   * come before or after its card and is kept until a new drawing replaces the old one. Anything
   * else is ignored.
   */
  photo(number: number, dataUrl: string): void;
  /** Where the pointer is on the page, or -1, -1 when it left. macOS tells only the app, not the page. */
  hover(x: number, y: number): void;
}

declare global {
  interface Window {
    fiever?: FieverApi;
    /** Only exists inside the Mac app's web view. */
    webkit?: {
      messageHandlers?: {
        fiever?: {
          postMessage(
            message: string | { open: number } | { play: Report } | { resize: { height: number; loneFigure: boolean; fresh: boolean } } | { anchors: Record<string, Box> },
          ): void;
        };
      };
    };
  }
}

const stage = document.getElementById("stage")!; // the renderer draws in here
const guide = createGuide(stage, document.getElementById("guide")!);
keepLabelsInside(stage); // no label is ever cut off by the panel's edge
watchZoom(stage); // scroll or pinch over a 3D figure zooms it, by a sensible amount
watchNewestCard(stage); // on pages without a 3D figure, the newest card scrolls into view
tagAnchors(library); // every HTML part carries the name of its statement, for the pen
makeTouchable(library); // every 3D part can be tapped, to ask about it
watchAnchors(stage, (anchors) => {
  try {
    window.webkit?.messageHandlers?.fiever?.postMessage({ anchors });
  } catch {
    // The app is not listening: nothing to do.
  }
});

/** Where the last tap was, for the button that offers to ask about it. */
let tappedAt: { x: number; y: number } | undefined;
const asking = new Asking({
  post(report) {
    try {
      window.webkit?.messageHandlers?.fiever?.postMessage({ play: report });
    } catch {
      // The app is not listening: nothing to do.
    }
  },
  offer(about) {
    keepLit(about?.id ?? null);
    chip.offer(about?.words ?? null, tappedAt);
  },
  later(ms, run) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
});
const chip = new AskChip(stage, () => asking.ask(), (id) => {
  tappedAt = undefined;
  const tap = tapOn(id);
  if (tap) asking.tap(tap.ids);
});
listen({
  tap({ ids }, at) {
    tappedAt = at;
    asking.tap(ids);
  },
  invites: ({ ids }) => asking.find(ids) !== undefined,
});

let renderer: Renderer | null = null;
let streaming = true; // only used to decide when problems are worth a log line

/** The root's only part, when that is a 3D figure. It has no height of its own: it fills the window. */
function isLoneFigure(): boolean {
  const stack = stage.querySelector(".openui-three-root > .oui3-stack");
  return !!stack && stack.children.length === 1 && stack.children[0]!.classList.contains("oui3-figure");
}

/** Everything that changes the page goes through this, so that it changes smoothly. */
const motion = createMotion(stage, {
  isLoneFigure,
  /** Tell the Mac app how tall this widget wants to be, so there is no empty backdrop. */
  size(height, fresh) {
    const loneFigure = isLoneFigure();
    const key = `${loneFigure ? 1 : 0}:${height}`;
    if (key === lastResize && !fresh) return;
    lastResize = key;
    try {
      window.webkit?.messageHandlers?.fiever?.postMessage({ resize: { height, loneFigure, fresh } });
    } catch {
      // The app is not listening: nothing to do.
    }
  },
});
let lastResize = "";
onLatePhoto(motion.latePhoto);

/** The newest program shown, so the scene can be drawn again after the GPU resets. */
let lastProgram: string | null = null;

/** Give a program to the renderer. A scene that fails must never break the page. */
function show(program: string, isStreaming: boolean): void {
  streaming = isStreaming;
  lastProgram = program;
  try {
    // Made on first use, so the page costs nothing until there is something to draw.
    renderer ??= createRenderer(stage, {
      library, // the renderer's components plus our cards (src/library.ts)
      fontUrl: null, // no web fonts: the panel has no internet. Our CSS uses the system font.
      // Broken statements are skipped by the renderer and the rest still draws. While the answer is
      // still arriving, "problems" are normal (a Figure names parts we have not shown yet), so we
      // only note the count at the end. We never log the drawing code itself.
      onError: (errors) => {
        if (!streaming && errors.length > 0) console.warn(`[fiever] ${errors.length} statement(s) skipped`);
      },
    });
    const drawing = renderer;
    // Places are kept for cards still to come. Once the answer is over none will come: the rest takes the room.
    const places = isStreaming ? withPlaces(program, pacer.waiting) : program;
    motion.change(() => drawing.update(places, isStreaming));
    asking.drawn(program);
    chip.list(asking.parts);
  } catch {
    console.error("[fiever] could not draw the scene");
  }
}

/** Remove the old scene completely, just before a new drawing takes its place. */
function clear(): void {
  motion.replace();
  asking.forget();
  forgetOldPhotos(); // photos of the old cards must not show up on the new ones
  lastResize = "";
  try {
    renderer?.dispose();
  } catch {
    console.error("[fiever] could not clean up the old scene");
  }
  renderer = null;
  stage.replaceChildren();
}

const pacer = new Pacer(show, undefined, clear);

// After the GPU was reset: the same program again, keeping this answer's photos.
watchGpu(() => {
  if (lastProgram === null) return;
  try {
    renderer?.dispose();
  } catch {
    // The old renderer is gone with its context: nothing more to clean up.
  }
  renderer = null;
  stage.replaceChildren();
  lastResize = "";
  show(lastProgram, streaming);
});

window.fiever = {
  start() {
    startAnswer(); // photos that arrive from now on belong to this answer
    pacer.start();
    guide.reset();
    lastResize = ""; // a window that opens again wants to hear how tall the page is
  },
  forget() {
    pacer.forget();
  },
  draw(line, code) {
    if (!Number.isInteger(line) || typeof code !== "string") return;
    pacer.draw(line, cleanStatement(code));
  },
  lineStarted(line, seconds) {
    if (!Number.isInteger(line)) return;
    pacer.lineStarted(line, Number(seconds));
  },
  finish() {
    pacer.finish();
    guide.fadeOut();
  },
  photo(number, dataUrl) {
    setPhoto(number, dataUrl); // checks everything itself and ignores what it does not accept
  },
  hover(x, y) {
    hover(Number(x), Number(y));
  },
};

// Tell the app we are ready. In a normal browser (no `webkit`) this quietly does nothing.
try {
  window.webkit?.messageHandlers?.fiever?.postMessage("ready");
} catch {
  // The app is not listening: nothing to do.
}
