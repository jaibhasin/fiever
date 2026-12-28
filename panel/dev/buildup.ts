// buildup.ts: plays saved answers at the speed of a real one on a pretend Mac screen, with each widget
// window behaving as the app's does, so the way an answer BUILDS UP can be watched and measured.
// Development only; dev/buildup.mjs drives it, films it and counts the jumps.
//   /buildup.html?replies=case-trip-0            one answer
//   /buildup.html?replies=cards-news,cards-weather   the second answer replaces the first
// The windows follow app/Sources/Fiever/DrawingPanel.swift and FieverCore/WidgetLayout.swift. What this
// can't show is macOS itself: a real web view draws a moment after its window has changed size.

import { parseReply, speakingSeconds } from "./replies.ts";

const params = new URLSearchParams(location.search);
const option = (name: string, otherwise: number) => Number(params.get(name) ?? otherwise);

const SCREEN = { width: option("width", 1470), height: option("height", 956) };
const MENU = 33;
const MARGIN = 20;
const GAP = 16;
const FIRST_HEIGHT = 220;
const MIN_HEIGHT = 110;
/** The part of the screen widgets may use, from the top left. */
const room = { x: MARGIN, y: MENU + MARGIN, width: SCREEN.width - MARGIN * 2, height: SCREEN.height - MENU - MARGIN * 2 };
const STANDALONE = new Set(["Card", "Paper", "Figure", "Weather", "Tabs", "Day", "Map"]);

/** How fast the AI writes, in characters a second (about 150 tokens). */
const WRITES = option("writes", 600);
/** From a finished sentence to its first sound. */
const VOICE_WAIT = 400;
/** A picture arrives this long after its card was written. */
const PHOTO_WAIT = 900;
/** One message between the page and the app. */
const HOP = 8;

const replies = (params.get("replies") ?? "cards-news").split(",");
const screen = document.getElementById("screen")!;
Object.assign(screen.style, { width: `${SCREEN.width}px`, height: `${SCREEN.height}px` });

interface Status {
  finished: boolean;
  errors: string[];
  /** When each sentence started, in ms on the page's clock. */
  spoken: number[];
}
const status: Status = { finished: false, errors: [], spoken: [] };
(window as unknown as { __buildup: Status }).__buildup = status;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cardWidth = (compact: boolean) => clamp(SCREEN.width * 0.32, 540, 720) * (compact ? 0.82 : 1);
const figure = { width: clamp(SCREEN.width * 0.38, 660, 900), height: clamp((SCREEN.height - MENU) * 0.56, 520, 760) };
/** `?corners=low` puts the widgets at the bottom, as when the user points at something in the upper half. */
const low = params.get("corners") === "low";

type Corner = "topRight" | "topLeft" | "bottomRight" | "bottomLeft";
type Place = { corner: Corner } | { column: number };

// ---------- one widget window ----------

class Widget {
  readonly frame = document.createElement("iframe");
  private readonly box = document.createElement("div");
  private readonly close = document.createElement("div");
  /** A picture of the old drawing, right behind it while the new one takes its place (OldDrawing.swift). */
  private readonly old = document.createElement("iframe");
  private place: Place = { corner: "topRight" };
  private compact = false;
  /** The old drawing is still up. The window moves only when the new one takes its place. */
  private holdsOld = false;
  private rest = { x: 0, y: 0, width: 540, height: FIRST_HEIGHT };
  private opened = false;
  private isUnseen = false;
  private lone = false;
  private firstLine: number | undefined;
  private glide = 0;
  spokenLine = -1;

  async load() {
    this.box.className = "window";
    this.close.className = "close";
    this.close.textContent = "✕";
    this.frame.src = "/drawing.html";
    this.box.append(this.frame, this.close);
    this.old.style.display = "none";
    screen.append(this.old, this.box);
    await new Promise((r) => (this.frame.onload = r));
    const page = this.frame.contentWindow as unknown as Record<string, unknown>;
    page.webkit = { messageHandlers: { fiever: { postMessage: (m: unknown) => setTimeout(() => this.hear(m), HOP) } } };
    (this.frame.contentWindow as Window).addEventListener("error", (e) => status.errors.push(String((e as ErrorEvent).message)));
    this.apply();
  }
  private get isVisible() { return this.box.style.display === "block"; }
  private call(name: string, ...args: unknown[]) {
    setTimeout(() => (this.frame.contentWindow as Window & { fiever: Record<string, (...a: unknown[]) => void> }).fiever[name]!(...args), HOP);
  }

  // ---- what the answer does ----

