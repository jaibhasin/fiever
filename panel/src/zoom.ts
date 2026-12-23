// zoom.ts: zooming a 3D figure in and out with a scroll or a trackpad pinch.
//
// The big picture, from finger to picture:
//
//   two-finger scroll ─▶ macOS ─▶ web view ───────────────┐
//   pinch ─▶ PanelParts.swift, which sends it as a wheel ─┴▶ this file ─▶ OrbitControls ─▶ camera
//
// OrbitControls is three.js's "turn it with the mouse" helper. The renderer (vendor/) makes one for
// every figure. Turning works well as it is, but zooming had two problems:
//   1. A scroll was too weak to see (a short swipe: 5%), and a pinch about ten times too strong.
//   2. There was no limit, so one pinch could put the camera INSIDE the model.
// vendor/ is a copy we never edit by hand, so we fix this from outside: catch each wheel event on its
// way down to OrbitControls, work out the zoom we want, and hand over a corrected event instead.

/** 1 is the size the figure is first shown at. */
export const MIN_ZOOM = 0.4;
/**
 * The first view stands a bit more than 3 model-sizes (radii) away from the middle of the model, so
 * at 3x the camera is just about at its surface. Any closer and it would go inside.
 */
export const MAX_ZOOM = 3;

/** Bigger numbers mean a slower zoom. */
const SCROLL_POINTS = 300; // a swipe of 100 points makes the model about 1.4x as big
const PINCH_POINTS = 100; // a pinch arrives as percent, so the model follows the fingers

/** OrbitControls makes the distance this much shorter for every 100 points of wheel. */
const CONTROLS_STEP = 0.95;

/** Events made here, so our own listener lets them through instead of catching them again. */
const ours = new WeakSet<Event>();
/** How far each figure is zoomed now. A figure that leaves the page is forgotten by itself. */
const zooms = new WeakMap<Element, number>();

/** How many times bigger (above 1) or smaller (below 1) this wheel event should make the model. */
function wantedFactor(event: WheelEvent): number {
  // Browsers and our Mac app both mark a pinch by saying the Control key is down.
  const points = event.ctrlKey ? PINCH_POINTS : SCROLL_POINTS;
  // Some mice count in lines instead of points. A line is about 16 points.
  const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
  // exp() makes in and out exact opposites: scroll 50 up, then 50 down, and you are back at 1x.
  const factor = Math.exp(-delta / points);
  return Number.isFinite(factor) ? factor : 1;
}

/** Zoom one figure, inside the limits. False if it can't be zoomed now (it is still being drawn). */
function zoomBy(viewport: Element, factor: number): boolean {
  const before = zooms.get(viewport) ?? 1;
  const after = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, before * factor));

  // OrbitControls has no "zoom to 2x" that we can call from here: it only listens to wheel events.
  // So turn its own formula around, to find the deltaY that gives exactly the zoom we want.
  const deltaY = (100 * Math.log(after / before)) / Math.log(CONTROLS_STEP);
  const event = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true });
  ours.add(event);
  viewport.dispatchEvent(event);

  // OrbitControls calls preventDefault() on every wheel event it uses. While an answer is still
  // being drawn it is switched off and does not, and then nothing moved, so don't count it.
  if (!event.defaultPrevented) return false;
  zooms.set(viewport, after);
  return true;
}

/** Correct every scroll and pinch over a 3D figure in `stage`. Call the result to stop. */
export function watchZoom(stage: HTMLElement): () => void {
  const onWheel = (event: WheelEvent) => {
    if (ours.has(event) || !(event.target instanceof Element)) return;
    const viewport = event.target.closest(".oui3-figure-viewport");
    if (!viewport) return; // over a card or some text: let the page scroll
    event.stopPropagation(); // OrbitControls must not see the original as well
    if (zoomBy(viewport, wantedFactor(event))) event.preventDefault(); // zoomed, so don't scroll too
  };
  // `capture` means we see the event on its way DOWN the page, before the figure does.
  // `passive: false` is what allows preventDefault().
  stage.addEventListener("wheel", onWheel, { capture: true, passive: false });
  return () => stage.removeEventListener("wheel", onWheel, { capture: true });
}
