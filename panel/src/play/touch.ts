// touch.ts: finds out which 3D part was tapped, and makes parts feel like something you can touch.
//
//   pointer ──▶ aim() shoots a ray into the scene     ──▶ the names of the part it hits ──▶ play.ts
//   play.ts ──▶ flash(), glint(), land(), keepLit()   ──▶ light and movement on the parts
//
// The renderer (vendor/) can tell taps by itself, but only once the voice has stopped, without any sign of
// what can be tapped, and it also "hits" parts that are hidden or cut away. We never edit vendor/, so each
// kind of part is wrapped once: it takes its onClick out before the renderer sees it, and keeps it for us.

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
  parts: { get(id: string): THREE.Object3D | undefined; subscribe(tell: () => void): () => void };
}
interface FigureHandle {
  element: HTMLElement;
  camera: THREE.Camera;
  root: THREE.Object3D;
  /** Something moved or grew: measure the scene again and move the camera so that all of it fits. */
  boundsChanged(): void;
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
  invites(tap: Tap): boolean;
}

/** Points. Dragging turns the model, but a finger is never perfectly still, so less than this was a tap. */
const STILL = 8;
/** Points. A tap this close to a small part still means it. */
const REACH = 10;
/** The camera waits this long after the last move of a slider, so the model doesn't slide away under it. */
const CALM_MS = 350;

/** Every figure on the page now. */
export const figures = new Map<FigureHandle, FrameLoop>();
let host: TouchHost | undefined;

/** Wrap the library's 3D parts and figures, once. */
export function makeTouchable(library: Library): void {
  const { components } = library as unknown as { components: Record<string, { component: AnyComponent }> };
  for (const [name, { component }] of Object.entries(components)) {
    if (component.touchable) continue;
    component.touchable = true;
    if (name === "Figure") wrapFigure(component);
    else if (name === "Label") wrapLabel(component);
    else if (component.kind === "object3d") wrapPart(component);
    if (name === "Flow") roundDots(component);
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

/**
 * A label keeps the name of its part, so a tap on it can count for the part. And it points at the part: the
 * renderer takes the middle of the box around it, which for a bent pipe is thin air.
 */
function wrapLabel(component: AnyComponent): void {
  const create = component.create.bind(component);
  const update = component.update?.bind(component);
  component.create = (ctx, props) => {
    const { parts } = ctx;
    const pointedAt = { get: (id: string) => middleOf(parts.get(id)), subscribe: (tell: () => void) => parts.subscribe(tell) };
    return create(Object.create(ctx, { parts: { value: pointedAt } }), props);
  };
  component.update = (inst, props, ctx, prev) => {
    update?.(inst, props, ctx, prev);
    const { el, targetId } = inst as { el?: HTMLElement; targetId?: unknown };
    if (el && typeof targetId === "string") el.dataset.part = targetId;
  };
}

const spots = new WeakMap<THREE.BufferGeometry, THREE.Object3D>();

/** A spot halfway along a pipe. Any other part is returned as it is. */
function middleOf(part: THREE.Object3D | undefined): THREE.Object3D | undefined {
  const pipe = part?.name === "Tube" ? part.children[0] : undefined;
  const geometry = pipe instanceof THREE.Mesh ? pipe.geometry : undefined;
  if (!pipe || !(geometry instanceof THREE.TubeGeometry)) return part;
  let spot = spots.get(geometry);
  if (!spot) {
    spots.set(geometry, (spot = new THREE.Object3D()));
    spot.position.copy(geometry.parameters.path.getPointAt(0.5));
  }
  if (spot.parent !== pipe) pipe.add(spot);
  return spot;
}

/** The dots of a Flow are square until they are told otherwise. */
function roundDots(component: AnyComponent): void {
  const create = component.create.bind(component);
  component.create = (ctx, props) => {
    const inst = create(ctx, props) as { material: THREE.Material };
    inst.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_particle_fragment>", "$&\nif (length(gl_PointCoord - 0.5) > 0.5) discard;");
    };
    return inst;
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
      steady(inst.handle);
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

  return tapAt(hit.object, figure) ?? null;
}

/** What a tap on this object means: the names around it, and the nearest action. */
function tapAt(start: THREE.Object3D, figure: FigureHandle): (Tap & { object: THREE.Object3D }) | undefined {
  const ids: string[] = [];
  let act: (() => void) | undefined;
  let object: THREE.Object3D | undefined;
  for (let o: THREE.Object3D | null = start; o && o !== figure.root; o = o.parent) {
    const info = infoOf(o);
    if (!info) continue;
    if (!ids.includes(info.id)) ids.push(info.id);
    object ??= o;
    if (info.act && !act) {
      act = info.act;
      object = o; // the part that does something is the one that lights up
    }
  }
  return object && { ids, object, ...(act ? { act } : {}) };
}

/** The part the user meant: the one right there, or one just beside it when only that one does something. */
function aim(figure: FigureHandle, x: number, y: number): ReturnType<typeof pick> {
  const there = pick(figure, x, y);
  if (there && host?.invites(there)) return there;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] as const) {
    const near = pick(figure, x + dx * REACH, y + dy * REACH);
    if (near && host?.invites(near)) return near;
  }
  return there;
}

