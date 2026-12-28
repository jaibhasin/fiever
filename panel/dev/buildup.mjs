// buildup.mjs: films saved answers while they build up (dev/buildup.html) and counts what isn't smooth.
//   node dev/serve.mjs &   then   node dev/buildup.mjs [out-folder] [reply ...]
//   FILM=1 also saves an mp4 of each (needs ffmpeg).
//   A reply can be two answers after each other: cards-news,cards-weather
// Needs Playwright. CHROMIUM may name the browser program to use, PORT the server's port.
//
// Every frame it looks at each part on the screen (a card, a number box, a table ...) and notes:
//   jump    a part people can already see is somewhere else in the next frame, more than 6 px away
//   squeeze a part people can already see changes its width by more than 6 px in one frame
//   pop     a part goes from nothing to fully there in one frame
//   cut     a part that is there is partly outside its window, by more than 6 px
//   flash   a part loses most of its strength in one frame, and vanish: it is gone in one frame
//   restyle a part gets other colours, letters or shadows in one frame
//   lonely  a window has its close button, but nothing in it
// It ends with an error when it found any, so it can be used as a check. With `stall` a jump says nothing.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const [out = "buildup", ...asked] = process.argv.slice(2);
const replies = asked.length ? asked : ["cards-news", "case-trip-0", "live-starbucks", "cards-table", "cards-places", "case-compare-0", "case-howto-0", "cards-news,cards-weather", "case-chat-0"];
const film = !!process.env.FILM;
/** What buildup.ts can be told, such as OPTIONS="writes=80&width=1280&height=800&corners=low&dark=1&stop=3000". */
const options = new URLSearchParams(process.env.OPTIONS ?? "");
/** `stall=12`: every so many frames one takes 130 ms, as on a busy Mac. */
const stall = Number(options.get("stall") ?? 0);
const FPS = 60;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const all = await Promise.all(replies.map(play));
writeFileSync(`${out}/all.json`, JSON.stringify(all, null, 1));
await browser.close();

/**
 * Plays one reply with a pretend clock that goes on by one frame at a time, however long the drawing of a
 * frame takes. So every run gives the same frames, and a slow computer doesn't look like a jump.
 */
