/**
 * Abilities the model opens when it needs them, instead of reading all of them with every question.
 *
 * Most questions need no mail, calendar or GitHub, but those tools were sent each time. So only what is
 * used most is always there: the web, places, the Mac, walkthroughs and subagents. The rest sit in
 * named groups, and the model sees one short line about each, in the description of open_tools:
 *
 *   "did Priya reply?" ──▶ open_tools(["mail"]) ──▶ search_mail, read_mail and draft_mail appear
 *                          ──▶ search_mail("from:priya") ──▶ the answer
 *
 * Opening costs one extra call to the model. Three things avoid it (see alreadyOpen):
 *   - a group with something going on, such as a watched build, a widget on the screen or watching along
 *   - a group the last answer used, because the next question is often about the same thing
 *   - a question that can only mean one group (the group's `asks`)
 *
 * Where it fits: an ability names its group (types.ts), turn.ts opens groups and tells the model, and
 * the files in models/ add the tools at the end of the conversation. The start of the request never
 * changes, so the AI company can keep reading it from its cache.
 *
 * A tool that is always there and could do the same job in a worse way must say which group to open
 * instead, because the model can't see that group's tools. So "play Levels" doesn't go to Spotify, and
 * "is my build passing?" isn't answered with a terminal command.
 *
 * A group can also be a guide instead of tools: text that teaches the model something it seldom needs, such
 * as writing a widget. It is the answer to open_tools, and says that it is no tool: a model that looks for one with
 * that name, and doesn't find it, opens the guide again and again.
 *
 * To add a group: one line in GROUPS, and `group` on each of its abilities. To make a tool always
 * there, leave its `group` out.
 */
import { z } from "zod";
import type { Tool } from "../models/types.ts";
import { WRITE_GUIDE } from "../widgets/guide.ts";
import type { Ability, AbilityContext } from "./types.ts";

interface Group {
  /** What the model reads before it opens the group. Name what a user would ask for. */
  about: string;
  /** Questions that always need this group, so it is open from the start. Only for clear cases. */
  asks?: RegExp;
  /** What the model reads when the group is open. For a group without tools of its own. */
  guide?: string;
}

export const GROUPS = {
  weather: {
    about: "the weather now and for the next 7 days, also for a trip",
    // A quick lookup that the user waits for. Opening it for a song about rain costs almost nothing.
    asks: /\b(?:weather|forecast|umbrella|rain(?:s|ing|y)?|snow(?:s|ing|y)?|thunderstorms?|humid(?:ity)?|temperature|how (?:hot|cold|warm|windy) (?:is|will|does) it|(?:hot|cold|warm|chilly|sunny|windy|cloudy) (?:outside|out there|today|tonight|tomorrow))\b/i,
  },
  planner: { about: "add or read reminders and calendar events, and add notes" },
  mail: { about: "search and read the user's Gmail, and save draft mails and replies" },
  github: { about: "watch builds and deploys, and read pull requests and issues" },
  video: { about: "find and play YouTube videos, also when the user asks for a song without naming Spotify" },
  widgets: { about: "close, move or resize your own drawings, video and build cards, pause or resume the video, stop watching a build" },
  watch: {
    about: "watch and hear the screen along with the user, such as a lecture or a film, or stop, and look back at what was on and what was said",
    asks: /\b(?:(?:watch|listen)(?:ing)?\b.{0,40}\b(?:with me|along|together)|start watching|watch (?:my|the) screen)\b/i,
  },
  memory: { about: "save or correct a fact when the user asks you to remember it" },
  make_widget: {
    about: "write a widget that the user can tap, type into and keep: a list, a game, a quiz, a calculator, a timer, a simulation with sliders, a tracker, anything interactive",
    guide: WRITE_GUIDE,
  },
} satisfies Record<string, Group>;

export type GroupName = keyof typeof GROUPS;

/** The tool that opens groups. turn.ts runs it, because only the turn knows what is open. */
export const OPEN_TOOLS = "open_tools";
const openInput = z.object({ groups: z.array(z.string()).min(1).max(4) });

const guideOf = (name: GroupName): string | undefined => (GROUPS[name] as Group).guide;

/**
 * The groups that have at least one ability here. Without Gmail, say, nobody is told about mail. A guide
 * needs no ability of its own, but it doesn't bring open_tools along where nothing else has to be opened.
 */
export function groupsIn(abilities: Ability<any>[]): GroupName[] {
  if (!abilities.some(({ group }) => group)) return [];
  return (Object.keys(GROUPS) as GroupName[]).filter((name) => guideOf(name) || abilities.some(({ group }) => group === name));
}

/** The guides of these groups, to go with a question. */
export function guidesOf(names: Iterable<GroupName>): string {
  return [...names].flatMap((name) => guideOf(name) ?? []).map((guide) => `[For this answer:\n${guide}]\n\n`).join("");
}

/** open_tools as the model sees it, or undefined when there is nothing to open. */
export function openTool(abilities: Ability<any>[]): Tool | undefined {
  const names = groupsIn(abilities);
  if (names.length === 0) return undefined;
  return {
    name: OPEN_TOOLS,
    description:
      "Open more tools. You can do everything in this list, but you see a group's tools only after you open it. " +
      "Open every group the request needs in one call, then use its tools in the same answer.\n" +
      names.map((name) => `- ${name}: ${GROUPS[name].about}`).join("\n"),
    parameters: {
      type: "object",
      properties: { groups: { type: "array", items: { type: "string", enum: names }, minItems: 1, maxItems: 4 } },
      required: ["groups"],
      additionalProperties: false,
    },
  };
}

/** The groups that come with this question, so using them needs no extra call. */
export function alreadyOpen(abilities: Ability<any>[], question: string, usedLast: Iterable<GroupName> = [], widgets?: AbilityContext["widgets"], watching = false): Set<GroupName> {
  const last = new Set(usedLast);
  return new Set(
    groupsIn(abilities).filter((name) => {
      const { asks }: Group = GROUPS[name];
      return last.has(name) || asks?.test(question) || abilities.some(({ group, inUse }) => group === name && inUse?.(widgets, watching));
    }),
  );
}

/** Open what the model asked for. `opened` is new; `text` is what the model hears back. */
export function openGroups(abilities: Ability<any>[], input: unknown, open: ReadonlySet<GroupName>): { opened: GroupName[]; text: string } {
  const names = groupsIn(abilities);
  const asked = openInput.safeParse(input).data?.groups ?? [];
  const known = names.filter((name) => asked.includes(name));
  if (known.length === 0) return { opened: [], text: `Not done: there is no such group. The groups are: ${names.join(", ")}.` };
  const added = known.filter((name) => !open.has(name));
  if (added.length === 0) return { opened: [], text: `Already open: ${known.join(", ")}. You have all of it, so don't open it again. Do what the user asked now.` };
  const tools = abilities.filter(({ group }) => group && added.includes(group)).map(({ name }) => name);
  const guides = added.flatMap((name) => (guideOf(name) ? [`${name} is no tool but this guide. There is nothing more to open or to call for it: write your answer now, as it says.\n\n${guideOf(name)}`] : []));
  return {
    opened: added,
    text: [...(tools.length > 0 ? [`Open now: ${tools.join(", ")}. Go on with what the user asked, and don't mention opening anything.`] : []), ...guides].join("\n\n"),
  };
}
