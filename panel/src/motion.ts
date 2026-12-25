// motion.ts: makes the page change smoothly while an answer is still arriving.
// Fits in: src/main.ts wraps everything that changes the page in `motion.change(...)`. We look where every
// part is before the change, let it happen, look again, and then play the difference:
//
//   a new part              fades in and rises a little into its place
//   a part that moved       slides there from where it was
//   a part that got taller  grows, and what is below it moves along
//   the old drawing         fades out while the new one comes in
//   a photo that came late  its card makes room for it softly
//
// The page also tells the Mac app how tall it wants its window. Room that is added can't be seen, because
// the window is see-through, so more room is asked for BEFORE anything moves into it, and room is only given
// back once everything has come to rest. Nothing here delays an answer: a part is on the page the moment it
// is due, and only then starts to fade in.

/** Every part that stands on its own: what is in a stack, a card or a tab. The stacks themselves are invisible. */
const PARTS = [".oui3-stack > *", ".oui3-card-body > *", ".oui3-tab-panel > *", ".openui-three-root > .oui3-card"].join(", ");
const NOT_PARTS = ".oui3-stack, .fv-soon";

/** Quick at first, then calm: the part is nearly there after a third of the time. */
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const ENTER_MS = 420;
const MOVE_MS = 380;
const LEAVE_MS = 200;
/** Parts that come together follow each other this closely, up to a limit. */
const STAGGER_MS = 45;
const MOST_STAGGER_MS = 180;
const RISE = 10;
/** Changes smaller than this can't be seen. */
const SMALL = 1;
/** A figure waits at most this long for its window to get the right size. */
const FIGURE_WAIT_MS = 160;

export interface MotionOptions {
  /** The page wants to be this tall. `fresh`: a new drawing has just taken the old one's place. */
  size(height: number, fresh: boolean): void;
  /** Is a 3D figure all there is? Then it fills the window, whatever its height. */
  isLoneFigure(): boolean;
}

export interface Motion {
  /** Do something that changes the page, and let the difference play smoothly. */
  change(update: () => void): void;
  /**
   * The old drawing is about to be removed. It fades out where it is, unless `moves`: then its window goes
   * to another place (or was closed), and a fading copy would show up where the old drawing never was.
   */
  leave(moves: boolean): void;
  /** Put a photo on a card that is already on the page. `load` starts reading it, `show` puts it in. */
  latePhoto(card: HTMLElement, image: HTMLImageElement, load: () => void, show: () => void): void;
}

