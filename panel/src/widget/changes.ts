// widget/changes.ts: shows what Fiever has just changed in a widget: it glows for a moment, and what is new slides in.
// Fits in: page.ts looks at the widget before and after it draws such a change. What the user does lights nothing up.
//
//   look() ──▶ the change is drawn ──▶ showChanges(): which parts are new, or say something else now?
//
// It knows nothing about any kind of widget. It compares the parts that the renderer made: a text, a button, a switch.
// The renderer keeps the element of a part from one drawing to the next, so the same element is the same part.

/** The smallest parts that say something. */
const PARTS = ".oui3-text, .oui3-button, .oui3-field, .oui3-metric, .oui3-tag, tr";
/** More than this is another page of it, or a new game. Lighting up everything would point at nothing. */
const MOST = 8;
const APART_MS = 160;
const SLIDE_MS = 320;
const GLOW_MS = 1600;
const GLOW = "color-mix(in srgb, var(--fv-accent) 32%, transparent)";

export interface Look {
  /** What each part says. */
  says: Map<Element, string>;
  all: Set<Element>;
}

function whatItSays(part: Element): string {
  const fields = [part, ...part.querySelectorAll("input, select, textarea")].map((field) =>
    field instanceof HTMLInputElement && field.type === "checkbox" ? field.checked : ((field as HTMLInputElement).value ?? ""));
  return JSON.stringify([part.textContent, ...fields]);
}

const partsOf = (stage: Element) => [...stage.querySelectorAll(PARTS)].filter((part) => !part.closest("[hidden]"));

export function look(stage: Element): Look {
  return { says: new Map(partsOf(stage).map((part) => [part, whatItSays(part)])), all: new Set(stage.querySelectorAll("*")) };
}

export function showChanges(stage: Element, { says, all }: Look): void {
  const parts = partsOf(stage);
  const before = new Set(says.values());
  // When one is taken out of a list, the next ones move up into its place. They say nothing new.
  const moved = parts.length !== says.size;
  const changed = new Set<Element>();
  for (const part of parts) {
    const now = whatItSays(part);
    if (says.get(part) === now || (moved && before.has(now))) continue;
    // Of something new, all of it: the whole row, not each thing in it.
    let whole = part;
    while (!all.has(part) && whole.parentElement && whole.parentElement !== stage && !all.has(whole.parentElement)) whole = whole.parentElement;
    changed.add(whole);
  }
  if (changed.size > MOST) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  [...changed].forEach((part, i) => {
    const delay = i * APART_MS;
    if (!all.has(part) && !calm) {
      part.animate([{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }], { duration: SLIDE_MS, delay, easing: "ease-out", fill: "backwards" });
    }
    // Without a last frame it fades to whatever the part looks like by itself.
    part.animate([{ backgroundColor: GLOW, boxShadow: `0 0 0 5px ${GLOW}`, borderRadius: "8px", offset: 0.15 }], { duration: GLOW_MS, delay, easing: "ease-in-out" });
  });
}
