// asking.ts: tap a part of a 3D drawing and ask about it, also when you don't know its name.
//
//   a tap ──▶ touch.ts finds the part ──▶ tap() ──▶ the part stays lit, and "Ask about the turbine" appears
//   a click on that                             ──▶ post({did, note}) ──▶ the Mac app ──▶ the AI answers
//
// It needs nothing from the AI beforehand: a part is called what its Label says, or else what the AI named its
// statement. Fits in: main.ts. There is no browser in here, so the tests are plain.

/** What the Mac app is told. `did` asks Fiever for an answer; without it, only the note is new. */
export interface Report {
  note: string;
  did?: string;
}

export interface AskHost {
  post(report: Report): void;
  /** Keep this part lit and offer to ask about it, or stop doing so. */
  offer(about: Part | null): void;
  /** Run this after `ms`. Gives back a way to stop it. */
  later(ms: number, run: () => void): () => void;
}

export interface Part {
  id: string;
  words: string;
}

/** After this long, "this" no longer means the part that was tapped. */
const FORGET_MS = 45_000;
const LABEL = /^\s*\w+\s*=\s*Label\(\s*(\w+)\s*,\s*"((?:[^"\\]|\\.)+)"/;

export class Asking {
  private readonly host: AskHost;
  /** What the labels call the parts, by the part's statement. */
  private labels = new Map<string, string>();
  private chosen: Part | undefined;
  private stop: (() => void) | undefined;

  constructor(host: AskHost) {
    this.host = host;
  }

  /** The drawing has changed. */
  drawn(program: string): void {
    this.labels = new Map(program.split("\n").flatMap((code) => {
      const [, part, words] = LABEL.exec(code) ?? [];
      return part && words ? [[part, words.replace(/\\(.)/g, "$1")] as const] : [];
    }));
    if (this.chosen) this.host.offer(this.chosen); // its light may have gone with the old part
  }

  /** The labelled parts, for people who don't use a pointer. */
  get parts(): Part[] {
    return [...this.labels].map(([id, words]) => ({ id, words }));
  }

  /** The part that a tap on these means: the innermost one with a label, or else with a real name. */
  find(ids: string[]): Part | undefined {
    const id = ids.find((i) => this.labels.has(i)) ?? ids.find((i) => wordsOf(i));
    return id === undefined ? undefined : { id, words: inSentence(this.labels.get(id) ?? wordsOf(id)!) };
  }

  tap(ids: string[]): void {
    this.choose(this.find(ids));
  }

  /** "Ask about the turbine" was clicked. */
  ask(): void {
    if (this.chosen) this.host.post({ did: `tapped the ${this.chosen.words} and wants to know about it`, note: this.note });
  }

  /** Another drawing takes the place of this one. */
  forget(): void {
    this.labels.clear();
    this.choose(undefined);
  }

  private choose(part: Part | undefined): void {
    this.stop?.();
    if (!part && !this.chosen) return;
    this.chosen = part;
    this.host.offer(part ?? null);
    // The AI should know also when the user speaks next, as in "and what does this do?".
    this.host.post({ note: this.note });
    if (part) this.stop = this.host.later(FORGET_MS, () => this.choose(undefined));
  }

  private get note(): string {
    return this.chosen ? `The user tapped the ${this.chosen.words} (${this.chosen.id}), so "this" may mean that part.` : "";
  }
}

/** `fuelPump2` is "fuel pump". Names like `b1` say nothing, so they give undefined. */
export function wordsOf(id: string): string | undefined {
  const words = id.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\d]+/g, " ").trim().toLowerCase();
  return words.length >= 3 && /[aeiouy]/.test(words) ? words : undefined;
}

/** "Main vein" in the middle of a sentence, but DNA stays DNA. */
export const inSentence = (words: string): string => (/^[A-Z][a-z]/.test(words) ? words[0]!.toLowerCase() + words.slice(1) : words);