export function createMotion(stage: HTMLElement, options: MotionOptions): Motion {
  /** Parts that are growing now. Their real height is hidden behind the animation. */
  const growing = new Map<HTMLElement, Animation>();
  let fresh = false;
  let told = -1; // the height the app was last told
  let giveBack: ReturnType<typeof setTimeout> | undefined;

  const canAnimate = () => typeof stage.animate === "function";
  const isCalm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const parts = () => [...stage.querySelectorAll<HTMLElement>(PARTS)].filter((part) => !part.matches(NOT_PARTS));
  /** The 3D picture is one canvas over the page, which doesn't follow a part that slides or grows. */
  const holds3D = (part: HTMLElement) => part.matches(".oui3-figure") || part.querySelector(".oui3-figure") !== null;

  // ---------- how tall the window should be ----------

  /** The height of the drawing itself. The page is always taller, so its own height says nothing. */
  function height(): number {
    const root = stage.querySelector<HTMLElement>(".openui-three-root");
    if (!root || root.childElementCount === 0) return 0;
    let bottom = 0;
    for (const child of root.children) if (child instanceof HTMLElement) bottom = Math.max(bottom, child.offsetTop + child.offsetHeight);
    return bottom === 0 ? 0 : Math.ceil(bottom + (parseFloat(getComputedStyle(root).paddingBottom) || 0));
  }

  function tellSize(): void {
    if (growing.size > 0) return; // it was told when the growing began
    const lone = options.isLoneFigure();
    const wanted = height();
    if (!lone && (wanted <= 0 || parts().length === 0)) return;
    clearTimeout(giveBack);
    if (lone || fresh || wanted >= told || !canAnimate()) {
      told = wanted;
      options.size(wanted, fresh);
      fresh = false;
      return;
    }
    // Less room than before: only once nothing moves in it any more.
    giveBack = setTimeout(() => {
      told = -1;
      tellSize();
    }, MOVE_MS + 40);
  }

  // ---------- the movements ----------

  function enter(part: HTMLElement, index: number): void {
    const delay = Math.min(index * STAGGER_MS, MOST_STAGGER_MS);
    const still = isCalm() || holds3D(part);
    const from = still ? { opacity: 0 } : { opacity: 0, transform: `translateY(${RISE}px)` };
    const to = still ? { opacity: 1 } : { opacity: 1, transform: "none" };
    const coming = part.animate([from, to], { duration: ENTER_MS, delay, easing: EASE, fill: "backwards" });
    if (!options.isLoneFigure()) return;
    // Its window still has the size of a card. Stay unseen until it has the figure's.
    coming.pause();
    const go = () => {
      window.removeEventListener("resize", ready);
      clearTimeout(late);
      if (coming.playState === "paused") coming.play();
    };
    const ready = () => requestAnimationFrame(go);
    window.addEventListener("resize", ready);
    const late = setTimeout(go, FIGURE_WAIT_MS);
  }

  function grow(part: HTMLElement, from: number, to: number): void {
    const animation = part.animate(
      [{ height: `${from}px`, minHeight: "0", overflow: "clip" }, { height: `${to}px`, minHeight: "0", overflow: "clip" }],
      { duration: MOVE_MS, easing: EASE },
    );
    growing.set(part, animation);
    animation.onfinish = () => {
      if (growing.get(part) === animation) growing.delete(part);
      tellSize();
    };
  }

  function slide(part: HTMLElement, dx: number, dy: number): void {
    // "add" lets it play on top of a movement that is still going on.
    part.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0px, 0px)" }], { duration: MOVE_MS, easing: EASE, composite: "add" });
  }

  function change(update: () => void): void {
    if (!canAnimate()) {
      update();
      tellSize();
      return;
    }
    const before = new Map(parts().map((part) => [part, part.getBoundingClientRect()]));
    update();
    for (const animation of growing.values()) animation.cancel();
    growing.clear();
    tellSize(); // the room comes first

    const now = parts();
    const added = now.filter((part) => !before.has(part));
    const stayed = now.filter((part) => before.has(part));
    if (!isCalm()) {
      const heights = stayed.map((part) => part.getBoundingClientRect());
      stayed.forEach((part, i) => {
        const was = before.get(part)!;
        if (Math.abs(heights[i]!.height - was.height) <= SMALL || Math.abs(heights[i]!.width - was.width) > SMALL || holds3D(part)) return;
        grow(part, was.height, heights[i]!.height);
      });
      // Outer parts come first in the page, so what is inside them has already moved along when we look at it.
      for (const part of stayed) {
        if (holds3D(part)) continue;
        const was = before.get(part)!;
        const is = part.getBoundingClientRect();
        const [dx, dy] = [was.left - is.left, was.top - is.top];
        if (Math.hypot(dx, dy) > SMALL) slide(part, dx, dy);
      }
    }
    // Only the outermost new parts: what is inside comes with them.
    added.filter((part) => !added.some((other) => other !== part && other.contains(part))).forEach(enter);
  }

  function leave(moves: boolean): void {
    fresh = true;
    told = -1;
    growing.clear();
    const root = stage.querySelector<HTMLElement>(".openui-three-root");
    if (moves || !root || !canAnimate() || root.querySelector(".oui3-figure")) return;
    const old = document.createElement("div");
    old.className = "fv-old";
    old.setAttribute("aria-hidden", "true");
    old.append(root.cloneNode(true));
    document.body.append(old);
    old.firstElementChild!.scrollTop = root.scrollTop;
    const going = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_MS, easing: "ease-out", fill: "forwards" });
    going.onfinish = () => old.remove();
    setTimeout(() => old.remove(), LEAVE_MS * 3); // also when the page is hidden and nothing plays
  }

  function latePhoto(card: HTMLElement, image: HTMLImageElement, load: () => void, show: () => void): void {
    load();
    if (!canAnimate() || typeof image.decode !== "function") {
      change(show);
      return;
    }
    // On a news story or a place, the words make room for the photo. They are not seen while they do.
    const words = card.matches(".fv-news, .fv-place") ? card.querySelector<HTMLElement>(".fv-body") : null;
    const hidden = words?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, easing: "ease-in", fill: "forwards" });
    const decoded = Promise.race([image.decode().catch(() => {}), new Promise((done) => setTimeout(done, 400))]);
    void Promise.all([decoded, hidden ? new Promise((done) => setTimeout(done, 130)) : undefined]).then(() => {
      change(show);
      hidden?.cancel();
      const soft = { duration: 320, easing: "ease-out" };
      words?.animate([{ opacity: 0 }, { opacity: 1 }], soft);
      for (const picture of card.querySelectorAll(".fv-photo, .fv-glow")) picture.animate([{ opacity: 0 }, { opacity: 1 }], soft);
    });
  }

  // A tab can hold more or less than the one before it, and a window can get another width.
  if (typeof ResizeObserver !== "undefined") {
    const sizes = new ResizeObserver(() => tellSize());
    sizes.observe(stage);
    new MutationObserver(() => {
      const stack = stage.querySelector(".openui-three-root > *");
      if (stack) sizes.observe(stack); // again and again is fine: it is only watched once
    }).observe(stage, { childList: true, subtree: true });
  }

  return { change, leave, latePhoto };
}
