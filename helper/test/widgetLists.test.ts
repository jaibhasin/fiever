/** Tests for keeping lists whole when Fiever changes a widget's values (widgets/lists.ts). */
import { expect, it } from "vitest";
import { listProblems } from "../src/widgets/lists.ts";

const items = [{ id: 1, text: "Milk" }, { id: 2, text: "Eggs" }, { id: 3, text: "Tea" }];
const [milk, eggs, tea] = items;
const noIds = [{ text: "Milk", done: false }, { text: "Eggs", done: false }];
const sorted = [{ text: "Milk", kind: "Food" }, { text: "Eggs", kind: "Food" }];
const withIds = (list: object[]) => list.map((item, i) => ({ id: i + 1, ...item }));

it.each([
  ["another order", { $l: ["a", "b", "c"] }, { $l: ["c", "a", "b"] }, "@Set($l, @Each([2, 0, 1], \"i\", $l[i]))"],
  ["another order, with one of them changed", { $l: items }, { $l: [tea, { ...milk, done: true }, eggs] }, "@Set($l, [...])"],
  ["one changed where it is", { $l: ["a", "b"] }, { $l: ["a", "B"] }, "@Set($l, @Replace($l, 1, \"B\"))"],
  ["a square of a board", { $l: ["", "", "X"] }, { $l: ["X", "", "X"] }, "@Set($l, @Replace($l, 0, \"X\"))"],
  ["one more", { $l: ["a"] }, { $l: ["a", "b"] }, "@Set($l, @Concat($l, \"b\"))"],
  ["the same result again, added on purpose", { $l: [12, 9] }, { $l: [12, 9, 12] }, "@Set($l, @Concat($l, 12))"],
  ["one taken out on purpose", { $l: items }, { $l: [milk, tea] }, "@Set($l, @Filter($l, \"id\", \"!=\", 2))"],
  ["emptied on purpose", { $l: ["a"] }, { $l: [] }, "@Set($l, [])"],
  ["moved to another list", { $a: ["x", "y"], $b: ["z"] }, { $a: ["y"], $b: ["z", "x"] }, '@Set($a, ["y"])\n@Set($b, ["z", "x"])'],
  ["things that were double before", { $l: ["a", "a", "b"] }, { $l: ["b", "a", "a"] }, "@Set($l, [...])"],
  ["free squares of a board that is written out", { $l: ["", "X", ""] }, { $l: ["O", "X", ""] }, '@Set($l, ["O", "X", ""])'],
  ["switches that are written out", { $l: [true, false] }, { $l: [false, true] }, "@Set($l, [false, true])"],
  ["rows of a board that are written out", { $l: [["", "X"], ["", ""]] }, { $l: [["", "X"], ["O", ""]] }, '@Set($l, [["", "X"], ["O", ""]])'],
  ["things without ids that are ticked", { $l: noIds }, { $l: noIds.map((item) => ({ ...item, done: true })) }, "@Set($l, [...])"],
  ["one thing without an id renamed", { $l: noIds }, { $l: [{ text: "Oat milk", done: false }, noIds[1]] }, '@Set($l, @Replace($l, 0, @Merge($l[0], {text: "Oat milk"})))'],
  ["another category for all, written out", { $l: sorted }, { $l: sorted.map((item) => ({ ...item, kind: "Shop" })) }, "@Set($l, [...])"],
  ["values that are no list", { $n: 1, $s: "x" }, { $n: 2, $s: "y" }, "@Set($n, 2)"],
])("lets through %s", (_, before, after, action) => {
  expect(listProblems(before, after, action)).toEqual([]);
});

it.each([
  ["one forgotten", { $l: ["a", "b", "c"] }, { $l: ["c", "a"] }, ['$l would lose "b".']],
  ["one twice", { $l: ["a", "b"] }, { $l: ["b", "a", "b"] }, ['$l would have "b" twice.']],
  ["one twice in place of another", { $l: items }, { $l: [tea, tea, milk] }, ['$l would lose {"id":2,"text":"Eggs"}.', '$l would have {"id":3,"text":"Tea"} twice.']],
  ["the same id with other words", { $l: items }, { $l: [...items, { id: 1, text: "Oat milk" }] }, ['$l would have {"id":1,"text":"Oat milk"} twice.']],
  ["one written wrongly in another order", { $l: ["Milk", "Eggs", "Tea"] }, { $l: ["Tea", "Mlik", "Eggs"] }, ['$l would lose "Milk".']],
  ["plain texts with others in their places", { $l: ["Milk", "Eggs"] }, { $l: ["Bread", "Tea"] }, ['$l would lose "Milk".', '$l would lose "Eggs".']],
  ["one plain text with another in its place", { $l: ["Milk", "Eggs"] }, { $l: ["Milk", "Tea"] }, ['$l would lose "Eggs".']],
  ["plain numbers with others in their places", { $l: [12, 30] }, { $l: [5, 6] }, ["$l would lose 12.", "$l would lose 30."]],
  ["things without ids with others in their places", { $l: noIds }, { $l: [{ text: "Bread", done: false }, { text: "Tea", done: false }] }, ['$l would lose {"text":"Milk","done":false}.', '$l would lose {"text":"Eggs","done":false}.']],
  ["things without ids and without words", { $l: [{ amount: 12 }] }, { $l: [{ amount: 5 }] }, ['$l would lose {"amount":12}.']],
  ["others that only have the category in common", { $l: sorted }, { $l: [{ text: "Bread", kind: "Food" }, { text: "Tea", kind: "Food" }] }, ['$l would lose {"text":"Milk","kind":"Food"}.', '$l would lose {"text":"Eggs","kind":"Food"}.']],
  ["others with the same ids and the category in common", { $l: withIds(sorted) }, { $l: withIds([{ text: "Milk", kind: "Food" }, { text: "Tea", kind: "Food" }]) }, ['$l would lose {"id":2,"text":"Eggs","kind":"Food"}.', '$l would have {"id":2,"text":"Tea","kind":"Food"} twice.']],
  ["a list inside a thing", { $l: [{ id: 1, sub: ["a", "b"] }] }, { $l: [{ id: 1, sub: ["b"] }] }, ['$l.sub would lose "a".']],
  ["a list inside a group", { $g: { x: ["a", "b"] } }, { $g: { x: ["a"] } }, ['$g.x would lose "b".']],
  ["a list that became something else", { $l: ["a"] }, { $l: null }, ['$l would lose "a".']],
])("stops %s", (_, before, after, problems) => {
  expect(listProblems(before, after, "@Set($l, [...])\n@Set($g, {...})")).toEqual(problems);
});

it("looks at the steps of each list by themselves", () => {
  const action = '@Set($a, @Filter($a, "", "!=", "x"))\n@Set($b, ["q"])';
  expect(listProblems({ $a: ["x"], $b: ["p", "q"] }, { $a: [], $b: ["q"] }, action)).toEqual(['$b would lose "p".']);
});
