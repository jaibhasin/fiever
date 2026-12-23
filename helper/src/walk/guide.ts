/**
 * Guided walkthroughs: for a how-to on the screen, Fiever circles one step at a time and follows
 * the user until the goal is reached. It never clicks; the user does.
 *
 *   "how do I make a PR?" ──▶ model: walkthrough_step(goal, first circle) ──▶ walk.step ──▶ app circles it
 *        app watches: a click, typing, a menu, a new window, a page change ──▶ walk.next (a new turn)
 *              └─ walk.look ──▶ turn.screen ──▶ model: next circle, or walkthrough_end
 *        the next button isn't on the screen ──▶ a scroll step: an arrow, then a new look where it lands
 *        goal reached ──▶ walk.end done, and the steps are kept in walkthroughs.json (book.ts)
 *
 * Every step looks at the screen first. A remembered walkthrough only tells the model what came next
 * last time, never where: another page of the same site has its button somewhere else.
 *
 * Where it fits: the walkthrough abilities (abilities/walkthrough.ts) call step() and end(). turn.ts
 * asks for the notes, and tells this file which turn heard which line.
 *
 * Only one walkthrough is on at a time. A new one replaces the old.
 *
 * Three rules keep a long walkthrough from falling apart:
 *  - Only the user or the goal ends it. A step that failed, or a model that lost the thread, doesn't:
 *    the app circles the current step again and the user goes on.
 *  - The app knows which step the user sees. If it reports an older step than the newest one here, the
 *    newer ones were never seen, so heard() takes them back.
 *  - The number goes up only when something was done. Circling the same thing again is the same step.
 */
import { plain } from "../note.ts";
import type { HelperMessage, WalkHappening, WalkWait } from "../protocol.ts";
import type { Front, Remembered, WalkBook, WalkMark, WalkStep } from "./book.ts";
import { MAX_STEPS } from "./book.ts";

/** What the app reported in walk.next. */
export interface WalkReport {
  walkId: string;
  step: number;
  happened: WalkHappening[];
  at?: { x: number; y: number } | undefined;
  front?: Front | undefined;
}

/** A step together with what is only needed while the walkthrough is on. */
interface Shown {
  step: WalkStep;
  /** The turn that showed it, so the spoken line can be added to it. */
  turnId: string;
  /** Which step of the remembered walkthrough this is, while the user stays on its path. */
  onRecipe?: number;
}

interface Active {
  id: string;
  goal: string;
  /** What the user said when it started. It holds details the short goal leaves out, such as which one. */
  asked: string;
  app: string;
  /** Every step so far. The last one is circled now. */
  shown: Shown[];
  /** The remembered walkthrough being followed, if any. */
  recipe?: Remembered;
  /** What the user did on the current step, until a next step answers it. */
  unanswered?: WalkReport;
  /** Turns that called a walkthrough ability. A turn that didn't ends the walkthrough. */
  touched: Set<string>;
}

export class WalkGuide {
  private active: Active | undefined;
  private readonly book: WalkBook;
  private readonly send: (message: HelperMessage) => void;
  private readonly makeId: () => string;