/** A tap on this part, made without a pointer. */
export function tapOn(id: string): (Tap & { object: THREE.Object3D }) | undefined {
  for (const [figure, object] of partsNamed(id)) return tapAt(object, figure);
  return undefined;
}

// ---- the pointer ----

function watch(figure: FigureHandle): void {
  const { element } = figure;
  let down: { x: number; y: number } | undefined;
  element.addEventListener("pointerdown", (event) => {
    down = event.button === 0 ? { x: event.clientX, y: event.clientY } : undefined;
  });
  element.addEventListener("pointerup", (event) => {
    const start = down;
    down = undefined;
    const at = { x: event.clientX, y: event.clientY };
    if (!start || Math.hypot(at.x - start.x, at.y - start.y) >= STILL) return;
    const label = labelAt(element, at.x, at.y);
    const part = (label ? tapOn(label) : undefined) ?? aim(figure, at.x, at.y);
    if (part && host?.invites(part)) light(figure, part.object, 0.38, 320);
    host?.tap(part ?? { ids: [] }, at);
  });
  element.addEventListener("pointercancel", () => (down = undefined));
  element.addEventListener("pointermove", (event) => {
    if (event.buttons === 0) hover(event.clientX, event.clientY);
  });
  element.addEventListener("pointerleave", () => hover(-1, -1));
}

/** Labels let taps through to the model behind them, so look for one by its place. Gives its part. */
function labelAt(element: HTMLElement, x: number, y: number): string | undefined {
  for (const tag of element.querySelectorAll<HTMLElement>(".oui3-label-tag")) {
    const label = tag.closest<HTMLElement>(".oui3-label");
    const box = tag.getBoundingClientRect();
    if (label && !label.hidden && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return label.dataset.part;
  }
  return undefined;
}

/**
 * The renderer moves the camera whenever the model grows or shrinks. With a slider that is dozens of times a
 * second, and the model seems to stand still while everything else moves. So it does that once, at rest.
 */
function steady(figure: FigureHandle): void {
  const fit = figure.boundsChanged.bind(figure);
  let timer: ReturnType<typeof setTimeout> | undefined;
  figure.boundsChanged = () => {
    clearTimeout(timer);
    if (performance.now() > slidUntil) return fit();
    timer = setTimeout(fit, CALM_MS);
  };
}
let slidUntil = 0;
/** A slider or a switch has just changed the drawing. */
export function valuesChanged(): void {
  slidUntil = performance.now() + CALM_MS;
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
    let object: THREE.Object3D | undefined;
    let over: FigureHandle | undefined;
    for (const figure of figures.keys()) {
      const box = figure.element.getBoundingClientRect();
      if (at.x < box.left || at.x > box.right || at.y < box.top || at.y > box.bottom) continue;
      over = figure;
      const part = pick(figure, at.x, at.y);
      if (part && host?.invites(part)) object = part.object;
      figure.element.style.cursor = object ? "pointer" : "";
    }
    if (object === hovered?.object) return;
    hovered?.off();
    hovered = object && over ? { object, off: shine(over, object, 0.16) } : undefined;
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

function* partsNamed(...ids: string[]): Generator<[FigureHandle, THREE.Object3D]> {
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
export function flash(id: string, tone: "right" | "wrong"): void {
  for (const [figure, object] of partsNamed(id)) {
    light(figure, object, 0.7, tone === "right" ? 1300 : 700, TONES[tone]);
    if (tone === "wrong") move(figure, object, 380, (t) => [Math.sin(t * Math.PI * 5) * 0.05 * (1 - t), 0]);
  }
}

let lit: (() => void)[] = [];
/** Keep this part lit, so it is clear what "this" means. Or none. */
export function keepLit(id: string | null): void {
  lit.splice(0).forEach((off) => off());
  if (id !== null) lit = [...partsNamed(id)].map(([figure, object]) => shine(figure, object, 0.3));
}

/** A wave of light over the parts that can be tapped, so nobody has to be told. */
export function glint(ids: string[]): void {
  if (calm()) return;
  [...partsNamed(...ids)].forEach(([figure, object], i) => light(figure, object, 0.4, 560, WHITE, 250 + i * 45));
}

/** Let a part fall `height` down to its place, with two small bounces. */
export function land(id: string, height: number): void {
  for (const [figure, object] of partsNamed(id)) move(figure, object, 260 + 150 * Math.sqrt(height), (t) => [0, height * fall(t)]);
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
  if (!object.userData.oui3Rest) return;
  const home = () => {
    const { oui3Rest, oui3Offset } = object.userData as { oui3Rest: THREE.Vector3; oui3Offset?: THREE.Vector3 };
    return oui3Offset ? oui3Rest.clone().add(oui3Offset) : oui3Rest;
  };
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
