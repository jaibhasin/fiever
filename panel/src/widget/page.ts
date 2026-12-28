// widget/page.ts: the page of one widget that the AI wrote and Fiever keeps: a list, a game, a calculator
// (docs/widgets.md). Fits in: runs in the web view of a widget's own window (app/Sources/Fiever/KeptWidgets.swift).
//
//   the app ──▶ show(program, state, writing, waiting)   draw it, with what was in it last time
//   the app ◀── { state }                         something in it changed: keep it
//   the app ◀── { asked }                         the program asks Fiever for something: a button, or its turn
//   the app ◀── { retry }                         that failed, and the user wants it tried again
//   the app ◀── { typing }                        the user clicked into a text field, or left it
//   the app ◀── { height }                        how tall it wants to be
//
// Once it has asked, the renderer's lock keeps the user out until the app says that Fiever is done, or that it didn't
// work (`waiting`), so nobody does Fiever's part by mistake. Timers go on: a clock keeps running while Fiever thinks.
//
// This page knows nothing about any kind of widget. The rules, the look and the state are all in the program,
// and the renderer runs it. Text from the AI only ever goes to the renderer, never into the page as HTML.

import { createRenderer, threeLibrary, type Renderer, type RendererOptions } from "../../vendor/threejs-lang.mjs";
import { fitControls } from "../controls.ts";
import { watchGpu } from "../gpu.ts";
import { keepLabelsInside } from "../labelFit.ts";
import { hover, listen, makeTouchable, valuesChanged } from "../touch.ts";
import { watchZoom } from "../zoom.ts";
import { look, showChanges, type Look } from "./changes.ts";

export type WidgetMessage = "ready" | { state: string } | { asked: string } | { retry: true } | { typing: boolean } | { height: number };

/** The widget asked Fiever something. Without `failed`, Fiever is thinking about it. */
export interface Waiting {
  /** Nothing in the widget can be used. */
  locked: boolean;
  /** Why it didn't work, for the user. */
  failed?: string;
}

/** The functions the app calls. */
export interface WidgetApi {
  /**
   * Draw this program. `state` is JSON: values to put in, or null to keep what is there. While the AI is still
   * `writing`, the program may be half finished, and nothing in it can be used yet. `waiting`: null when it isn't.
   */
  show(program: string, state: string | null, writing: boolean, waiting?: Waiting | null, reset?: boolean): void;
  /** The window is closing: tell the last change now. */
  leave(): void;
  /** Where the pointer is on the page, or -1, -1 when it left. macOS tells only the app, not the page. */
  hover(x: number, y: number): void;
}

/** A game or a slider can change its state 60 times a second. The app hears of it this often at most. */
const REPORT_MS = 400;
const TEXT_FIELD = "input:not([type=checkbox], [type=range]), textarea";
/** The program has to say all that Fiever needs to know, because it hears nothing else. */
const LONGEST_ASK = 1000;
/** A change on its way to the app when the app changes something too: they can cross within this time. */
const CROSSING_MS = 300;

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
  onAction: ({ type, humanFriendlyMessage: words, origin }) => {
    if (type !== "continue_conversation" || typeof words !== "string" || !words.trim()) return; // a link, say
    if (waiting?.locked) return; // it has asked already, and starts again here, say after it was put away
    // The same turn that just failed: "Try again" is there for that. When the user has gone on, it is a new one.
    if (waiting && origin === "timer" && JSON.stringify(state) === failedWith) return;
    report(); // the answer has to know how things stand
    wait({ locked: true });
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
    lock(); // another program, or a new renderer, starts open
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

// ---- waiting for Fiever ----

let waiting: Waiting | null = null;
/** What was in the widget when Fiever's part failed. */
let failedWith = "";
/** Opens the renderer's lock again. */
let unlock: (() => void) | undefined;
const sign = document.createElement("div");
sign.id = "waiting";
sign.setAttribute("role", "status");
document.body.append(sign);

/** Lock the widget or open it, and say what is going on: "Fiever is thinking", or what went wrong and "Try again". */
function wait(next: Waiting | null): void {
  if (JSON.stringify(next) === JSON.stringify(waiting)) return;
  waiting = next;
  failedWith = JSON.stringify(state);
  lock();
  document.body.classList.toggle("locked", next?.locked === true);
  document.body.classList.toggle("failed", next?.failed !== undefined);
  if (!next) return sign.replaceChildren();
  if (next.failed === undefined) return sign.replaceChildren("Fiever is thinking", document.createElement("i"));
  const again = document.createElement("button");
  again.textContent = "Try again";
  again.addEventListener("click", () => {
    wait({ locked: true });
    post({ retry: true });
  });
  sign.replaceChildren(next.failed, again);
}

/** Lock the renderer while Fiever thinks, and open it in every other case. The new lock comes first, so it is never open between two. */
function lock(): void {
  const before = unlock;
  unlock = waiting?.locked ? renderer?.lock() : undefined;
  before?.();
}

// ---- telling the app ----

let timer: ReturnType<typeof setTimeout> | undefined;
let reported = "{}";
let reportedAt = -Infinity;

function report(): void {
  clearTimeout(timer);
  timer = undefined;
  if (shown?.writing !== false) return;
  const now = JSON.stringify(state);
  if (now === reported) return;
  reported = now;
  reportedAt = performance.now();
  post({ state: now });
}

function reportSoon(): void {
  timer ??= setTimeout(report, REPORT_MS);
}

new ResizeObserver(() => {
  const root = stage.querySelector(".openui-three-root");
  if (root) post({ height: Math.ceil(stage.getBoundingClientRect().height) });
}).observe(stage, { box: "border-box" }); // its padding grows for "Try again"

// ---- touching and typing ----

listen({
  tap: ({ act }) => {
    if (waiting?.locked) return;
    act?.();
    setTimeout(report, 0);
  },
  invites: ({ act }) => act !== undefined && !waiting?.locked,
});

// A press is told at once, and not with the next report: Fiever may be about to act in the widget, and what it does
// then would undo a press that it doesn't know of. Typing and clocks can wait. They come many times in a second.
stage.addEventListener("click", () => setTimeout(report, 0));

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

/** How it looked before Fiever began to change it: other values, or a program that is written anew and still arriving. */
let before: Look | undefined;
function lightUp(): void {
  if (shown?.writing || !before) return;
  showChanges(stage, before);
  before = undefined;
}

const api: WidgetApi = {
  show(program, values, writing, nowWaiting = null, reset = false) {
    if (reset) before = undefined;
    else if (shown?.writing === false) before = look(stage);
    shown = { program: String(program), writing: writing === true };
    if (reset) {
      clearTimeout(timer);
      timer = undefined;
      reported = "{}";
      reportedAt = -Infinity;
      state = {};
      renderer?.dispose();
      renderer = null;
    }
    wait(nowWaiting); // first, so a program that asks as soon as it is drawn doesn't ask twice
    if (values === null) {
      draw();
      return lightUp();
    }
    const given = JSON.parse(values) as Record<string, unknown>;
    state = { ...state, ...given };
    failedWith = JSON.stringify(state);
    if (timer === undefined) reported = JSON.stringify(state); // the app knows this already
    // Unless we told it something just now: that has old values for what came here, and would undo it.
    if (performance.now() - reportedAt < CROSSING_MS) {
      reported = "";
      reportSoon();
    }
    draw(given);
    lightUp();
  },
  leave: report,
  hover(x, y) {
    hover(Number(x), Number(y));
  },
};
(window as unknown as { fiever: WidgetApi }).fiever = api;
post("ready");
