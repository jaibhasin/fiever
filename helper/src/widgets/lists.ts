/**
 * Makes sure that Fiever never loses or doubles anything in a list when it changes a widget's values.
 *
 * Where it fits: keeper.ts asks it whenever the AI changes values, before anything is saved. An AI that writes a long list
 * again in a better order easily forgets an item or writes one twice, and nobody would notice until it is needed.
 *
 *   before  [milk, eggs, tea]
 *   after   [tea, milk]            ──▶ "$items would lose "eggs"."   nothing is saved, and the AI hears why
 *   after   [tea, milk, eggs]      ──▶ fine, only the order is new
 *
 * It compares what was there with what is there now, and knows nothing about what a list is for. Taking something
 * out and adding something have their own functions, so an action that uses them means it.
 */
import type { State } from "./program.ts";

type Json = unknown;
const text = (value: Json) => JSON.stringify(value);
const isObject = (value: Json): value is Record<string, Json> => typeof value === "object" && value !== null && !Array.isArray(value);
/** Things in a list often have an id. The one with the same id is the same thing, whatever else changed in it. */
const idOf = (value: Json) => (isObject(value) && value.id !== undefined ? text(value.id) : undefined);

/** What is not in the right number any more. */
interface Difference {
  lost: { name: string; item: Json }[];
  /** New in the list, though not always new in the widget: it may have moved here from another list. */
  added: { name: string; item: Json; isDouble: boolean }[];
}

/** What would go wrong if `after` were saved, in words for the AI. Empty when every item is still there once. */
export function listProblems(before: State, after: State, action: string): string[] {
  const found: Difference = { lost: [], added: [] };
  const steps = stepsOf(action);
  const means = (name: string, word: RegExp) => word.test((steps.get(name.split(".")[0]!) ?? []).join("\n"));
  for (const [name, value] of Object.entries(before)) compare(name, value, after[name], found, changeIn(name, value, after[name], steps.get(name) ?? []));
  return [
    ...notMoved(found).filter(({ name }) => !means(name, TAKES_OUT)).map(({ name, item }) => `${name} would lose ${short(item)}.`),
    // The same number twice in a list of results is fine when it was added on purpose. The same id never is.
    ...found.added.filter(({ name, item, isDouble }) => isDouble && (idOf(item) !== undefined || !means(name, ADDS))).map(({ name, item }) => `${name} would have ${short(item)} twice.`),
  ];
}

/** What is lost for good. Gone from one list and new in another, it only moved, and then it isn't `added` any more. */
function notMoved({ lost, added }: Difference): Difference["lost"] {
  return lost.filter(({ item }) => {
    const moved = added.findIndex((other) => text(other.item) === text(item) || (idOf(item) !== undefined && idOf(other.item) === idOf(item) && isStill(item, other.item)));
    if (moved < 0) return true;
    added.splice(moved, 1);
    return false;
  });
}

/**
 * Would this take back anything that is there: a tick, an item, or the words of one? New things and new ticks are fine.
 * For when nobody sees what Fiever does, so it is stricter than listProblems().
 */
export function undoes(before: Json, after: Json, isInList = false): boolean {
  if (before === true) return after !== true;
  if (Array.isArray(before)) {
    const left = Array.isArray(after) ? [...after] : [];
    return before.some((item) => {
      const still = left.findIndex((other) => !undoes(item, other, true));
      if (still >= 0) left.splice(still, 1);
      return still < 0;
    });
  }
  if (isObject(before)) return !isObject(after) || Object.entries(before).some(([key, value]) => (key === "id" && isInList ? text(after.id) !== text(value) : undoes(value, after[key], isInList)));
  return isInList && typeof before === "string" && before !== "" && after !== before;
}

/**
 * What the user has in lists and wouldn't see any more after the AI wrote the widget again. What a list starts with is
 * only in the program as long as nobody has touched it, so a new program can drop it. `before` and `after` are as below.
 */
export function goneAfter(before: State, after: State, saved: State): { name: string; items: string }[] {
  const found: Difference = { lost: [], added: [] };
  for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const [had, has] = [before, after].map((start) => (name in start && name in saved ? saved[name] : start[name]));
    compare(name, had ?? [], has, found, "others");
  }
  const lost = notMoved(found).filter(({ item }) => !isBlank(item));
  return [...new Set(lost.map(({ name }) => name))].map((name) => ({ name, items: shortList(lost.filter((one) => one.name === name).map(({ item }) => item)) }));
}

/** Such as a free square of a board: a place for something, and nothing that could get lost. */
const isBlank = (item: Json): boolean => item === "" || item === null || item === 0 || item === false || (isObject(item) && Object.entries(item).every(([key, value]) => key === "id" || isBlank(value)));

/**
 * What the AI wrote as the start of a list that already has things saved in it. The saved ones win, so nobody would ever
 * see these. `before` and `after` are what the old and the new program start with.
 */
export function neverShown(before: State, after: State, saved: State): { name: string; items: string }[] {
  return Object.entries(after).flatMap(([name, list]) => {
    const has = saved[name];
    if (!Array.isArray(list) || !Array.isArray(has)) return [];
    const known = new Set([has, before[name] ?? []].flat().map(text));
    const items = list.filter((item) => !known.has(text(item)));
    return items.length > 0 ? [{ name, items: shortList(items) }] : [];
  });
}

