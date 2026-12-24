// touch.ts: finds out which 3D part was tapped, and makes parts feel like something you can touch.
//
//   pointer ──▶ pick() shoots a ray into the scene ──▶ the names of the part it hits ──▶ play.ts
//   play.ts ──▶ flash(), glint(), land()           ──▶ light and movement on the parts
//
// The renderer (vendor/) can tell taps by itself, but only once the voice has stopped, without any sign of
// what can be tapped, and it also "hits" parts that are hidden or cut away. vendor/ is a copy we never edit,
// so this is done from outside, the way anchors.ts does it: each kind of 3D part is wrapped once, takes its
// onClick out before the renderer sees it, and keeps it on the 3D object for us.
//
// A tap and a drag start the same way, because dragging turns the model. What moved less than a few points
// was a tap.

import * as THREE from "three";
import type { Library } from "../../vendor/threejs-lang.mjs";
import type { Tap } from "./play.ts";

/** The parts of the renderer's own objects that we use. */
interface FrameLoop {
  /** Runs `fn` for every frame until it gives false. */
  animate(fn: (ms: number) => boolean): () => void;
  invalidate(): void;
}
interface Context {
  element?: { statementId?: unknown };
  view: { triggerAction(words: string, form: string | undefined, action: unknown): unknown };
  formName?: string;
  loop: FrameLoop;
}
interface FigureHandle {
  element: HTMLElement;
  camera: THREE.Camera;
  root: THREE.Object3D;
}
interface AnyComponent {
  kind: string;
  create(ctx: Context, props: Record<string, unknown>): unknown;
  update?(inst: unknown, props: Record<string, unknown>, ctx: Context, prev: Record<string, unknown>): void;
  dispose?(inst: unknown, ctx: Context): void;
  node?(inst: unknown): unknown;
  touchable?: boolean;
}

/** What we keep on a 3D object. */
interface PartInfo {
  id: string;
  act?: () => void;
}
const infoOf = (object: THREE.Object3D): PartInfo | undefined => object.userData.fvPart as PartInfo | undefined;

/** Who listens. Set by main.ts; the clip page sets nobody. */
export interface TouchHost {
  tap(tap: Tap, at: { x: number; y: number }): void;
  tapLabel(text: string): void;
  invites(tap: Tap): boolean;
}

const STILL = 5; // points: a finger is never perfectly still
const LONG = 900; // ms: longer than this, the user was thinking about it and not tapping

/** Every figure on the page now. */
const figures = new Map<FigureHandle, FrameLoop>();
let host: TouchHost | undefined;

/** Wrap the library's 3D parts and figures, once. */
export function makeTouchable(library: Library): void {
  const { components } = library as unknown as { components: Record<string, { component: AnyComponent }> };
  for (const [name, { component }] of Object.entries(components)) {
    if (component.touchable) continue;
    component.touchable = true;
    if (name === "Figure") wrapFigure(component);
    else if (component.kind === "object3d") wrapPart(component);
  }
}

export function listen(to: TouchHost): void {
  host = to;
}

function wrapPart(component: AnyComponent): void {
  const create = component.create.bind(component);
  const update = component.update?.bind(component);
  const plain = (props: Record<string, unknown>) => (props.onClick == null ? props : { ...props, onClick: undefined });
  component.create = (ctx, props) => create(ctx, plain(props));
  component.update = (inst, props, ctx, prev) => {
    update?.(inst, plain(props), ctx, plain(prev));
    const object = component.node ? component.node(inst) : inst;
    const id = ctx.element?.statementId;
    if (!(object instanceof THREE.Object3D) || typeof id !== "string") return;
    const action = props.onClick;
    const info: PartInfo = { id };
    // The context is read when the tap comes, because the renderer keeps it up to date.
    if (action != null) info.act = () => void ctx.view.triggerAction(id, ctx.formName, action);
    object.userData.fvPart = info;
  };
}

function wrapFigure(component: AnyComponent): void {
  const create = component.create.bind(component);
  const dispose = component.dispose?.bind(component);
  component.create = (ctx, props) => {
    const inst = create(ctx, props) as { handle: FigureHandle };
    if (inst.handle?.element) {
      figures.set(inst.handle, ctx.loop);
      watch(inst.handle);
    }
    return inst;
  };
  component.dispose = (inst, ctx) => {
    figures.delete((inst as { handle: FigureHandle }).handle);
    dispose?.(inst, ctx);
  };
}

// ---- finding the part ----

const ray = new THREE.Raycaster();

/** Can this point of the part be seen? Hidden, cut away and see-through ones can't. */
function isSolid(hit: THREE.Intersection): "yes" | "glass" | "no" {
  for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (!o.visible) return "no";
  const material = (hit.object as THREE.Mesh).material as THREE.Material | undefined;
  if (!material) return "no";
  if (material.clippingPlanes?.some((plane) => plane.distanceToPoint(hit.point) < 0)) return "no";
  if (material.opacity < 0.05) return "no";
  const { transmission } = material as THREE.MeshPhysicalMaterial;
  return material.opacity < 0.6 || transmission > 0.5 ? "glass" : "yes";
}

