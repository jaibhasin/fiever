// widget/page.ts: the page of one widget that the AI wrote and Fiever keeps: a list, a game, a calculator
// (docs/widgets.md). Fits in: runs in the web view of a widget's own window (app/Sources/Fiever/KeptWidgets.swift).
//
//   the app ──▶ show(program, state, writing)     draw it, with what was in it last time
//   the app ◀── { state }                         something in it changed: keep it
//   the app ◀── { asked }                         a button in it asks Fiever for an answer
//   the app ◀── { typing }                        the user clicked into a text field, or left it
//   the app ◀── { height }                        how tall it wants to be
//
// This page knows nothing about any kind of widget. The rules, the look and the state are all in the program,
// and the renderer runs it. Text from the AI only ever goes to the renderer, never into the page as HTML.

import { createRenderer, threeLibrary, type Renderer, type RendererOptions } from "../../vendor/threejs-lang.mjs";
import { fitControls } from "../controls.ts";
import { watchGpu } from "../gpu.ts";
import { keepLabelsInside } from "../labelFit.ts";
import { hover, listen, makeTouchable, valuesChanged } from "../touch.ts";
import { watchZoom } from "../zoom.ts";

export type WidgetMessage = "ready" | { state: string } | { asked: string } | { typing: boolean } | { height: number };

/** The functions the app calls. */
export interface WidgetApi {
  /**
   * Draw this program. `state` is JSON: values to put in, or null to keep what is there. While the AI is still
   * `writing`, the program may be half finished, and nothing in it can be used yet.
   */
  show(program: string, state: string | null, writing: boolean): void;
  /** Where the pointer is on the page, or -1, -1 when it left. macOS tells only the app, not the page. */
  hover(x: number, y: number): void;
}

/** A game or a slider can change its state 60 times a second. The app hears of it this often at most. */
const REPORT_MS = 400;
const TEXT_FIELD = "input:not([type=checkbox], [type=range]), textarea";
const LONGEST_ASK = 280;

const stage = document.getElementById("stage")!;
fitControls(threeLibrary);
makeTouchable(threeLibrary);
keepLabelsInside(stage);
watchZoom(stage);

function post(message: WidgetMessage): void {
  try {
    const app = (window as { webkit?: { messageHandlers?: { fiever?: { postMessage(m: unknown): void } } } }).webkit;
    app?.messageHandlers?.fiever?.postMessage(message);
  } catch {
    // The app is not listening: the widget itself still works.
  }
}

// ---- drawing it ----

let renderer: Renderer | null = null;
let shown: { program: string; writing: boolean } | undefined;
/** Everything in the widget now, by name. Empty while nobody has changed anything: what it starts with is in the program. */
let state: Record<string, unknown> = {};

/** The renderer reads these again before every drawing. */
const options: RendererOptions = {
  library: threeLibrary,
  fontUrl: null, // no web fonts: the page has no internet
  onError: (errors) => {
    // While it is being written, "problems" are normal. We never log the program itself.
    if (shown?.writing === false && errors.length > 0) console.warn(`[fiever] ${errors.length} problem(s) in this widget`);
  },
  onAction: ({ type, humanFriendlyMessage: words }) => {
    if (type !== "continue_conversation" || typeof words !== "string" || !words.trim()) return; // a link, say
    report(); // the answer has to know how things stand
    post({ asked: words.trim().slice(0, LONGEST_ASK) });
  },
  onStateUpdate: (values) => {
    state = values;
    valuesChanged();
    reportSoon();
  },
};

/** `values`: put these in. Without them, everything stays as it is. */
function draw(values?: Record<string, unknown>): void {
  if (!shown) return;
  try {
    options.initialState = values;
    renderer ??= createRenderer(stage, options);
    renderer.update(shown.program, shown.writing);
  } catch {
    console.error("[fiever] could not draw the widget");
  } finally {
    options.initialState = undefined;
  }
}

watchGpu(() => {
  renderer?.dispose();
  renderer = null;
  draw(state);
});

// ---- telling the app ----

let timer: ReturnType<typeof setTimeout> | undefined;
let reported = "{}";

function report(): void {
  clearTimeout(timer);
  timer = undefined;
  if (shown?.writing !== false) return;
  const now = JSON.stringify(state);
  if (now === reported) return;
  reported = now;
  post({ state: now });
}

function reportSoon(): void {
  timer ??= setTimeout(report, REPORT_MS);
}

// The window is closing: the last change may not wait.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) report();
});

new ResizeObserver(() => {
  const root = stage.querySelector(".openui-three-root");
  if (root) post({ height: Math.ceil(stage.getBoundingClientRect().height) });
}).observe(stage);

// ---- touching and typing ----

listen({ tap: ({ act }) => act?.(), invites: ({ act }) => act !== undefined });

// The app in front keeps the keyboard until the user clicks into a text field. A press is the sign, because
// macOS doesn't tell a page about focus while its window has no keyboard.
document.addEventListener("pointerdown", (event) => {
  if ((event.target as Element).closest?.(TEXT_FIELD)) post({ typing: true });
});
document.addEventListener("focusout", (event) => {
  if (!(event.relatedTarget as Element | null)?.closest?.(TEXT_FIELD)) post({ typing: false });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") (document.activeElement as HTMLElement | null)?.blur();
});

const api: WidgetApi = {
  show(program, values, writing) {
    shown = { program: String(program), writing: writing === true };
    if (values === null) return draw();
    const given = JSON.parse(values) as Record<string, unknown>;
    state = { ...state, ...given };
    if (timer === undefined) reported = JSON.stringify(state); // the app knows this already
    draw(given);
  },
  hover(x, y) {
    hover(Number(x), Number(y));
  },
};
(window as unknown as { fiever: WidgetApi }).fiever = api;
post("ready");