/** Written like this, the AI means to take something out: a filter, an empty list, back to the start. */
const TAKES_OUT = /@Filter\(|@Reset\(|,\s*\[\s*\]\s*\)/;
const ADDS = /@Concat\(/;

/** What the steps for a list do to the things in it: change just some, do the same to all, or put others there. */
type Change = "some" | "all" | "others";

function changeIn(name: string, before: Json, after: Json, steps: string[]): Change {
  const isIn = (code: string) => code.split(name).slice(1).some((rest) => !/^\w/.test(rest));
  if (steps.length === 0 || !steps.every((step) => isIn(step.replace(name, "")))) return "others"; // the first is the one it sets
  if (steps.some((step) => /@Replace\(\s*(?:\$|@Replace\()/.test(step))) return "some";
  if (!steps.some((step) => leavesSome(step, isIn))) return steps.every((step) => step.includes("@Each(")) ? "all" : "others";
  // It could have left some as they were, and didn't.
  const found: Difference = { lost: [], added: [] };
  compare(name, before, after, found, "all");
  const isAll = Array.isArray(before) && before.length > 1 && found.lost.filter((one) => one.name === name).length === before.length;
  return isAll ? "all" : "some";
}

/** `@Each($list, "x", x.id == 1 ? @Merge(x, {...}) : x)`: one side of a condition is the thing as it is, or `$list[i]`. */
function leavesSome(step: string, isIn: (code: string) => boolean): boolean {
  return [...step.matchAll(/,\s*"(\w+)"\s*,/g)].some(({ index, 1: letter }) => {
    const [source, rest] = [step.slice(step.lastIndexOf("@Each(", index), index), step.slice(index)];
    const asItIs = `(?:${letter}|\\$[\\w.]+\\[${letter}\\])\\s*`;
    const side = new RegExp(`\\?\\s*${asItIs}:|:\\s*${asItIs}\\)`).exec(rest)?.[0];
    return side !== undefined && isIn(source + side);
  });
}

/** The words of a thing, by name. A plain text is its own only word. */
const wordsOf = (item: Json) => (isObject(item) ? Object.entries(item) : [["", item] as const]).filter(([key, value]) => key !== "id" && typeof value === "string" && value !== "");

/**
 * Is this still the same thing, only changed? A list that is written out again counts its ids from 1 again, also when
 * other things are in it, and others can stand in the same places. So what makes a thing in `list` different from the
 * rest has to be there still: its name, and not a category that others have too.
 */
function isStill(before: Json, after: Json, list: Json[] = [before]): boolean {
  if (isBlank(before) || Array.isArray(before) || before === true) return true;
  const [had, has] = [wordsOf(before), new Map(wordsOf(after))];
  if (had.length === 0) return idOf(before) !== undefined;
  const own = had.filter(([key, value]) => list.filter((item) => new Map(wordsOf(item)).get(key) === value).length === 1);
  return (own.length > 0 ? own : had).every(([key, value]) => has.get(key) === value);
}

function compare(name: string, before: Json, after: Json, found: Difference, change: Change): void {
  if (isObject(before) && isObject(after)) {
    for (const [key, value] of Object.entries(before)) compare(`${name}.${key}`, value, after[key], found, change);
    return;
  }
  if (!Array.isArray(before)) return;
  const now: Json[] = Array.isArray(after) ? after : [];
  // 1. The same thing: first those that didn't move, then wherever it is now. On a board many are the same.
  const left = new Map(now.map((item, i) => [i, item]));
  const gone = new Map<number, Json>();
  const takeOne = (fits: (item: Json) => boolean) => {
    for (const [i, item] of left) if (fits(item)) return left.delete(i) && { item };
    return undefined;
  };
  const movedOrGone = [...before.entries()].filter(([i, item]) => !(left.has(i) && text(now[i]) === text(item) && left.delete(i)));
  movedOrGone.forEach(([i, item]) => {
    if (!takeOne((other) => text(other) === text(item))) gone.set(i, item);
  });
  // 2. The same thing, changed: the same id, or the same place in a list that is as long as before. And it has to
  // be that thing still, unless the AI changed just that one.
  for (const [i, item] of gone) {
    const id = idOf(item);
    const canBe = (other: Json) => change === "some" || (change === "all" && wordsOf(item).length === 0) || isStill(item, other, before);
    const changed = id !== undefined ? takeOne((other) => idOf(other) === id && canBe(other)) : now.length === before.length && left.has(i) && canBe(left.get(i)) ? { item: left.get(i) } : undefined;
    if (!changed) {
      found.lost.push({ name, item });
      continue;
    }
    if (id === undefined) left.delete(i);
    compare(name, item, changed.item, found, change); // a thing can have a list of its own
  }
  const had = new Set(before.map((item) => idOf(item) ?? text(item)));
  for (const item of left.values()) found.added.push({ name, item, isDouble: had.has(idOf(item) ?? text(item)) });
}

/** For each `$name`, the steps of an action that set it. */
function stepsOf(action: string): Map<string, string[]> {
  const steps = new Map<string, string[]>();
  const starts = [...action.matchAll(/@(?:Set|Reset)\(\s*(\$\w+)/g)];
  starts.forEach((start, i) => {
    const name = start[1]!;
    steps.set(name, [...(steps.get(name) ?? []), action.slice(start.index, starts[i + 1]?.index)]);
  });
  return steps;
}

const short = (item: Json) => (text(item).length > 80 ? `${text(item).slice(0, 80)}…` : text(item));
const shortList = (items: Json[]) => items.slice(0, 20).map(short).join(", ");
