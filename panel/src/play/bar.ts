// bar.ts: the small things around a drawing you can play with: the strip under it with its buttons, the
// "Ask about the ..." button, and a list of what can be tapped for people who don't use a pointer.
// Fits in: play.ts says what to show, main.ts passes it here, and style.css holds the looks (.fv-turn...).
// Everything is written as text, never as HTML, because some of these words come from the AI.

import type { Press, Status } from "./play.ts";

const WORDS: Record<Press, string> = { undo: "Undo", again: "Play again", help: "Show me", end: "Done" };

export interface BarActions {
  press(button: Press): void;
  ask(): void;
  target(id: string): void;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  parent?.append(node);
  return node;
};

function button(className: string, words: string, press: () => void): HTMLButtonElement {
  const node = make("button", className);
  node.type = "button";
  node.textContent = words;
  node.addEventListener("click", press);
  return node;
}

export class Bar {
  private readonly stage: HTMLElement;
  private readonly actions: BarActions;
  private readonly bar = make("div", "fv-turn");
  private readonly dot = make("i", "fv-turn-dot", this.bar);
  /** Read aloud by VoiceOver whenever it changes. */
  private readonly live = make("div", "fv-turn-words", this.bar);
  private readonly aloud = make("span", "fv-unseen", this.live);
  private readonly above = make("div", "fv-turn-above", this.live);
  private readonly text = make("div", "fv-turn-text", this.live);
  private readonly dots = make("span", "fv-turn-dots", this.bar);
  private readonly buttons: Record<Press, HTMLButtonElement>;
  private readonly chip: HTMLButtonElement;
  private readonly targets = make("div", "fv-targets");

  constructor(stage: HTMLElement, actions: BarActions) {
    this.stage = stage;
    this.actions = actions;
    this.live.setAttribute("role", "status");
    this.dots.setAttribute("aria-hidden", "true");
    this.dots.append(make("i", ""), make("i", ""), make("i", ""));
    const add = (press: Press) => {
      const node = button(`fv-turn-button fv-turn-${press}`, WORDS[press], () => actions.press(press));
      this.bar.append(node);
      return node;
    };
    this.buttons = { undo: add("undo"), help: add("help"), again: add("again"), end: add("end") };
    this.chip = button("fv-ask", "", actions.ask);
    this.targets.setAttribute("role", "group");
    this.targets.setAttribute("aria-label", "What you can tap");
  }

  private get figure(): HTMLElement | null {
    return this.stage.querySelector<HTMLElement>(".oui3-figure");
  }

  show(status: Status | null): void {
    const { figure } = this;
    if (!status || !figure) return this.bar.remove();
    this.dot.hidden = !status.dot;
    this.dot.style.background = status.dot ?? "";
    for (const [node, words] of [[this.aloud, status.aloud], [this.above, status.above], [this.text, status.text]] as const) {
      if (node.textContent !== (words ?? "")) node.textContent = words ?? "";
    }
    this.above.hidden = !status.above;
    this.dots.hidden = !status.thinking;
    for (const [press, node] of Object.entries(this.buttons)) node.hidden = !status.buttons?.includes(press as Press);
    this.bar.classList.toggle("fv-good", status.good === true);
    // The figure may be a new one since last time.
    if (this.bar.parentElement !== figure) figure.append(this.bar);
  }

  /** "Ask about the turbine", just above where the user tapped. */
  offer(words: string | null, at?: { x: number; y: number }): void {
    const { figure } = this;
    if (words === null || !figure) return this.chip.remove();
    const offer = `Ask about the ${words}`;
    if (this.chip.parentElement === figure && this.chip.textContent === offer) return; // the drawing changed, not the tap
    this.chip.textContent = offer;
    figure.append(this.chip);
    const box = figure.getBoundingClientRect();
    const half = this.chip.offsetWidth / 2 + 8;
    const x = at ? at.x - box.left : box.width / 2;
    const y = at ? at.y - box.top - 44 : box.height / 2;
    this.chip.style.left = `${Math.min(box.width - half, Math.max(half, x))}px`;
    this.chip.style.top = `${Math.min(box.height - 44, Math.max(8, y))}px`;
  }

  /** A real button for everything that can be tapped. They can't be seen, but VoiceOver finds them. */
  list(targets: { id: string; words: string }[]): void {
    const { figure } = this;
    if (targets.length === 0 || !figure) return this.targets.remove();
    if (this.targets.parentElement !== figure) figure.append(this.targets);
    // One by one, so VoiceOver keeps its place when only one of them goes.
    const wanted = new Set(targets.map(({ id }) => id));
    const there = new Map([...this.targets.children].map((node) => [(node as HTMLElement).dataset.id, node]));
    for (const [id, node] of there) if (!wanted.has(id!)) node.remove();
    for (const { id, words } of targets) {
      const node = (there.get(id) as HTMLButtonElement | undefined) ?? button("fv-unseen", words, () => this.actions.target(id));
      node.dataset.id = id;
      if (node.textContent !== words) node.textContent = words;
      if (!node.parentElement) this.targets.append(node);
    }
  }
}