/** The part under this point of the page: its names from the inside out, and its action. */
export function pick(figure: FigureHandle, x: number, y: number): (Tap & { object: THREE.Object3D }) | null {
  const box = figure.element.getBoundingClientRect();
  if (!(box.width > 0 && box.height > 0)) return null;
  const point = new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2);
  ray.setFromCamera(point, figure.camera);
  const hits = ray.intersectObjects(figure.root.children, true);
  const seen = hits.map((hit) => ({ hit, solid: isSolid(hit) })).filter(({ solid }) => solid !== "no");
  // A glass housing doesn't stand in the way of what is inside it.
  const { hit } = seen.find(({ solid }) => solid === "yes") ?? seen[0] ?? {};
  if (!hit) return null;

  const ids: string[] = [];
  let act: (() => void) | undefined;
  let object: THREE.Object3D | undefined;
  for (let o: THREE.Object3D | null = hit.object; o && o !== figure.root; o = o.parent) {
    const info = infoOf(o);
    if (!info) continue;
    if (!ids.includes(info.id)) ids.push(info.id);
    object ??= o;
    if (info.act && !act) {
      act = info.act;
      object = o; // the part that does something is the one that lights up
    }
  }
  return object ? { ids, object, ...(act ? { act } : {}) } : null;
}

/** Where on its figure a tap would hit this part, from 0 to 1. For tests, which can't see the model. */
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

// ---- the pointer ----

function watch(figure: FigureHandle): void {
  const { element } = figure;
  let down: { x: number; y: number; at: number } | undefined;
  element.addEventListener("pointerdown", (event) => {
    down = event.button === 0 ? { x: event.clientX, y: event.clientY, at: event.timeStamp } : undefined;
    const part = down && pick(figure, event.clientX, event.clientY);
    if (part && host?.invites(part)) light(figure, part.object, 0.38, 320);
  });
  element.addEventListener("pointerup", (event) => {
    const start = down;
    down = undefined;
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) >= STILL || event.timeStamp - start.at > LONG) return;
    const at = { x: event.clientX, y: event.clientY };
    const label = labelAt(element, at.x, at.y);
    if (label) return host?.tapLabel(label);
    host?.tap(pick(figure, at.x, at.y) ?? { ids: [] }, at);
  });
  element.addEventListener("pointercancel", () => (down = undefined));
  element.addEventListener("pointermove", (event) => {
    if (event.buttons === 0) hover(event.clientX, event.clientY);
  });
  element.addEventListener("pointerleave", () => hover(-1, -1));
}

/** Labels let taps through to the model behind them, so look for one by its place. */
function labelAt(element: HTMLElement, x: number, y: number): string | undefined {
  for (const tag of element.querySelectorAll<HTMLElement>(".oui3-label-tag")) {
    if (tag.closest(".oui3-label")?.hasAttribute("hidden")) continue;
    const box = tag.getBoundingClientRect();
    if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return tag.textContent?.trim() || undefined;
  }
  return undefined;
}

let hovered: { object: THREE.Object3D; off: () => void } | undefined;
let nextHover: { x: number; y: number } | undefined;

/**
 * The pointer is at this point of the page (or, at -1, away). The Mac app also calls this, because macOS
 * doesn't tell a web view about the pointer while another app is in front, and one always is.
 */
export function hover(x: number, y: number): void {
  const waiting = nextHover !== undefined;
  nextHover = { x, y };
  if (waiting) return; // at most once per frame
  requestAnimationFrame(() => {
    const at = nextHover!;
    nextHover = undefined;
    for (const figure of figures.keys()) {
      const box = figure.element.getBoundingClientRect();
      const inside = at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom;
      const part = inside ? pick(figure, at.x, at.y) : null;
      const object = part && host?.invites(part) ? part.object : undefined;
      if (inside || hovered) figure.element.style.cursor = object ? "pointer" : "";
      if (object === hovered?.object) continue;
      hovered?.off();
      hovered = object ? { object, off: shine(figure, object, 0.2) } : undefined;
    }
  });
}

// ---- light and movement ----

