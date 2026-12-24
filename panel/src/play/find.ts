// find.ts: "tap the part that ...". One part, or several in the right order.
// Fits in: the AI writes Find(valve, "Where does the blood leave?") and src/play/play.ts checks each tap
// against it. The answer is checked here, so right or wrong shows at once and is never guessed by the AI.

export interface Find {
  /** The parts to tap, in this order. */
  parts: string[];
  question: string;
  /** How many of them are found. */
  found: number;
  misses: number;
}

export type Tapped = "right" | "wrong" | "done";

export const newFind = (parts: string[], question: string): Find => ({ parts, question, found: 0, misses: 0 });
export const isFound = (find: Find): boolean => find.found >= find.parts.length;

/** `ids`: the tapped part and everything it sits in, from the inside out. */
export function tapFind(find: Find, ids: string[]): Tapped {
  const wanted = find.parts[find.found];
  if (wanted === undefined || !ids.includes(wanted)) {
    find.misses++;
    return "wrong";
  }
  find.found++;
  return isFound(find) ? "done" : "right";
}

export function findNote(find: Find, called: (id: string) => string): string {
  const names = find.parts.map(called).join(", then ");
  const tries = `${find.misses} wrong ${find.misses === 1 ? "tap" : "taps"}`;
  if (isFound(find)) return `You asked "${find.question}". The user found it (${names}), with ${tries}.`;
  const sofar = find.parts.length > 1 ? `, ${find.found} of ${find.parts.length} so far` : "";
  return `You asked "${find.question}". The answer is ${names}. Not found yet${sofar}, ${tries}.`;
}
