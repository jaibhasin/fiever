/**
 * The abilities for the user's day: reminders, notes and calendar events, and reading them back.
 *
 * Where it fits: like control.ts, these only ask. The Mac app adds the item with Apple's own Reminders,
 * Notes and Calendar, shows a small card with Undo (a misheard time is easy to fix), and never invites
 * anyone, so nothing is ever sent to another person.
 *
 *   "remind me at 6 to call mum"   ──▶ add_reminder  ──▶ Reminders, with Undo
 *   "add lunch with Riya on Friday" ──▶ add_event     ──▶ Calendar, with Undo
 *   "note this down: …"             ──▶ add_note      ──▶ Notes
 *   "what's on tomorrow?"           ──▶ read_calendar ──▶ plain lines for the AI
 */
import { z } from "zod";
import type { AppActions } from "../actions/appActions.ts";
import type { Ability } from "./types.ts";

const time = z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/);

const reminderInput = z.object({
  title: z.string().trim().min(1).max(200).describe("What to be reminded of, in a few words"),
  at: time.optional().describe('Local time, such as "2026-12-20T18:00". Leave out for no time'),
});
const eventInput = z.object({
  title: z.string().trim().min(1).max(200),
  from: time.describe('Local start, such as "2026-12-21T13:00", or a date alone for all day'),
  to: time.optional().describe("Local end. Leave out for one hour"),
  place: z.string().trim().max(200).optional(),
});
const noteInput = z.object({ title: z.string().trim().min(1).max(200), text: z.string().max(4000) });
const readInput = z.object({
  from: time.describe("Local start of the time to look at"),
  to: time.describe("Local end, at most 31 days later. A date alone means the start of that day, so tomorrow is from tomorrow to the day after"),
});

export function plannerAbilities(actions: AppActions): Ability<any>[] {
  const ask = (turnId: string, action: Parameters<AppActions["do"]>[1], signal: AbortSignal) =>
    actions.do(turnId, action, signal).then((r) => r.text);

  const reminder: Ability<z.infer<typeof reminderInput>> = {
    name: "add_reminder",
    group: "planner",
    description: "Add a reminder to the user's Reminders app. The user can undo it.",
    input: reminderInput,
    rules: [
      `When the user asks to be reminded of something. For this and for add_event:`,
      `- Work out dates and times from today's date in the notes. "At six" is the next six o'clock that makes sense, so dinner at six is in the evening. "Friday" is the next one to come. Never guess a time the user didn't say: a reminder can do without one, and for an event ask.`,
      `- Say back the day and time in one short sentence, so a misheard time gets noticed.`,
      `- It adds one at a time and can't repeat, change or delete. For "every Monday", say so and add the next one. A wrong one goes away with Undo on its card.`,
      `- The title says what to do, such as "Call mom", without "remind me to".`,
    ].join("\n"),
    run: ({ title, at }, { signal, turnId }) => ask(turnId, { kind: "reminder", title, ...(at ? { at } : {}) }, signal),
  };
  const event: Ability<z.infer<typeof eventInput>> = {
    name: "add_event",
    group: "planner",
    description: "Add an event to the user's calendar, without inviting anyone. The user can undo it.",
    input: eventInput,
    rules: [
      `When the user asks to put something in their calendar. Nobody is ever invited, so if others should come, say that the user invites them.`,
      `- Call read_calendar for that day at the same time as add_event. If something else is there at that hour, say what it runs into. Your new event may be in that list too.`,
      `- Give an end when the user says how long it takes, and the place when they or a mail name one.`,
    ].join("\n"),
    run: ({ title, from, to, place }, { signal, turnId }) =>
      ask(turnId, { kind: "event", title, from, ...(to ? { to } : {}), ...(place ? { place } : {}) }, signal),
  };
  const note: Ability<z.infer<typeof noteInput>> = {
    name: "add_note",
    group: "planner",
    description: "Write a new note in the user's Notes app.",
    input: noteInput,
    rules: `When the user asks to note something down. Keep their words and leave out the slips of the tongue. Put each item of a list on its own line. The title is a few words they would search for later. Say only that it's noted, don't read it back.`,
    run: ({ title, text }, { signal, turnId }) => ask(turnId, { kind: "note", title, text }, signal),
  };
  const calendar: Ability<z.infer<typeof readInput>> = {
    name: "read_calendar",
    group: "planner",
    description: "What is in the user's calendar between two times.",
    input: readInput,
    rules: [
      `For "what's on tomorrow?" or "am I free on Friday?". Answer in a sentence or two, or show it as a card when there is a lot.`,
      `- For a day: how full it is, what comes first and when, and anything that overlaps. Don't list everything.`,
      `- For "am I free?": yes or no first, then what is closest to that time.`,
      `- For "when do I have two hours?": the first gap that is long enough, during the day unless they say otherwise.`,
    ].join("\n"),
    run: ({ from, to }, { signal, turnId }) => ask(turnId, { kind: "readCalendar", from, to }, signal),
  };
  const reminders: Ability<Record<string, never>> = {
    name: "read_reminders",
    group: "planner",
    description: "The user's open reminders.",
    input: z.object({}),
    rules: `For "what are my reminders?" or "what do I still have to do?". Say what is overdue or due today first, then how many more there are.`,
    run: (_input, { signal, turnId }) => ask(turnId, { kind: "readReminders" }, signal),
  };
  return [reminder, event, note, calendar, reminders];
}
