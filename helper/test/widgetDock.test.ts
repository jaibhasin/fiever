import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { HelperMessage } from "../src/protocol.ts";
import { WidgetKeeper } from "../src/widgets/keeper.ts";
import { WidgetStore } from "../src/widgets/store.ts";

let folder: string;
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), "fiever-widget-dock-")); });
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const program = 'root = Card("List", [])';

function setup() {
  let time = 0;
  const store = new WidgetStore(folder, () => new Date(time++));
  const sent: HelperMessage[] = [];
  const keeper = new WidgetKeeper({
    store,
    send: (message) => void sent.push(message),
    partner: { model: () => { throw new Error("Unexpected model call"); }, say: () => {} },
  });
  const save = (name: string) => store.save({ id: store.newId(), name, program, checks: [], state: { $items: ["Milk"] } });
  return { store, keeper, sent, save };
}

it("renames persistently, trimming the name and only disambiguating other widgets", () => {
  const { store, save } = setup();
  const { id } = save("Shopping list");
  save("Tasks");
  expect(store.rename(id, "  SHOPPING LIST ")?.name).toBe("SHOPPING LIST");
  expect(store.rename(id, "Tasks")?.name).toBe("Tasks 2");
  const long = "a".repeat(60);
  save(long);
  expect(store.rename(id, long + " extra")?.name).toBe("a".repeat(58) + " 2");
  expect(store.rename(id, " \t ")).toBeUndefined();
  expect(store.rename(store.newId(), "Missing")).toBeUndefined();
  expect(new WidgetStore(folder).get(id)?.name).toBe("a".repeat(58) + " 2");
});

it.each(["🛒", "...?!", "🛒".repeat(30) + "Shopping"])("rejects the name %s when it would not be findable by voice", (name) => {
  const { store, save } = setup();
  const { id } = save("Shopping list");
  expect(store.rename(id, name)).toBeUndefined();
  expect(store.find("shopping")?.id).toBe(id);
  expect(store.find("unrelated")).toBeUndefined();
  expect(store.rename(id, "🛒 Groceries")?.name).toBe("🛒 Groceries");
  expect(store.find("groceries")?.id).toBe(id);
});

it("lists pinned widgets first without changing recency when pinning or unpinning", () => {
  const { store, save } = setup();
  const a = save("First");
  const b = save("Second");
  const c = save("Third");
  expect(store.setPinned(a.id, true)?.used).toBe(a.used);
  store.setPinned(b.id, true);
  expect(new WidgetStore(folder).list().map(({ id }) => id)).toEqual([b.id, a.id, c.id]);
  expect(store.setPinned(b.id, false)?.used).toBe(b.used);
  expect(new WidgetStore(folder).list().map(({ id }) => id)).toEqual([a.id, c.id, b.id]);
  expect(new WidgetStore(folder).get(b.id)).not.toHaveProperty("pinned");
  expect(store.setPinned(store.newId(), true)).toBeUndefined();
});

it("resets only the widget's state and waiting request", () => {
  const { store, save } = setup();
  const widget = save("Shopping");
  store.save({ ...widget, pinned: true, waiting: { words: "Help", turn: true } });
  expect(store.reset(widget.id)).toMatchObject({ id: widget.id, name: widget.name, program, pinned: true, state: {} });
  expect(new WidgetStore(folder).get(widget.id)).not.toHaveProperty("waiting");
  expect(store.reset(store.newId())).toBeUndefined();
});

it("updates the notch list and the title of an open widget without replacing its values", () => {
  const { keeper, sent, save } = setup();
  const { id } = save("Shopping");
  keeper.renameById(id, "Groceries");
  expect(sent.splice(0)).toEqual([{ type: "widgets", widgets: [{ id, name: "Groceries" }] }]);
  keeper.openById(id);
  sent.length = 0;
  keeper.renameById(id, "Errands");
  keeper.pinById(id, true);
  keeper.pinById(id, false);
  expect(sent).toEqual([
    { type: "widget.show", id, name: "Errands", program, writing: false },
    { type: "widgets", widgets: [{ id, name: "Errands" }] },
    { type: "widgets", widgets: [{ id, name: "Errands", pinned: true }] },
    { type: "widgets", widgets: [{ id, name: "Errands" }] },
  ]);
});

it("resets an open widget in place, then hides and removes it on delete", () => {
  const { keeper, store, sent, save } = setup();
  const { id } = save("Shopping");
  const drop = vi.spyOn(keeper.partner!, "drop");
  keeper.openById(id);
  keeper.wait(id, { words: "Help", turn: true });
  sent.length = 0;
  keeper.resetById(id);
  expect(keeper.isOpen(id)).toBe(true);
  expect(sent.splice(0)).toEqual([
    { type: "widget.show", id, name: "Shopping", program, writing: false, reset: true },
    { type: "widgets", widgets: [{ id, name: "Shopping" }] },
  ]);
  keeper.deleteById(id);
  keeper.changed(id, '{"$items":["Milk"]}');
  expect(sent).toEqual([{ type: "widget.hide", id }, { type: "widgets", widgets: [] }]);
  expect(keeper.isOpen(id)).toBe(false);
  expect(drop.mock.calls).toEqual([[id], [id]]);
  expect(new WidgetStore(folder).get(id)).toBeUndefined();
  expect(store.restore("Shopping")?.state).toEqual({});
});

it("restores a deleted widget's data without its abandoned request", () => {
  const { keeper, sent, save } = setup();
  const { id, state } = save("Shopping");
  keeper.wait(id, { words: "Help", turn: true });
  keeper.deleteById(id);
  const reopened = new WidgetStore(folder, () => new Date(1000)).restore("Shopping");
  expect(reopened).toMatchObject({ id, state });
  expect(reopened).not.toHaveProperty("waiting");

  const restarted = new WidgetKeeper({ store: new WidgetStore(folder), send: (message) => void sent.push(message) });
  sent.length = 0;
  restarted.openById(id);
  expect(sent[0]).toEqual({ type: "widget.show", id, name: "Shopping", program, state: JSON.stringify(state), writing: false });
});

it("does not open a closed widget when resetting it or send updates for invalid edits", () => {
  const { keeper, store, sent, save } = setup();
  const { id } = save("Shopping");
  keeper.resetById(id);
  expect(sent.splice(0)).toEqual([{ type: "widgets", widgets: [{ id, name: "Shopping" }] }]);
  const missing = store.newId();
  keeper.renameById(id, " ");
  keeper.renameById(missing, "Missing");
  keeper.pinById(missing, true);
  keeper.resetById(missing);
  keeper.deleteById(missing);
  expect(sent).toEqual([]);
});
