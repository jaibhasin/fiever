// bar.ts: the small things around a drawing you can play with: whose turn it is, Undo, New game, the
// "Ask about the ..." button, and a list of the squares for people who don't use a pointer.
// Fits in: play.ts says what to show, main.ts passes it here, and style.css holds the looks (.fv-play...).
// Everything is written as text, never as HTML, because some of these words come from the AI.

import type { Status } from "./play.ts";

export interface BarActions {
  undo(): void;
  again(): void;
  ask(): void;
  square(id: string): void;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  parent?.append(node);
  return node;
};

function button(className: string, words: string, parent: HTMLElement, press: () => void): HTMLButtonElement {
  const node = make("button", className, parent);
  node.type = "button";
  node.textContent = words;
  // The model turns on a press that starts inside its viewport, and these stand above it.
  node.addEventListener("pointerdown", (event) => event.stopPropagation());
  node.addEventListener("click", press);
  return node;
}

export class Bar {
  private readonly stage: HTMLElement;
  private readonly bar = make("div", "fv-play");
  private readonly dot = make("i", "fv-play-dot", this.bar);
  private readonly text = make("span", "fv-play-text", this.bar);
  private readonly dots = make("span", "fv-play-dots", this.bar);
  private readonly undo: HTMLButtonElement;
  private readonly again: HTMLButtonElement;
  private readonly chip: HTMLButtonElement;
  private readonly squares = make("div", "fv-squares");
  private readonly actions: BarActions;
  private shown = "";

  constructor(stage: HTMLElement, actions: BarActions) {
    this.stage = stage;
    this.actions = actions;
    this.text.setAttribute("role", "status"); // read aloud by VoiceOver when it changes
    this.dots.setAttribute("aria-hidden", "true");
    this.dots.append(make("i", ""), make("i", ""), make("i", ""));
    this.undo = button("fv-play-button", "Undo", this.bar, actions.undo);
    this.again = button("fv-play-button fv-play-again", "Play again", this.bar, actions.again);
    this.chip = button("fv-ask", "", this.bar, actions.ask);
    this.chip.remove();
    this.squares.setAttribute("role", "group");
    this.squares.setAttribute("aria-label", "Free squares");
  }

  private get figure(): HTMLElement | null {
    return this.stage.querySelector<HTMLElement>(".oui3-figure");
  }

  show(status: Status | null): void {
    if (!status) return this.bar.remove();
    this.dot.hidden = !status.dot;
    this.dot.style.background = status.dot ?? "";
    if (this.text.textContent !== status.text) this.text.textContent = status.text;
    this.dots.hidden = !status.thinking;
    this.undo.hidden = !status.undo;
    this.again.hidden = !status.again;
    this.bar.dataset.tone = status.tone ?? "";
    const { figure } = this;
    // The figure may be a new one since last time.
    if (figure && this.bar.parentElement !== figure) figure.append(this.bar);
  }

  /** "Ask about the turbine", just above where the user tapped. */
  offer(words: string | null, at?: { x: number; y: number }): void {
    const { figure } = this;
    if (words === null || !figure) return this.chip.remove();
    this.chip.textContent = `Ask about the ${words}`;
    figure.append(this.chip);
    const box = figure.getBoundingClientRect();
    const half = this.chip.offsetWidth / 2 + 8;
    const x = at ? at.x - box.left : box.width / 2;
    const y = at ? at.y - box.top - 44 : box.height / 2;
    this.chip.style.left = `${Math.min(box.width - half, Math.max(half, x))}px`;
    this.chip.style.top = `${Math.min(box.height - 44, Math.max(8, y))}px`;
  }

  /** A real button for every free square. They can't be seen, but VoiceOver and the Tab key find them. */
  list(squares: { id: string; words: string }[]): void {
    const { figure } = this;
    const key = JSON.stringify(squares);
    if (squares.length === 0 || !figure) {
      this.shown = "";
      return this.squares.remove();
    }
    if (this.squares.parentElement !== figure) figure.append(this.squares);
    if (key === this.shown) return;
    this.shown = key;
    this.squares.replaceChildren();
    for (const { id, words } of squares) button("", words, this.squares, () => this.actions.square(id));
  }
}
