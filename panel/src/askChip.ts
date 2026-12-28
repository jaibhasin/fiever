// askChip.ts: the button "Ask about the turbine", just above the part that was tapped, and a list of the parts for
// people who don't use a pointer. Fits in: asking.ts says what to show, main.ts passes it here, and style.css holds
// the looks. Everything is written as text, never as HTML, because the words come from the AI.

import type { Part } from "./asking.ts";

function button(className: string, words: string, press: () => void): HTMLButtonElement {
  const node = document.createElement("button");
  node.type = "button";
  node.className = className;
  node.textContent = words;
  node.addEventListener("click", press);
  return node;
}

export class AskChip {
  private readonly stage: HTMLElement;
  private readonly choose: (id: string) => void;
  private readonly chip: HTMLButtonElement;
  private readonly parts = document.createElement("div");

  /** `ask`: the button was clicked. `choose`: a part was picked from the list. */
  constructor(stage: HTMLElement, ask: () => void, choose: (id: string) => void) {
    this.stage = stage;
    this.choose = choose;
    this.chip = button("fv-ask", "", ask);
    this.parts.setAttribute("role", "group");
    this.parts.setAttribute("aria-label", "Parts you can ask about");
  }

  private get figure(): HTMLElement | null {
    return this.stage.querySelector<HTMLElement>(".oui3-figure");
  }

  /** `at` is where the user tapped. Without it, as from the list, the button goes in the middle. */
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

  /** A real button for every part. They can't be seen, but VoiceOver finds them. */
  list(parts: Part[]): void {
    const { figure } = this;
    if (parts.length === 0 || !figure) return this.parts.remove();
    this.parts.replaceChildren(...parts.map(({ id, words }) => button("fv-unseen", words, () => this.choose(id))));
    figure.append(this.parts);
  }
}
