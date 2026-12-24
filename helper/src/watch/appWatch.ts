/**
 * Watching along with the user: what the model reads about it, and looking back at what was on.
 *
 * Where it fits: the Mac app does the watching. It keeps the pictures that matter in its own memory
 * (docs/watching.md) and sends the last few with each question, as turn.screen's `watch`. When a question
 * is about something earlier, the model calls look_back (abilities/watch.ts), and this file asks the app:
 *
 *   look_back("3:00", "9:00") ──▶ watch.look {id, from, to} ──▶ app ──▶ watch.looked {id, picture}
 *
 * All times are seconds since watching began, not the video's own clock. What is heard will come with
 * times on that same clock, so noteAboutWatching() is where the words will go, next to the pictures.
 */
import { randomUUID } from "node:crypto";
import type { ChatImage } from "../models/types.ts";
import type { AppMessage, HelperMessage } from "../protocol.ts";

export type WatchNews = NonNullable<Extract<AppMessage, { type: "turn.screen" }>["watch"]>;
export type WatchedPicture = WatchNews["recent"][number];

/** 245 → "4:05", 3729 → "1:02:09". */
export function clock(seconds: number): string {
  const all = Math.max(0, Math.floor(seconds));
  const rest = String(all % 60).padStart(2, "0");
  const minutes = Math.floor(all / 60);
  return minutes < 60 ? `${minutes}:${rest}` : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${rest}`;
}

/** "4:05" → 245, "1:02:09" → 3729. Undefined for anything else. */
export function seconds(time: string): number | undefined {
  if (!/^\d{1,3}(:[0-5]\d){1,2}$/.test(time.trim())) return undefined;
  return time.trim().split(":").reduce((all, part) => all * 60 + Number(part), 0);
}

/** "from 3:10 to 4:05", or "at 4:05" for a moment of a film. */
const span = ({ from, to }: { from: number; to: number }) => (to - from < 1 ? `at ${clock(from)}` : `from ${clock(from)} to ${clock(to)}`);

/** What the model should know while watching is on. It stands before the user's question. */
export function noteAboutWatching(watch: WatchNews): string {
  const earlier = watch.recent.length;
  return [
    `You have been watching the screen along with the user for ${clock(watch.seconds)}. Times count from when you began, not from the video's own clock.`,
    earlier > 0 ? `The first ${earlier === 1 ? "picture is" : `${earlier} pictures are`} what was on just before, the last is the screen now.` : "",
    watch.kept > earlier ? `${watch.kept} pictures are kept from the whole time, and look_back shows them.` : "",
    watch.black ? "Most of the screen is pure black. If a video is on, its player hides the picture from screenshots, as Netflix and Apple TV do: then say plainly that you can't see it." : "",
    "You can't hear the sound yet, so never guess what was said.",
  ].filter(Boolean).join(" ");
}

/** The last few things that were on, for the model to look at before the screen as it is now. */
export function watchedImages(watch: WatchNews): ChatImage[] {
  return watch.recent.map(({ jpeg, times }) => ({
    jpeg,
    caption: `Watched earlier: on the screen ${times.map(span).join(", and ")} (now is ${clock(watch.seconds)}).`,
  }));
}

export interface WatchedPictures {
  /** What was on between these seconds: one picture, or up to twelve on one sheet. */
  look(from: number, to: number, signal: AbortSignal): Promise<WatchedPicture | undefined>;
}

/** Asks the app and waits for its answer, like places/appPlaces.ts. */
export class AppWatch implements WatchedPictures {
  private waiting = new Map<string, (picture: WatchedPicture | undefined) => void>();
  private last = 0;
  private readonly send: (message: HelperMessage) => void;
  /** Ids from an earlier helper never match this one's. Tests pass "". */
  private readonly run: string;

  constructor(send: (message: HelperMessage) => void, run = `${randomUUID().slice(0, 8)}-`) {
    this.send = send;
    this.run = run;
  }

  look(from: number, to: number, signal: AbortSignal): Promise<WatchedPicture | undefined> {
    signal.throwIfAborted();
    const id = `w${this.run}${++this.last}`;
    return new Promise((resolve, reject) => {
      const stop = () => {
        this.waiting.delete(id);
        reject(signal.reason);
      };
      signal.addEventListener("abort", stop, { once: true });
      this.waiting.set(id, (picture) => {
        signal.removeEventListener("abort", stop);
        resolve(picture);
      });
      this.send({ type: "watch.look", id, from, to });
    });
  }

  /** The app answered. An answer nobody waits for any more is ignored. */
  answer({ id, picture }: Extract<AppMessage, { type: "watch.looked" }>): void {
    const resolve = this.waiting.get(id);
    this.waiting.delete(id);
    resolve?.(picture);
  }
}