async function play(reply) {
  const page = await browser.newPage({ colorScheme: options.get("dark") ? "dark" : "light", viewport: { width: Number(options.get("width") ?? 1470), height: Number(options.get("height") ?? 956) }, deviceScaleFactor: Number(process.env.SCALE ?? 1) });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(pretendClock);
  await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5211}/buildup.html?wait&replies=${reply}&${options}`);
  await page.waitForFunction(() => window.__go, null, { timeout: 60_000 });
  await page.evaluate(watchParts);
  await page.evaluate(() => window.__go());

  const name = reply.replace(/,/g, "+");
  const folder = `${out}/${name}.frames`;
  if (film) mkdirSync(folder, { recursive: true });
  let last = false;
  for (let i = 0; i < 60 * FPS && !last; i++) {
    last = await page.evaluate(async (ms) => {
      window.__clock.tick(ms);
      // Let the browser lay the page out, so that what waits for a new size hears of it.
      await new Promise((go) => window.__clock.realFrame(go));
      window.__watch.look();
      return window.__buildup.finished;
    }, stall && i % stall === 0 ? 130 : 1000 / FPS);
    if (film) writeFileSync(`${folder}/${String(i).padStart(5, "0")}.jpg`, await page.screenshot({ type: "jpeg", quality: 93 }));
  }
  const seen = await page.evaluate(() => ({ ...window.__watch.result(), spoken: window.__buildup.spoken }));
  await page.close();
  if (film) {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", `${folder}/%05d.jpg`, "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", `${out}/${name}.mp4`]);
    rmSync(folder, { recursive: true });
  }
  writeFileSync(`${out}/${name}.json`, JSON.stringify(seen, null, 1));
  const found = {};
  for (const { kind } of seen.events) found[kind] = (found[kind] ?? 0) + 1;
  const row = { reply: name, first: seen.first, ...found, ...(errors.length ? { errors } : {}) };
  console.log(JSON.stringify(row));
  if (seen.events.length || errors.length) process.exitCode = 1;
  return row;
}

/** Runs in the page: looks at every part, and at everything in it, every frame. */
function watchParts() {
  const CARDS = ".fv-card, .fv-tile, .oui3-card, .oui3-metric, .oui3-table-wrap, .oui3-paper, .oui3-figure, .oui3-tabs, .oui3-form, .oui3-photo, .oui3-note";
  const opacityOfBox = (box) => Number(getComputedStyle(box).opacity);
  /** What has words or a picture of its own. A sketch draws itself line by line. */
  const isLeaf = (el) => !el.closest("svg") && (el.tagName === "IMG" || [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
  const LOOK = ["fontSize", "color", "backgroundColor", "backgroundImage", "borderTopWidth", "boxShadow"];
  const last = new Map();
  const names = new WeakMap();
  const events = [];
  let count = 0;
  let first = null;
  const look = () => {
    const now = Math.round(performance.now());
    const seen = new Set();
    for (const frame of document.querySelectorAll(".window iframe")) {
      const box = frame.parentElement;
      if (getComputedStyle(box).display === "none") continue;
      const w = box.getBoundingClientRect();
      const view = frame.contentWindow;
      const faint = new Map();
      const opacityOf = (el) => {
        if (!el || el === frame.contentDocument) return opacityOfBox(box);
        if (!faint.has(el)) faint.set(el, Number(view.getComputedStyle(el).opacity) * opacityOf(el.parentElement));
        return faint.get(el);
      };
      for (const el of frame.contentDocument.querySelectorAll("#stage .openui-three-root *")) {
        const isCard = el.matches(CARDS);
        // A scene moves on purpose, and what only VoiceOver reads can't be seen to pop.
        if ((!isCard && !isLeaf(el)) || el.closest(".oui3-figure-viewport, .fv-unseen")) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || view.getComputedStyle(el).visibility === "hidden") continue;
        const style = view.getComputedStyle(el);
        const is = {
          x: w.left + r.left, y: w.top + r.top, w: r.width, h: r.height, opacity: opacityOf(el), step: 0, wide: 0, inTab: !!el.closest(".oui3-tab-panel"),
          cut: Math.max(0, w.top + r.bottom - w.bottom, w.left + r.right - w.right), scrolls: frame.contentDocument.querySelector(".openui-three-root").scrollHeight > view.innerHeight + 1,
          look: LOOK.map((key) => style[key]).join("|"), animated: el.getAnimations().length > 0,
        };
        if (!names.has(el)) names.set(el, `${(isCard ? el.className.match(/(fv|oui3)-(?!card |new|tile|grid)[\w-]+/)?.[0] : null) ?? (el.className || el.tagName.toLowerCase())}#${++count}`);
        const name = names.get(el);
        const note = (kind, by) => events.push({ t: now, kind, part: name, by: typeof by === "number" ? Math.round(by) : by });
        seen.add(el);
        const was = last.get(el);
        if (first === null && isCard && is.opacity > 0.05 && window.__buildup.spoken.length) first = Math.round(now - window.__buildup.spoken.findLast((s) => s <= now));
        if (!was) {
          // Only the outermost new card pops: what is inside comes with it.
          const outer = el.parentElement.closest(CARDS);
          // And one that takes the place of the same thing, built anew, can't be seen to change.
          const same = [...last].some(([old, was]) => !old.isConnected && old.className === el.className && Math.hypot(was.x - is.x, was.y - is.y) < 2);
          if (is.opacity > 0.6 && !(outer && !last.has(outer)) && !same) note("pop", is.opacity * 100);
        } else if (was.opacity > 0.3) {
          is.step = Math.hypot(is.x - was.x, is.y - was.y);
          is.wide = Math.abs(is.w - was.w);
          // One big step with stillness before and after is a jump. Many that get smaller are a movement.
          // Scrolling is left out: it goes by the browser's own clock, not by ours.
          if (!is.scrolls && was.step > 4 && was.before < was.step * 0.35 && is.step < was.step * 0.35) note("jump", was.step);
          is.before = was.step;
          if (is.opacity > 0.3 && is.wide > 6 && isCard) note("squeeze", is.w - was.w);
          if (was.opacity - is.opacity > 0.5) note("flash", (was.opacity - is.opacity) * 100);
          if (is.opacity > 0.3 && is.look !== was.look && !is.animated && !was.animated && !el.matches(":hover")) note("restyle", LOOK.filter((_, i) => is.look.split("|")[i] !== was.look.split("|")[i]).join(" "));
        }
        is.before ??= 0;
        if (isCard && is.opacity > 0.3 && is.cut > 6 && !is.scrolls && !(was?.cut > 6)) note("cut", is.cut);
        last.set(el, is);
      }
      // A close button with nothing to close.
      const empty = ![...seen].some((el) => el.ownerDocument === frame.contentDocument) && opacityOfBox(box) > 0.3;
      if (empty && !box.lonely) events.push({ t: now, kind: "lonely", part: "close button", by: 1 });
      box.lonely = empty;
    }
    for (const [el, was] of last) {
      if (seen.has(el)) continue;
      const doc = el.ownerDocument;
      const open = doc.defaultView && getComputedStyle(doc.defaultView.frameElement.parentElement).display !== "none";
      // Gone in one frame, with nothing fading out in its place. Another tab is what the user asked for.
      const covered = [...document.querySelectorAll("#screen > iframe")].some((old) => old.style.display === "block");
      if (open && was.opacity > 0.6 && el.matches(CARDS) && !covered && !was.inTab) events.push({ t: now, kind: "vanish", part: names.get(el), by: 100 });
      last.delete(el);
    }
  };
  window.__watch = { look, result: () => ({ events, first }) };
}