  /** A new drawing is coming to this window. */
  prepare(place: Place, compact: boolean) {
    this.place = place;
    this.compact = compact;
    this.holdsOld = this.isVisible;
    if (this.holdsOld) return; // it moves when the new drawing takes over from the old one
    this.lone = false;
    this.rest = this.target({ width: cardWidth(compact), height: FIRST_HEIGHT });
    this.apply();
  }
  setCompact(compact: boolean) {
    if (!this.opened) this.compact = compact;
  }
  start() {
    this.firstLine = undefined;
    this.spokenLine = -1;
    this.opened = false;
    this.call("start");
  }
  draw(line: number, code: string, opens = true) {
    if (code.startsWith("root")) {
      if (!this.isVisible) this.call("forget");
      else if (!this.opened && !this.lone) this.takePicture();
    }
    if (opens) this.firstLine = Math.min(this.firstLine ?? line, line);
    this.open();
    this.call("draw", line, code);
  }
  reveal(line: number, seconds: number) {
    this.spokenLine = Math.max(this.spokenLine, line);
    this.open();
    this.call("lineStarted", line, seconds);
  }
  photo(number: number, url: string) { this.call("photo", number, url); }
  finish() { this.call("finish"); }
  hide() { this.box.style.display = "none"; }

  private open() {
    if (this.opened || this.firstLine === undefined || this.firstLine > this.spokenLine) return;
    this.opened = true;
    if (this.isVisible) {
      const { x, y, width, height } = this.rest;
      Object.assign(this.old.style, { display: "block", left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
    } else {
      this.beUnseen();
    }
    this.box.style.display = "block";
  }
  private takePicture() {
    const page = this.frame.contentDocument!.documentElement.innerHTML;
    this.old.contentDocument!.documentElement.innerHTML = page.replace(/<script[\s\S]*?<\/script>/g, "");
  }
  private beUnseen() {
    this.isUnseen = true;
    this.box.style.opacity = "0.01";
  }
  private showOnceDrawn() {
    if (!this.isUnseen) return;
    this.isUnseen = false;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.box.style.opacity = "1";
      this.box.animate([{ opacity: 0.01 }, { opacity: 1 }], { duration: 150 });
    }));
  }

  // ---- where it stands, and how it gets there ----

  private target(size: { width: number; height: number }) {
    const { width } = size;
    const height = Math.min(size.height, room.height);
    if ("column" in this.place) return { x: Math.max(room.x, room.x + room.width - width - this.place.column * (width + GAP)), y: room.y, width, height };
    return {
      x: this.place.corner.endsWith("Right") ? room.x + room.width - width : room.x,
      y: this.place.corner.startsWith("top") ? room.y : room.y + room.height - height,
      width, height,
    };
  }

  /** The page says how tall it wants to be. */
  private hear(message: unknown) {
    const resize = (message as { resize?: { height: number; loneFigure: boolean; fresh: boolean } })?.resize;
    if (!resize) return;
    this.lone = resize.loneFigure;
    if (resize.fresh) this.holdsOld = false;
    const was = this.rest;
    const width = this.holdsOld ? was.width : cardWidth(this.compact);
    const to = this.target(this.lone ? figure : { width, height: Math.max(MIN_HEIGHT, Math.ceil(resize.height)) });
    const sharesSide = to.x === was.x && to.width === was.width && (to.y === was.y || to.y + to.height === was.y + was.height);
    if (resize.fresh && !sharesSide) this.beUnseen();
    cancelAnimationFrame(this.glide);
    this.rest = to;
    this.apply();
    if (!this.isUnseen && was.y !== to.y) this.glideFrom(was.y - to.y);
    if (resize.fresh) {
      const going = this.old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "ease-out" });
      going.onfinish = () => (this.old.style.display = "none");
    }
    this.showOnceDrawn();
  }
  /** Room is added below at once, which nobody can see. Then the window eases up to where it belongs. */
  private glideFrom(offset: number) {
    const began = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - began) / 380);
      this.box.style.top = `${this.rest.y + offset * Math.pow(1 - t, 3)}px`;
      if (t < 1) this.glide = requestAnimationFrame(step);
    };
    step();
  }
  private apply() {
    const { x, y, width, height } = this.rest;
    Object.assign(this.box.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
    // The page is always as tall as the screen allows, and the window shows part of it.
    Object.assign(this.frame.style, { width: `${width}px`, height: `${this.lone ? height : room.height}px` });
  }
}

// ---------- which part goes to which window (WidgetSplitter) ----------