const WHITE = 0xffffff;
const TONES = { right: 0x2fbf71, wrong: 0xff5a4f } as const;
const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Lay a coat of light over a part. Gives back a way to take it off. */
function shine(figure: FigureHandle, object: THREE.Object3D, strength: number, color = WHITE): (() => void) & { set(strength: number): void } {
  const coats: THREE.Mesh[] = [];
  const made: THREE.MeshBasicMaterial[] = [];
  const meshes: THREE.Mesh[] = [];
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const material = mesh.material as THREE.Material | undefined;
    // Not the ink outline (drawn inside out) and not what can't be seen.
    if (mesh.isMesh && !o.userData.oui3NoBounds && material && material.side !== THREE.BackSide && material.opacity >= 0.05) meshes.push(mesh);
  });
  for (const mesh of meshes) {
    const own = mesh.material as THREE.Material;
    const material = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: strength, depthWrite: false, toneMapped: false, side: own.side, clippingPlanes: own.clippingPlanes,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, // just in front of the part itself
    });
    let coat: THREE.Mesh;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      const many = mesh as THREE.InstancedMesh;
      const copy = new THREE.InstancedMesh(many.geometry, material, 0);
      copy.instanceMatrix = many.instanceMatrix;
      copy.count = many.count;
      coat = copy;
    } else {
      coat = new THREE.Mesh(mesh.geometry, material);
    }
    coat.raycast = () => {};
    coat.userData.oui3NoBounds = true;
    mesh.add(coat);
    coats.push(coat);
    made.push(material);
  }
  figures.get(figure)?.invalidate();
  const off = () => {
    coats.forEach((coat) => coat.removeFromParent());
    made.forEach((material) => material.dispose());
    figures.get(figure)?.invalidate();
  };
  return Object.assign(off, { set: (next: number) => made.forEach((material) => (material.opacity = next)) });
}

/** Light a part up and let it fade. */
function light(figure: FigureHandle, object: THREE.Object3D, strength: number, ms: number, color = WHITE, wait = 0): void {
  const loop = figures.get(figure);
  if (!loop) return;
  let coat: ReturnType<typeof shine> | undefined;
  let past = -wait;
  loop.animate((dt) => {
    past += dt;
    if (past < 0) return true;
    coat ??= shine(figure, object, 0, color);
    const done = past / ms;
    // Up fast, down slowly.
    coat.set(strength * (done < 0.2 ? done / 0.2 : Math.max(0, 1 - (done - 0.2) / 0.8)));
    if (done < 1 && object.parent) return true;
    coat();
    return false;
  });
}

function* partsNamed(ids: Iterable<string>): Generator<[FigureHandle, THREE.Object3D]> {
  const wanted = new Set(ids);
  for (const figure of figures.keys()) {
    const found: THREE.Object3D[] = [];
    figure.root.traverse((o) => {
      const id = infoOf(o)?.id;
      // A part written inside another shares its name: the outermost one is the whole.
      if (id !== undefined && wanted.has(id) && infoOf(o.parent ?? o)?.id !== id) found.push(o);
    });
    for (const object of found) yield [figure, object];
  }
}

/** Right or wrong, for a moment. A wrong one also shakes its head. */
export function flash(ids: string[], tone: "right" | "wrong"): void {
  for (const [figure, object] of partsNamed(ids)) {
    light(figure, object, 0.7, tone === "right" ? 1300 : 700, TONES[tone]);
    if (tone === "wrong") move(figure, object, 380, (t) => [Math.sin(t * Math.PI * 5) * 0.05 * (1 - t), 0]);
  }
}

/** A wave of light over the parts that can be tapped, so nobody has to be told. */
export function glint(ids: string[]): void {
  if (calm()) return;
  [...partsNamed(ids)].slice(0, 81).forEach(([figure, object], i) => light(figure, object, 0.4, 560, WHITE, 250 + i * 45));
}

/** Let a part fall `height` down to its place, with two small bounces. */
export function land(ids: string[], height: number): void {
  for (const [figure, object] of partsNamed(ids)) move(figure, object, 260 + 150 * Math.sqrt(height), (t) => [0, height * fall(t)]);
}

/** How high something still is, from 1 to 0: a fall and two bounces, each half as long as the one before. */
export function fall(t: number): number {
  for (const [from, to, high] of [[-0.57, 0.57, 1], [0.57, 0.85, 0.09], [0.85, 1, 0.02]] as const) {
    if (t > to) continue;
    const middle = (from + to) / 2;
    const half = (to - from) / 2;
    return high * (1 - ((t - middle) / half) ** 2);
  }
  return 0;
}

/** Move a part away from its place for a while. `where` gives [x, y] for a time from 0 to 1. */
function move(figure: FigureHandle, object: THREE.Object3D, ms: number, where: (t: number) => [number, number]): void {
  const loop = figures.get(figure);
  if (!loop || calm()) return;
  // Where the renderer wants the part. It may write the position again at any time.
  const home = () => (object.userData.oui3Rest as THREE.Vector3 | undefined) ?? object.position;
  if (!object.userData.oui3Rest) return;
  // The first step waits for the next frame: the renderer is about to measure the scene for its camera,
  // and must find the part in its place.
  let past = 0;
  loop.animate((dt) => {
    past += dt;
    const t = Math.min(1, past / ms);
    const [dx, dy] = t < 1 ? where(t) : [0, 0];
    object.position.copy(home()).add(new THREE.Vector3(dx, dy, 0));
    return t < 1 && object.parent !== null;
  });
}
