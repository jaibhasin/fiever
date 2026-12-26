/**
 * What one answer took to make, for the app's counts (app/Sources/FieverCore/Usage/UsageList.swift).
 *
 * Where it fits: turn.ts fills in the numbers while it answers, and sends them just before the turn's
 * last message. They go to the app and no further. Only if the user gave their email does the app count them,
 * rounded down, and never with a word of the question or the answer.
 */

export interface TurnStats {
  /** From letting go of the keys until the words were understood. */
  heardMs?: number;
  /** The AI company's own counts, called tokens: read, how many of those came from its cache, and written. */
  read: number;
  saved: number;
  written: number;
  /** Pictures of the screen the AI got. */
  pictures: number;
  /** Tools it used. */
  lookups: number;
  language?: Language;
}

export const LANGUAGES = ["English", "Hindi", "Hindi and English", "other"] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * Which language the user spoke, going by the letters alone: Sarvam writes Hindi words in Hindi letters
 * and English ones in English letters. Undefined when there are no letters.
 */
export function languageOf(words: string): Language | undefined {
  const all = words.match(/\p{L}/gu)?.length ?? 0;
  if (all === 0) return undefined;
  const share = (letters: RegExp) => (words.match(letters)?.length ?? 0) / all;
  const [hindi, english] = [share(/\p{Script=Devanagari}/gu), share(/\p{Script=Latin}/gu)];
  if (hindi + english < 0.5) return "other";
  if (hindi < 0.1) return "English";
  return english < 0.1 ? "Hindi" : "Hindi and English";
}

export const OUTCOMES = ["worked", "found nothing", "not done", "failed"] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** How a tool went, by the fixed words its answer to the model begins with (abilities/). */
export function outcomeOf(answer: string): Outcome {
  if (/^It failed\b/.test(answer)) return "failed";
  if (/^Not (done|saved)\b/.test(answer)) return "not done";
  if (/^(Nothing was found|No mail matches|No videos were found|There is no )/.test(answer)) return "found nothing";
  return "worked";
}
