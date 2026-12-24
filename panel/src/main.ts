// main.ts: the page's entry point. It creates `window.fiever`, the functions the Mac app calls,
// and connects the pieces: Pacer (when parts may appear) -> Play (what can be played with, src/play/) -> renderer
// (draws them) -> guide cursor.
// Fits in: runs inside the WKWebView of the floating panel. The app calls
//   start() / draw(line, code) / lineStarted(line, seconds) / finish()
// and the page posts "ready" back once these exist. Text from the AI only ever goes to the renderer,
// never into the page as HTML or script.

import { createRenderer, type Renderer, type RendererOptions } from "../vendor/threejs-lang.mjs";
import { tagAnchors, watchAnchors, type Box } from "./anchors.ts";
import { forgetOldPhotos, setPhoto, startAnswer, watchNewestCard } from "./cards.ts";
import { createGuide } from "./guide.ts";
import { keepLabelsInside } from "./labelFit.ts";
import { library } from "./library.ts";
import { Pacer } from "./pacer.ts";
import { Bar } from "./play/bar.ts";
import { Play, type Report } from "./play/play.ts";
import { flash, glint, hover, keepLit, land, listen, makeTouchable, tapOn, valuesChanged } from "./play/touch.ts";
import { cleanStatement } from "./sanitize.ts";
import { watchZoom } from "./zoom.ts";

/** The functions the app calls (see Tasks 3 and 5 of the plans). */
export interface FieverApi {
  /** A new answer. It may replace the drawing or change parts of it; the pacer finds out which. */
  start(): void;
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
  /**
   * Fiever has nothing more to say or draw. Unlike finish(), it also comes after an answer without a drawing.
   * `heard` is how many times this page has asked for an answer, as far as the app has heard.
   */
  settled(heard?: number): void;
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
            message: string | { open: number } | { play: Report } | { resize: { height: number; loneFigure: boolean } } | { anchors: Record<string, Box> },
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
makeTouchable(library); // every 3D part can be tapped
watchAnchors(stage, (anchors) => {
  try {
    window.webkit?.messageHandlers?.fiever?.postMessage({ anchors });
  } catch {
    // The app is not listening: nothing to do.
  }
});

/** What a slider, switch or button is on the page, or a row of them. */
const CONTROLS = ".oui3-field, .oui3-button-group, .oui3-metric, .oui3-stack:not(:has(> :not(.oui3-field, .oui3-button-group, .oui3-metric)))";

/** A figure with nothing but controls under it fills the window, as a figure alone does (style.css). */
function markControls(): void {
  const root = stage.querySelector<HTMLElement>(".openui-three-root");
  const [figure, ...rest] = root?.querySelector(":scope > .oui3-stack")?.children ?? [];
  const controls = rest.length > 0 && !!figure?.classList.contains("oui3-figure") && rest.every((part) => part.matches(CONTROLS));
  root?.classList.toggle("fv-controls", controls);
}

/** Where the last tap was, for the button that offers to ask about it. */
let tappedAt: { x: number; y: number } | undefined;

const play = new Play({
  post(report) {
    try {
      window.webkit?.messageHandlers?.fiever?.postMessage({ play: report });
    } catch {
      // The app is not listening: the drawing itself still works.
    }
  },
  redraw: () => {
    if (lastProgram !== null) show(lastProgram, streaming);
  },
  status(status) {
    bar.show(status);
    bar.list(play.targets());
  },
  flash,
  land,
  select(about) {
    keepLit(about?.id ?? null);
    bar.offer(about?.words ?? null, tappedAt);
  },
  later(ms, run) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
});
const bar = new Bar(stage, {
  press: (button) => play.press(button),
  ask: () => play.askAbout(),
  target(id) {
    const tap = tapOn(id);
    if (tap) play.tap(tap);
  },
});
listen({
  tap(tap, at) {
    tappedAt = at;
    play.tap(tap);
  },
  invites: (tap) => play.invites(tap),
});

let renderer: Renderer | null = null;
/** The renderer reads these again before every drawing. */
let options: RendererOptions | undefined;
let streaming = true;
/** The drawing on the page has something to play with, and all of it is there: it works from now on. */
let open = false;
let lastResize = "";
let resizeFrame = 0;

/** Tell the Mac app how tall this widget wants to be so there is no excess empty backdrop. */
function reportSize(): void {
  const root = stage.querySelector<HTMLElement>(".openui-three-root");
  if (!root) return;
  const stack = root.querySelector<HTMLElement>(":scope > .oui3-stack");
  const alone = !!stack && stack.children.length === 1 && stack.children[0]!.classList.contains("oui3-figure");
  const loneFigure = alone || root.classList.contains("fv-controls");
  const height = Math.ceil(root.scrollHeight);
  if (!loneFigure && height <= 0) return;
  const key = `${loneFigure ? 1 : 0}:${height}`;
  if (key === lastResize) return;
  lastResize = key;
  try {
    window.webkit?.messageHandlers?.fiever?.postMessage({ resize: { height, loneFigure } });
  } catch {
    // The app is not listening: nothing to do.
  }
}

function scheduleResize(): void {
  if (resizeFrame) return;
  if (typeof requestAnimationFrame !== "function") {
    reportSize();
    return;
  }
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = 0;
    reportSize();
  });
}

