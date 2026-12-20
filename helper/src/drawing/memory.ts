/**
 * Remembers the 3D drawing that is on the panel, so the AI can explain it or change it later.
 *
 * Where it fits: turn.ts keeps one of these. Every drawing line it sends to the app is added here,
 * and each new question is sent to the AI together with the drawing as it looks now.
 *
 * It follows the same rule as the page (panel/src/pacer.ts): an answer whose first drawing line is
 * `root = ...` makes a new drawing. Any other answer changes the one on the panel: a known name
 * replaces that statement, a new name is added, and everything else stays.
 */
interface DrawnLine {
  /** The number of the spoken line it appears with. */
  line: number;
  code: string;
}

const nameOf = (code: string) => code.slice(0, code.indexOf("=")).trim();

export class DrawingMemory {
  /** The drawing as it was before the newest answer that drew something. */
  private before: string[] = [];
  /** What that answer drew. Kept apart, because an interruption can still take some of it back. */
  private drawn: DrawnLine[] = [];
  private turnId: string | undefined;

  add(turnId: string, line: number, code: string): void {
    if (turnId !== this.turnId) {
      this.before = this.statements();
      this.drawn = [];
      this.turnId = turnId;
    }
    this.drawn.push({ line, code });
  }

  /** The user interrupted: forget what belongs to lines after `lastLine`. It never appeared. */
  keepUpTo(turnId: string, lastLine: number): void {
    if (turnId === this.turnId) this.drawn = this.drawn.filter(({ line }) => line <= lastLine);
  }

  /** Forget the drawing, for a fresh start. */
  clear(): void {
    this.before = [];
    this.drawn = [];
    this.turnId = undefined;
  }

  /** Is any of the drawing from this answer? */
  isFrom(turnId: string): boolean {
    return turnId === this.turnId && this.drawn.length > 0;
  }

  /** Every statement of the drawing as it looks now. Empty if nothing was drawn yet. */
  statements(): string[] {
    const first = this.drawn[0];
    const isNew = first !== undefined && nameOf(first.code) === "root";
    const now = new Map((isNew ? [] : this.before).map((code) => [nameOf(code), code]));
    for (const { code } of this.drawn) now.set(nameOf(code), code);
    return [...now.values()];
  }
}