  constructor(deps: { book: WalkBook; send(message: HelperMessage): void; makeId?(): string }) {
    this.book = deps.book;
    this.send = deps.send;
    this.makeId = deps.makeId ?? (() => `walk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  }

  get isOn(): boolean {
    return this.active !== undefined;
  }

  get walkId(): string | undefined {
    return this.active?.id;
  }

  /**
   * Circle the next step. Starts a walkthrough when none is on, or when a spoken question gives a new
   * goal. `app` is the app in front for this turn. Returns the text the model gets back.
   */
  step(
    turnId: string,
    input: { goal: string; target: string; words?: string; marks: WalkMark[]; waitFor: WalkWait; remembered: string },
    app: string | undefined,
    spoken: boolean,
    question = "",
  ): string {
    let walk = this.active;
    const goal = input.goal.trim() || walk?.goal || input.target;
    // Only a spoken question can start a new walkthrough over an old one. In a step turn the model
    // may reword the goal a little, and that must not start the count again.
    if (!walk || (spoken && input.goal.trim() && !sameGoal(walk.goal, input.goal))) {
      const recipe = input.remembered.trim() ? this.book.get(input.remembered.trim()) : undefined;
      walk = {
        id: this.makeId(),
        goal: goal.slice(0, 80),
        asked: spoken ? question.trim().slice(0, 300) : "",
        app: app ?? "",
        shown: [],
        touched: new Set(),
        ...(recipe ? { recipe } : {}),
      };
      this.active = walk;
    }
    if (!walk.app && app) walk.app = app;
    walk.touched.add(turnId);
    if (walk.shown.length >= MAX_STEPS) {
      this.end(turnId, false);
      return "That walkthrough was too long, so it ended. Tell the user plainly and briefly.";
    }
    const shown: WalkStep = {
      target: input.target.trim().slice(0, 40) || "this",
      marks: input.marks,
      waitFor: input.waitFor,
      say: "",
      ...(walk.unanswered?.front ? { front: walk.unanswered.front } : {}),
    };
    this.show(turnId, walk, shown, input.waitFor === "click" ? input.words?.trim() : undefined);
    if (scrolls(shown.waitFor)) {
      return `Step ${walk.shown.length} shows an arrow for scrolling. Fiever asks you again when the user has scrolled. Say one short sentence about scrolling and nothing more.`;
    }
    return `Step ${walk.shown.length} is circled. Fiever now watches what the user does and asks you again. Say one short sentence about this step and nothing more.`;
  }

  /**
   * The goal is reached (reached) or the user wants to stop. Returns the text for the model. Only a
   * spoken question can hold "stop": after a click, a model that gives up is asked for the step instead.
   */
  end(turnId: string, reached: boolean, spoken = true): string {
    const walk = this.active;
    if (!walk) return "No walkthrough is on.";
    if (!reached && !spoken) return `Not ended: the user didn't ask to stop, they only did something on the screen. ${STEP_OWED}`;
    walk.touched.add(turnId);
    this.active = undefined;
    this.send({ type: "walk.end", walkId: walk.id, reason: reached ? "done" : "stopped" });
    if (reached && walk.shown.length >= 2 && walk.app) {
      try {
        this.book.save({ app: walk.app, goal: walk.goal, steps: walk.shown.map(({ step }) => step), ...(walk.recipe ? { replaces: walk.recipe.id } : {}) });
      } catch {
        // A full disk only means it isn't remembered. The walkthrough itself still ended well.
      }
    }
    return reached
      ? "The walkthrough is done and the circles are gone. Say in a few words that it's done."
      : "The walkthrough has stopped. Say so in a few words, or answer what the user asked.";
  }

  /** The user stopped it on the Mac (Esc, the Stop pill, or ten minutes away from the Mac). */
  stoppedByUser(walkId: string): void {
    if (this.active?.id === walkId) this.active = undefined;
  }

  /**
   * A walk.next arrived. Returns everything the user did since the current step was shown, or undefined
   * if it isn't this walkthrough's.
   *
   *   app is on step 3, newest here is 4 ──▶ the user acted before 4 could be shown: take 4 back
   *   a report nobody answered yet       ──▶ add the new one to it, so "clicked the circle" isn't lost
   */
  heard(report: WalkReport): WalkReport | undefined {
    const walk = this.active;
    if (!walk || walk.id !== report.walkId || report.step > walk.shown.length) return undefined;
    walk.shown.length = report.step;
    const before = walk.unanswered?.step === report.step ? walk.unanswered.happened : [];
    walk.unanswered = { ...report, happened: [...new Set([...before, ...report.happened])] };
    return walk.unanswered;
  }

  /** This turn still has to show a step or end the walkthrough. */
  owesStep(turnId: string): boolean {
    return this.active !== undefined && !this.active.touched.has(turnId);
  }

  /** The words spoken in a turn that showed a step become that step's line, kept with it. */
  spoke(turnId: string, lines: string[]): void {
    const walk = this.active;
    if (!walk || lines.length === 0) return;
    const step = walk.shown.findLast((each) => each.turnId === turnId)?.step;
    if (step && !step.say) step.say = lines.join(" ").slice(0, 200);
  }

  /** A question that was answered without touching the walkthrough means the user moved on. */
  endIfUntouched(turnId: string): void {
    const walk = this.active;
    if (walk && !walk.touched.has(turnId)) {
      this.active = undefined;
      this.send({ type: "walk.end", walkId: walk.id, reason: "stopped" });
    }
  }

  // ── Notes for the model ──────────────────────────────────────────────────────────────────────

  /** For a spoken question: the walkthrough that is on, and the ones remembered for the app in front. */
  noteForQuestion(app: string | undefined): string {
    const parts: string[] = [];
    const walk = this.active;
    if (walk) {
      parts.push(
        `[A walkthrough is on. ${this.progress(walk)} If the user's words are about it (a question, "skip that", "go back"), keep it going with walkthrough_step. If they say stop, call walkthrough_end with reached false. If they ask about something else, just answer: the walkthrough then ends.]`,
      );
    }
    const remembered = this.book.forApp(app);
    if (remembered.length > 0) {
      const list = remembered
        .map((each) => `${each.id}: «${plain(each.goal)}» (${each.steps.slice(0, LISTED).map((step) => plain(step.target)).join(", ")}${each.steps.length > LISTED ? "…" : ""})`)
        .join("; ");
      parts.push(
        `[Walkthroughs you guided before in this app, with their steps: ${list}. If the user wants one of these again, pass its id as remembered when you start.]`,
      );
    }
    return parts.length ? `${parts.join("\n")}\n\n` : "";
  }

  /** For a walk.next turn: what the user just did, and what to do now. */
  noteForStep(report: WalkReport): string {
    const walk = this.active;
    if (!walk) return "";
    const current = walk.shown.at(-1);
    const remembered = current?.onRecipe !== undefined ? walk.recipe?.steps[current.onRecipe + 1] : undefined;
    const hint = remembered ? ` Last time, the next step was «${plain(remembered.target)}».` : "";
    const app = report.front?.app ? ` ${plain(report.front.app)} is in front now.` : "";
    return `[Walkthrough. ${this.progress(walk)} ${describe(report, current?.step)}${app}${hint} The snapshot shows the screen now, with the menu bar at the top and a faint blue grid numbered 100 to 900 on the same 0 to 1000 scale as your marks, to place the circle exactly (the grid isn't on the user's screen). First say one short sentence (under 12 words), such as "Now click Create pull request." or "That's it, you're done." Then, in this same answer, if the goal is reached, call walkthrough_end with reached true; otherwise call walkthrough_step with the goal unchanged and the next thing to circle, visible in the snapshot. If that thing is not in the snapshot but further down or up the page, make it a scroll step (waitFor scroll_down or scroll_up) and never circle something else instead. If the user went off the path, circle what gets them back on it. If they already did a later step by themselves, go on from there. The user hasn't asked to stop.]`;
  }

  private progress(walk: Active): string {
    const from = Math.max(0, walk.shown.length - LISTED);
    const steps = walk.shown
      .slice(from)
      .map(({ step }, i) => `${from + i + 1}. ${plain(step.target)}${step.waitFor === "type" ? " (type)" : scrolls(step.waitFor) ? " (scroll)" : ""}`)
      .join(", ");
    const asked = walk.asked ? ` The user asked: «${plain(walk.asked)}».` : "";
    return `Goal: «${plain(walk.goal)}».${asked} Steps so far: ${steps || "none"}. Step ${walk.shown.length} is the newest.`;
  }

  private show(turnId: string, walk: Active, step: WalkStep, words?: string): void {
    const current = walk.shown.at(-1);
    if (current && isSameStep(current, turnId, step, walk.unanswered)) {
      walk.shown.pop();
      // In one turn, the words already spoken and the window still belong to it.
      if (current.turnId === turnId) {
        step.say ||= current.step.say;
        if (current.step.front && !step.front) step.front = current.step.front;
      }
    }
    const onRecipe = nextOnRecipe(walk, step);
    walk.shown.push({ step, turnId, ...(onRecipe !== undefined ? { onRecipe } : {}) });
    delete walk.unanswered;
    this.send({
      type: "walk.step",
      turnId,
      walkId: walk.id,
      step: walk.shown.length,
      goal: walk.goal,
      marks: step.marks,
      waitFor: step.waitFor,
      ...(words ? { words: words.slice(0, 80) } : {}),
    });
  }
}

/** Told to the model when its answer left the user without a circle. */
export const STEP_OWED =
  "Nothing is circled yet. Call walkthrough_step now with the next thing to circle, or walkthrough_end with reached true if the goal is reached. Don't say anything more.";

/** How many step names the model reads. The newest matter most, and a long lesson has many. */
const LISTED = 15;

/** Whether `next` only moves the current circle, so the number under the notch must not go up. */
function isSameStep(current: Shown, turnId: string, next: WalkStep, report: WalkReport | undefined): boolean {
  // The model asked twice in one answer.
  if (current.turnId === turnId) return true;
  if (report?.happened.some((what) => what === "clicked_target" || what === "typed")) return false;
  // Its words weren't on the screen, so it was never really shown.
  if (report?.happened.includes("missing")) return true;
  return sameTarget(current.step.target, next.target) && current.step.waitFor === next.waitFor;
}

/** Where `next` is on the remembered path: only while each step circles the same thing as last time. */
function nextOnRecipe(walk: Active, next: WalkStep): number | undefined {
  if (!walk.recipe) return undefined;
  const before = walk.shown.at(-1);
  if (!before) return 0;
  if (before.onRecipe === undefined) return undefined;
  const expected = walk.recipe.steps[before.onRecipe + 1];
  return expected && sameTarget(expected.target, next.target) ? before.onRecipe + 1 : undefined;
}

/** A step that asks the user to scroll, not to click or type. */
function scrolls(waitFor: WalkWait | undefined): boolean {
  return waitFor === "scroll_down" || waitFor === "scroll_up";
}

/** What happened since the step was circled, as one or two sentences for the model. */
function describe(report: WalkReport, current: WalkStep | undefined): string {
  const target = current ? `«${plain(current.target)}»` : "the circle";
  const said: string[] = [];
  for (const what of report.happened) {
    switch (what) {
      case "clicked_target":
        said.push(`clicked the circled ${target}`);
        break;
      case "clicked_elsewhere":
        said.push(
          report.at
            ? `clicked somewhere else, at about ${Math.round(report.at.x)},${Math.round(report.at.y)} of 1000, not on ${target}`
            : `clicked somewhere else, not on ${target}`,
        );
        break;
      case "typed":
        said.push("typed something");
        break;
      case "scrolled":
        said.push("scrolled");
        break;
      case "menu":
        said.push("opened a menu");
        break;
      case "window":
        said.push("a new window or sheet appeared");
        break;
      case "page":
        said.push("the page or window title changed");
        break;
      case "app":
        said.push("switched to another app");
        break;
      case "missing":
        break; // not something the user did, so it gets its own sentence below
    }
  }
  const did = said.length > 0 ? `The user just ${said.join(", and ")}.` : "";
  // After a click on it the button may well be gone, and that means nothing.
  const missing = report.happened.includes("missing") && !report.happened.includes("clicked_target");
  const gone = missing ? `${target} isn't on the screen with the words you gave, so it was not circled. Choose again from this snapshot.` : "";
  return [did, gone].filter(Boolean).join(" ") || "The user did something.";
}

const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function sameGoal(a: string, b: string): boolean {
  return words(a) === words(b);
}
function sameTarget(a: string, b: string): boolean {
  return words(a) === words(b);
}
