// soon.ts: keeps a place free for a card that is still to come, so the ones before it never change shape.
// Fits in: src/main.ts passes every program through withPlaces() while an answer is arriving.
//
// Stories and numbers stand side by side, and share the width. Without this, the first of three would fill
// the row, then shrink to a half, then to a third, while its words wrap anew each time:
//
//   without   [      1      ]   then   [  1  ][  2  ]   then   [ 1 ][ 2 ][ 3 ]
//   with      [ 1 ]             then   [ 1 ][ 2 ]       then   [ 1 ][ 2 ][ 3 ]
//
// `Stack([n1, n2, n3])` names its parts before they are written, so we know how many will come. Each missing
// one gets a stand-in, `n3 = Soon("news")`: it can't be seen, it is no higher than nothing, and the real
// part takes its place. If that never comes, because the user interrupted, the place goes when the answer
// ends, and the cards around it slide into the room. The AI never writes Soon itself.

import { z } from "zod/v4";
import { defineComponent, type Component } from "../vendor/threejs-lang.mjs";
import { text } from "./cards.ts";

/** How a part shares a row: news and facts have a grid of their own, boxes are at least 240 px wide. */
type Kind = "news" | "fact" | "box" | "other";
const KINDS: Record<string, Kind> = { News: "news", Show: "news", Fact: "fact", Metric: "box", Card: "box", Table: "box" };

const STATEMENT = /^\s*\$?(\w+)\s*=\s*([A-Z]\w*)\(/;
const TEXT = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;
const STACK = /\bStack\(\s*\[/g;
const NAME = /^\w+$/;
const WRITTEN_OUT = /^([A-Z]\w*)\(/;
const DIRECTION = /^\s*,\s*["'](\w+)["']/;
const OPENS = "([{";
const CLOSES = ")]}";

interface Row {
  items: string[];
  direction?: string;
}

/**
 * Every stack that lists its parts, `Stack([a, Show(4), b], "row")`, also when it is written inside another
 * part. An item is a name, or a part written out in the list.
 */
function stacksIn(program: string): Row[] {
  // The words of a title can hold brackets and commas, or look like a stack. Blanked out, they keep their length.
  const plain = program.replace(TEXT, (words) => `"${" ".repeat(words.length - 2)}"`);
  const rows: Row[] = [];
  for (const found of plain.matchAll(STACK)) {
    const items: string[] = [];
    let [depth, from, at] = [0, found.index + found[0].length, found.index + found[0].length];
    for (; at < plain.length && depth >= 0; at++) {
      const sign = plain[at]!;
      if (OPENS.includes(sign)) depth++;
      else if (CLOSES.includes(sign)) depth--;
      if ((sign === "," && depth === 0) || depth < 0) {
        items.push(plain.slice(from, at).trim());
        from = at + 1;
      }
    }
    if (depth >= 0) continue; // the list never ends
    rows.push({ items: items.filter(Boolean), direction: DIRECTION.exec(program.slice(at))?.[1] });
  }
  return rows;
}

export const Soon: Component = defineComponent<HTMLElement>({
  name: "Soon",
  props: z.object({ kind: z.string() }),
  description: "Free room for a part that is still being written. Only the app uses it.",
  component: {
    kind: "html",
    create: () => document.createElement("div"),
    update(root, props) {
      const kind = text(props.kind);
      // A free place in a grid counts like the story or number that will stand there.
      root.className = `fv-soon fv-soon-${kind}${kind === "news" || kind === "fact" ? ` fv-${kind}` : ""}`;
      root.setAttribute("aria-hidden", "true");
    },
    dispose() {},
    node: (root) => root,
  },
});

function kindsIn(statements: string[]): Map<string, Kind> {
  const kinds = new Map<string, Kind>();
  for (const code of statements) {
    const [, name, component] = STATEMENT.exec(code) ?? [];
    if (name) kinds.set(name, KINDS[component!] ?? "other");
  }
  return kinds;
}

/** `program` with a stand-in for each part that is named but not shown. `waiting` are the ones already written. */
export function withPlaces(program: string, waiting: string[]): string {
  const shown = kindsIn(program.split("\n"));
  const written = kindsIn(waiting);
  const places = new Map<string, Kind>();
  for (const { items, direction } of stacksIn(program)) {
    const isThere = (item: string) => !NAME.test(item) || shown.has(item);
    if (!items.some(isThere)) continue; // nothing there yet that could change
    const isRow = direction === "row";
    let before: Kind = "other";
    for (const item of items) {
      const writtenOut = WRITTEN_OUT.exec(item)?.[1];
      // A part that isn't written yet is most likely one more of the same.
      const kind: Kind = writtenOut ? (KINDS[writtenOut] ?? "other") : (shown.get(item) ?? written.get(item) ?? before);
      before = kind;
      if (isThere(item)) continue;
      if (isRow || kind === "news" || kind === "fact") places.set(item, kind);
    }
  }
  if (places.size === 0) return program;
  return [program, ...[...places].map(([name, kind]) => `${name} = Soon("${kind}")`)].join("\n");
}
