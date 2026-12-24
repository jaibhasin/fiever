// program.ts: small helpers to read and change the lines of a drawing. Fits in: play.ts.

import { isRef, readCall } from "./words.ts";

export const nameOf = (code: string): string | undefined => /^\s*(\$?\w+)\s*=/.exec(code)?.[1];

/** Which statements the page really shows: root, what it names, what those name, and so on. */
export function reachable(codes: string[]): Set<string> {
  const byName = new Map(codes.map((code) => [nameOf(code), code]));
  const found = new Set<string>();
  const look = (name: string) => {
    const code = byName.get(name);
    if (code === undefined || found.has(name)) return;
    found.add(name);
    const words = code.slice(code.indexOf("=") + 1).replace(/"(?:[^"\\]|\\.)*"/g, "");
    for (const [word] of words.matchAll(/\$?[A-Za-z_]\w*/g)) look(word);
  };
  look("root");
  return found;
}

/** `l1 = Label(rotor, "Rotor")` as part, words and the statement's own name. */
export function labelsIn(codes: string[]): { id: string; part: string; words: string }[] {
  return codes.flatMap((code) => {
    if (!/=\s*Label\(/.test(code)) return [];
    const { name, args: [part, words] } = readCall(code) ?? { args: [] };
    return name && isRef(part) && typeof words === "string" && words.trim() ? [{ id: name, part: part.ref, words: words.trim() }] : [];
  });
}

/** `fuelPump2` is "fuel pump". Names like `b1` say nothing, so they give undefined. */
export function wordsOf(id: string): string | undefined {
  const words = id.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\d]+/g, " ").trim().toLowerCase();
  return words.length >= 3 && /[aeiouy]/.test(words) ? words : undefined;
}

/** "Main vein" in the middle of a sentence, but DNA stays DNA. */
export const inSentence = (words: string): string => (/^[A-Z][a-z]/.test(words) ? words[0]!.toLowerCase() + words.slice(1) : words);