const STATEMENT = /^\$?(\w+)\s*=\s*([A-Z]\w*)\(/;

class Desk {
  widgets = [new Widget(), new Widget(), new Widget(), new Widget()];
  private open = new Set<number>();
  private ids: string[] = [];
  private groups: string[][] = [];
  private splitting = false;
  private root = "";
  private statements: string[] = [];
  private revealed: [number, number][] = [];
  private photos: [number, string][] = [];

  begin() {
    this.revealed = [];
    this.photos = [];
    for (const slot of this.open) this.widgets[slot]!.start();
  }
  private placeOf(slot: number): Place {
    if (this.ids.length > 4) return { column: this.groups.length - 1 - slot };
    const all: Corner[] = low ? ["bottomRight", "bottomLeft", "topRight", "topLeft"] : ["topRight", "topLeft", "bottomRight", "bottomLeft"];
    const key = (c: Corner) => (c.startsWith("top") ? 0 : 2) + (c.endsWith("Left") ? 0 : 1);
    return { corner: all.slice(0, Math.max(this.groups.length, 1)).sort((a, b) => key(a) - key(b))[slot]! };
  }
  private openSlot(slot: number, root: string, replay: string[]) {
    const w = this.widgets[slot]!;
    this.open.add(slot);
    w.prepare(this.placeOf(slot), this.groups.length > 1);
    w.start();
    w.draw(0, root, false);
    for (const s of replay) w.draw(0, s, false);
    for (const p of this.photos) w.photo(...p);
    for (const r of this.revealed) w.reveal(...r);
  }
  private closeExtra() {
    for (const slot of [...this.open]) if (slot !== 0) { this.widgets[slot]!.hide(); this.open.delete(slot); }
  }
  private send(line: number, code: string) {
    if (this.open.size === 0) {
      const w = this.widgets[0]!;
      this.open.add(0);
      w.prepare(this.placeOf(0), false);
      w.start();
    }
    for (const slot of [...this.open].sort()) {
      const w = this.widgets[slot]!;
      w.draw(line, code);
      for (const r of this.revealed) if (r[0] > w.spokenLine) w.reveal(...r);
    }
  }
  draw(line: number, code: string) {
    if (/^root\s*=/.test(code)) {
      if (this.open.size > 1) this.closeExtra();
      this.statements = [];
      this.root = code;
      this.ids = /^root\s*=\s*Stack\(\s*\[([\w\s,]+)\]\s*\)$/.exec(code)?.[1]?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
      this.splitting = this.ids.length >= 2 && this.ids.length <= 12;
      if (this.splitting) {
        this.groups = groupsOf(this.ids);
        this.open = new Set();
      } else {
        this.groups = [];
        this.send(line, code);
      }
      return this.widths();
    }
    const [, name, type] = STATEMENT.exec(code) ?? [];
    const slot = this.splitting && name ? this.groups.findIndex((g) => g.includes(name)) : -1;
    if (slot >= 0 && !STANDALONE.has(type!)) {
      // A loose part: everything goes into one window after all.
      if (this.open.size > 1) this.closeExtra();
      this.splitting = false;
      this.ids = [];
      this.groups = [];
      if (this.open.has(0)) this.send(line, this.root);
      else this.openSlot(0, this.root, this.statements);
      this.statements.push(code);
      this.send(line, code);
      return this.widths();
    }
    if (slot >= 0 && !this.open.has(slot)) {
      this.openSlot(slot, `root = Stack([${this.groups[slot]!.join(", ")}])`, this.statements);
    }
    this.statements.push(code);
    if (this.open.size || !this.splitting) this.send(line, code);
    this.widths();
  }
  private widths() {
    for (const slot of this.open) this.widgets[slot]!.setCompact(this.groups.length > 1);
  }
  reveal(line: number, seconds: number) {
    this.revealed.push([line, seconds]);
    for (const slot of this.open) this.widgets[slot]!.reveal(line, seconds);
  }
  photo(number: number, url: string) {
    this.photos.push([number, url]);
    for (const slot of this.open) this.widgets[slot]!.photo(number, url);
  }
  finish() { for (const slot of this.open) this.widgets[slot]!.finish(); }
  close() { this.widgets[0]!.hide(); this.open.delete(0); }
  click(selector: string) { this.widgets[0]!.frame.contentDocument!.querySelector<HTMLElement>(selector)?.click(); }
}

function groupsOf(ids: string[]): string[][] {
  if (ids.length <= 4) return ids.map((id) => [id]);
  const columns = Math.min(4, Math.ceil(ids.length / 3));
  const groups: string[][] = [];
  let start = 0;
  for (let c = 0; c < columns; c++) {
    const size = Math.ceil((ids.length - start) / (columns - c));
    groups.push(ids.slice(start, start + size));
    start += size;
  }
  return groups;
}

// ---------- the answer, as it streams in ----------

/** A made-up picture, soft enough to look like a photo. */
function picture(kind: string, wide: boolean): string {
  const canvas = document.createElement("canvas");
  canvas.width = wide ? 1392 : 480;
  canvas.height = wide ? 600 : 330;
  const c = canvas.getContext("2d")!;
  const looks: Record<string, string[]> = {
    blue: ["#20324f", "#5d8fc7", "#cfe4f7"], green: ["#1f3d2d", "#5d9c77", "#dff0d4"], brown: ["#4a2c1c", "#b9794f", "#f5d9b3"], map: ["#e6ebdd", "#cfe3f2", "#ffffff"],
  };
  const [dark, mid, light] = looks[kind] ?? looks.blue!;
  const sky = c.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, mid!);
  sky.addColorStop(1, light!);
  c.fillStyle = kind === "map" ? dark! : sky;
  c.fillRect(0, 0, canvas.width, canvas.height);
  if (kind === "map") {
    c.fillStyle = mid!;
    c.fillRect(0, canvas.height * 0.55, canvas.width, canvas.height * 0.12);
    c.strokeStyle = light!;
    c.lineWidth = 16;
    for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo((canvas.width / 8) * i, 0); c.lineTo((canvas.width / 8) * i + 60, canvas.height); c.stroke(); }
    for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(0, (canvas.height / 4) * i); c.lineTo(canvas.width, (canvas.height / 4) * i - 40); c.stroke(); }
    c.fillStyle = "#e5484d";
    for (const [x, y] of [[0.3, 0.3], [0.55, 0.45], [0.78, 0.72]] as const) { c.beginPath(); c.arc(canvas.width * x, canvas.height * y, 20, 0, 7); c.fill(); }
  } else {
    c.fillStyle = dark!;
    for (const [x, h] of [[0, 0.5], [0.3, 0.7], [0.62, 0.42]] as const) { c.beginPath(); c.moveTo(canvas.width * (x - 0.2), canvas.height); c.lineTo(canvas.width * (x + 0.2), canvas.height * (1 - h)); c.lineTo(canvas.width * (x + 0.6), canvas.height); c.fill(); }
  }
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** What the AI itself types: it writes `Show(3)`, and the helper turns that into the full card. */
const typed = (code: string) => Math.min(code.length, /\b(News|Place|Video|Weather|Map)\(/.test(code) ? 24 * (code.match(/\b(News|Place|Video|Weather|Map)\(/g)?.length ?? 1) : code.length);

async function play(desk: Desk, name: string): Promise<void> {
  const text = await (await fetch(`/replies/${name}.txt`)).text();
  const rows = text.split("\n").filter((r) => !r.trim().startsWith("@"));
  const photos = [...text.matchAll(/^@photo (\d+) (\S+)$/gm)].map((m) => ({ number: Number(m[1]), kind: m[2]! }));
  const lines = parseReply(rows.join("\n"));
  desk.begin();
  let written = 0; // when the AI has written this far, in ms
  let voice = 0; // when the voice is free
  const jobs: Promise<void>[] = [];
  let stopped = false;
  const at = (ms: number, run: () => void) => jobs.push(sleep(ms).then(() => { if (!stopped) run(); }));
  lines.forEach((l, i) => {
    written += (l.say.length / WRITES) * 1000;
    const start = Math.max(voice, written + VOICE_WAIT);
    const seconds = Number(params.get("sentence")) || speakingSeconds(l.say);
    voice = start + seconds * 1000 + 80;
    at(start, () => {
      status.spoken.push(performance.now());
      desk.reveal(i, seconds);
    });
    for (const code of l.draws) {
      written += (typed(code) / WRITES) * 1000;
      at(written, () => desk.draw(i, code));
      for (const p of photos) {
        if (!new RegExp(`\\b(Map|News|Video|Place)\\(${p.number}\\b|place: ${p.number}\\b`).test(code)) continue;
        const url = p.kind.startsWith("data:") ? p.kind : picture(p.kind, p.kind === "map");
        at(written + PHOTO_WAIT * (0.8 + (p.number % 3) * 0.3), () => desk.photo(p.number, url));
      }
    }
  });
  // `?stop=3000`: the user interrupts after so many milliseconds. `?close=3000`: they close a widget.
  const stop = option("stop", 0);
  at(stop || voice + 200, () => { stopped = !!stop; desk.finish(); });
  if (params.has("close")) at(option("close", 0), () => desk.close());
  // `@click .selector`: what the user presses once the answer is over.
  [...text.matchAll(/^@click (.+)$/gm)].forEach((m, i) => at(voice + 1200 + i * 900, () => desk.click(m[1]!)));
  await Promise.all(jobs);
}

const desk = new Desk();
await Promise.all(desk.widgets.map((w) => w.load()));
// Wait for the camera (dev/buildup.mjs), or start by itself when a person is watching.
await new Promise<void>((go) => {
  (window as unknown as { __go: () => void }).__go = go;
  if (!params.has("wait")) setTimeout(go, 500);
});
for (const name of replies) {
  await play(desk, name);
  await sleep(1200);
}
status.finished = true;
export {};