if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(() => scheduleResize()).observe(stage);
}

/** The newest program shown, so the scene can be drawn again after the GPU resets. */
let lastProgram: string | null = null;

/** Give a program to the renderer. A scene that fails must never break the page. */
function show(program: string, isStreaming: boolean): void {
  streaming = isStreaming;
  lastProgram = program;
  try {
    // Made on first use, so the page costs nothing until there is something to draw.
    options ??= {
      library, // the renderer's components plus our cards (src/library.ts)
      fontUrl: null, // no web fonts: the panel has no internet. Our CSS uses the system font.
      // Broken statements are skipped by the renderer and the rest still draws. While the answer is
      // still arriving, "problems" are normal (a Figure names parts we have not shown yet), so we
      // only note the count at the end. We never log the drawing code itself.
      onError: (errors) => {
        if (!streaming && errors.length > 0) console.warn(`[fiever] ${errors.length} statement(s) skipped`);
      },
      onAction: (event) => play.action(event),
      onStateUpdate: (values) => {
        valuesChanged();
        play.state(values);
      },
    };
    const drawn = play.program(program, !isStreaming);
    // The renderer locks sliders and the camera while an answer is still coming. But an answer is spoken for
    // half a minute, and what can be played with has to work as soon as it can be seen.
    open ||= play.isPlayable && !pacer.isWaiting;
    // A fresh renderer starts with the values as they are. Otherwise only Fiever's newest ones go in: the
    // rest belongs to the user, who may have moved a slider since.
    options.initialState = renderer ? play.takeForced() : play.allValues();
    renderer ??= createRenderer(stage, options);
    renderer.update(drawn, isStreaming && !open);
    options.initialState = undefined;
    markControls();
    play.drawn();
    scheduleResize();
  } catch {
    console.error("[fiever] could not draw the scene");
  }
}

/** Remove the old scene completely, just before a new drawing takes its place. */
function clear(): void {
  play.forget();
  open = false;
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

const pacer = new Pacer(show, undefined, clear, (code, isNewDrawing) => play.reveal(code, isNewDrawing));

// If macOS resets the GPU, the 3D canvas loses its context and goes blank while its labels keep
// floating. The events don't bubble, so they are caught on their way down. Saying we will handle a
// lost context lets the browser restore it; then the scene is built again from the same program,
// keeping this answer's photos.
document.addEventListener("webglcontextlost", (event) => event.preventDefault(), true);
document.addEventListener(
  "webglcontextrestored",
  () => {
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
  },
  true,
);

// Dragged to a display with another pixel density, a still figure would stay blurry until something
// moved, because the renderer reads the density only when it draws a frame. A resize makes it draw.
function watchPixelDensity(): void {
  if (typeof matchMedia !== "function") return;
  const query = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  query.addEventListener?.(
    "change",
    () => {
      window.dispatchEvent(new Event("resize"));
      watchPixelDensity(); // the new density needs a query of its own
    },
    { once: true },
  );
}
watchPixelDensity();

window.fiever = {
  start() {
    startAnswer(); // photos that arrive from now on belong to this answer
    pacer.start();
    guide.reset();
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
  settled(heard) {
    play.settled(heard);
    glint(play.inviting());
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
