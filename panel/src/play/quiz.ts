// quiz.ts: learn the parts of a drawing until you can point at every one.
//
// The AI writes all the questions in one line, and the page asks them. So right or wrong shows at once, and
// nobody waits for an AI between two questions. A part you missed comes back later, until you find it
// without help. Fiever hears how it went at the end.
//
//   quiz = Quiz([[aorta, "Aorta", "Where does the blood leave for the body?", "It is your widest artery."], ...])

import { isRef, type Value } from "./words.ts";

export interface Question {
  part: string;
  name: string;
  ask: string;
  /** Something worth knowing, shown when the part is found. */
  fact: string;
}

const MOST = 12;
/** After this many wrong taps in a row, the page shows the part. */
const HELP_AFTER = 2;

const list = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? ""));

export class Quiz {
  private questions: Question[];
  /** Still to ask, the one being asked first. */
  private queue: Question[];
  /** Parts that weren't found at the first try. */
  private missed = new Set<Question>();
  /** Wrong taps at the question being asked now. */
  private misses = 0;
  /** What the last tap came to, above the next question. */
  said: { text: string; good: boolean } | undefined;

  constructor(questions: Question[]) {
    this.questions = questions;
    this.queue = [...questions];
  }

  /** Leave out questions about parts that aren't in the drawing: nobody could answer them. */
  keep(parts: ReadonlySet<string>): void {
    if (this.questions.every(({ part }) => parts.has(part))) return;
    this.questions = this.questions.filter(({ part }) => parts.has(part));
    this.queue = this.queue.filter(({ part }) => parts.has(part));
  }

  get now(): Question | undefined {
    return this.queue[0];
  }
  get size(): number {
    return this.questions.length;
  }
  /** Found without help. Their names may show on the drawing. */
  get found(): Question[] {
    return this.questions.filter((question) => !this.queue.includes(question));
  }
  get all(): readonly Question[] {
    return this.questions;
  }

  /** The tapped part and everything it sits in. Gives the part to light up, and how. */
  tap(ids: string[], tapped: { id: string; name: string }): { part: string; tone: "right" | "wrong" } | undefined {
    const question = this.now;
    if (!question || ids.length === 0) return undefined;
    if (ids.includes(question.part)) {
      this.said = { text: `Right: ${question.name}. ${question.fact}`.trim(), good: true };
      // Found at the second try, it comes back. But not at once, when no other is left to ask in between.
      this.next(this.misses === 0 || this.queue.length === 1);
      return { part: question.part, tone: "right" };
    }
    this.missed.add(question);
    if (++this.misses >= HELP_AFTER) return this.help();
    this.said = { text: `You tapped ${tapped.name}. Try once more.`, good: false };
    return { part: tapped.id, tone: "wrong" };
  }

  /** Show where it is. The question comes back at the end. */
  help(): { part: string; tone: "right" } | undefined {
    const question = this.now;
    if (!question) return undefined;
    this.missed.add(question);
    this.said = { text: `Here it is: ${question.name}. ${question.fact}`.trim(), good: true };
    this.next(false);
    return { part: question.part, tone: "right" };
  }

  private next(learned: boolean): void {
    const [question, ...rest] = this.queue;
    this.queue = learned ? rest : [...rest, question!];
    this.misses = 0;
  }

  /** The same questions again, the hard ones first. */
  again(): void {
    this.questions.sort((a, b) => Number(this.missed.has(b)) - Number(this.missed.has(a)));
    this.queue = [...this.questions];
    this.missed.clear();
    this.said = undefined;
  }

  /** "You know all 6. 4 of them at the first try." */
  get score(): string {
    const first = this.questions.length - this.missed.size;
    if (this.missed.size === 0) return `All ${this.questions.length} at the first try!`;
    return `You know all ${this.questions.length} now, ${first} at the first try`;
  }

  private names(questions: Iterable<Question>): string {
    return list([...questions].map(({ name }) => name));
  }

  /** What to tell Fiever when the last part is found. */
  get outcome(): string {
    const missed = this.missed.size > 0 ? ` Not yet sure of: ${this.names(this.missed)}` : "";
    return `finished the quiz: ${this.questions.length - this.missed.size} of ${this.questions.length} parts at the first try.${missed}`;
  }

  note(): string {
    const { now } = this;
    if (!now) return `Quiz: It is over. The user ${this.outcome}.`;
    const missed = this.missed.size > 0 ? ` Not yet sure of: ${this.names(this.missed)}.` : "";
    return `Quiz: the page asks ${this.questions.length} questions by itself. Found so far: ${this.names(this.found) || "none"}.${missed} It asks now: "${now.ask}" The answer is ${now.name}: never give it away.`;
  }
}

/** The questions of a Quiz line. What can't be read is left out. */
export function readQuestions(value: Value | undefined): Question[] {
  if (!Array.isArray(value)) return [];
  const text = (v: Value | undefined, most: number) => (typeof v === "string" ? v.trim().slice(0, most) : "");
  return value.slice(0, MOST).flatMap((item) => {
    const [part, name, ask, fact] = Array.isArray(item) ? item : [];
    return isRef(part) && text(name, 40) && text(ask, 120) ? [{ part: part.ref, name: text(name, 40), ask: text(ask, 120), fact: text(fact, 120) }] : [];
  });
}