/**
 * Runs in the page and in every widget's page before their own scripts: one clock for all of them, moved by
 * hand. Timers, frames and animations go by it.
 */
function pretendClock() {
  const realFrame = window.requestAnimationFrame.bind(window);
  if (window === window.top) {
    let now = 1000;
    let nextId = 1;
    const timers = new Map();
    let frames = new Map();
    const windows = [window];
    const animations = () => windows.flatMap((w) => { try { return w.document.getAnimations(); } catch { return []; } });
    window.__clock = {
      realFrame,
      windows,
      now: () => now,
      later(fn, ms = 0, every = 0) { timers.set(nextId, { at: now + Math.max(0, ms || 0), fn, every }); return nextId++; },
      never(id) { timers.delete(id); },
      frame(fn) { frames.set(nextId, fn); return nextId++; },
      noFrame(id) { frames.delete(id); },
      tick(ms) {
        const end = now + ms;
        for (;;) {
          const [id, due] = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0] ?? [];
          if (!due) break;
          now = Math.max(now, due.at);
          if (due.every) due.at = now + due.every; else timers.delete(id);
          due.fn();
        }
        now = end;
        const run = frames;
        frames = new Map();
        for (const fn of run.values()) fn(now);
        for (const a of animations()) {
          if (a.held) continue;
          if (a.began === undefined) { a.began = now; a.realPause(); }
          const at = now - a.began;
          const { endTime } = a.effect.getComputedTiming();
          if (at >= endTime) a.finish(); else a.currentTime = at;
        }
      },
    };
  }
  const clock = window.top.__clock;
  clock.windows.push(window);
  const { pause, play } = Animation.prototype;
  Animation.prototype.realPause = pause;
  Animation.prototype.pause = function () { this.held = true; pause.call(this); };
  Animation.prototype.play = function () { this.held = false; play.call(this); };
  performance.now = clock.now;
  Date.now = () => 1_700_000_000_000 + clock.now();
  window.setTimeout = (fn, ms, ...args) => clock.later(() => fn(...args), ms);
  window.setInterval = (fn, ms, ...args) => clock.later(() => fn(...args), ms, ms || 1);
  window.clearTimeout = window.clearInterval = (id) => clock.never(id);
  window.requestAnimationFrame = (fn) => clock.frame(fn);
  window.cancelAnimationFrame = (id) => clock.noFrame(id);
}
