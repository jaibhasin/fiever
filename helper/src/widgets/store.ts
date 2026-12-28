/**
 * The widgets the user keeps, as files: what the AI wrote, and what the user has put in.
 *
 * Where it fits: keeper.ts is the only one that uses it. One file for each widget, readable only by the user:
 *
 *   ~/Library/Application Support/Fiever/widgets/<id>.json
 *
 * A deleted widget stays on the disk for a week, so "no wait, bring my list back" still works. After that it is
 * really gone. A list can be worth a lot to someone, and speech is sometimes heard wrong.
 */
import { randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const Widget = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(60),
  /** What the AI wrote, in OpenUI Lang. */
  program: z.string(),
  /** The checks it wrote with it. See program.ts. */
  checks: z.array(z.string()),
  /** What is in it now: the program's `$variables`. */
  state: z.record(z.string(), z.unknown()),
  /**
   * It asked Fiever something, and that isn't done yet. It is saved, so nothing is lost when the app stops.
   * words: what it asked. turn: it was Fiever's turn, and no help for the user. failed: why it didn't work.
   */
  waiting: z.object({ words: z.string(), turn: z.boolean(), failed: z.string().optional() }).optional(),
  /** What was still wrong with it when the AI gave up. */
  problems: z.array(z.string()).optional(),
  /** When it was last made, changed or used, as an ISO date. */
  used: z.string(),
  pinned: z.boolean().optional(),
  deleted: z.string().optional(),
});
export type Widget = z.infer<typeof Widget>;

const KEEP_DELETED_MS = 7 * 24 * 60 * 60_000;
export const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export class WidgetStore {
  private readonly folder: string;
  private readonly now: () => Date;
  private readonly all = new Map<string, Widget>();

  constructor(folder: string, now = () => new Date()) {
    this.folder = folder;
    this.now = now;
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    chmodSync(folder, 0o700);
    for (const file of readdirSync(folder).filter((name) => name.endsWith(".json"))) {
      const widget = read(join(folder, file));
      if (!widget) continue; // damaged, or not ours: leave it alone
      if (widget.deleted && now().getTime() - Date.parse(widget.deleted) > KEEP_DELETED_MS) rmSync(join(folder, file), { force: true });
      else this.all.set(widget.id, widget);
    }
  }

  /** Pinned widgets first, with the one used last first in each group. */
  list(): Widget[] {
    return [...this.all.values()].filter(({ deleted }) => !deleted)
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.used.localeCompare(a.used));
  }

  get(id: string): Widget | undefined {
    const widget = this.all.get(id);
    return widget?.deleted ? undefined : widget;
  }

  /** By the name the user said, or a part of it that fits only one: "my list" is no name, "to do" is "To-do list". */
  find(name: string, among: Widget[] = this.list()): Widget | undefined {
    const said = plain(name);
    if (!said) return undefined;
    const exact = among.find((widget) => plain(widget.name) === said);
    if (exact) return exact;
    const close = among.filter((widget) => plain(widget.name).includes(said) || said.includes(plain(widget.name)));
    return close.length === 1 ? close[0] : undefined;
  }

  /** A name that no other widget has: "Quiz", then "Quiz 2". */
  freeName(name: string, except?: string): string {
    const wanted = name.trim().slice(0, except === undefined ? 50 : 60) || "Widget";
    const taken = new Set(this.list().filter(({ id }) => id !== except).map((widget) => plain(widget.name)));
    for (let n = 1; ; n++) {
      const suffix = n === 1 ? "" : ` ${n}`;
      const free = wanted.slice(0, 60 - suffix.length).trimEnd() + suffix;
      if (!taken.has(plain(free))) return free;
    }
  }

  newId(): string {
    return randomUUID();
  }

  save(widget: Omit<Widget, "used">): Widget {
    return this.write({ ...widget, used: this.now().toISOString() });
  }

  private write(saved: Widget): Widget {
    this.all.set(saved.id, saved);
    const file = join(this.folder, `${saved.id}.json`);
    // Written beside the file and then renamed, so a crash never leaves half a file.
    writeFileSync(`${file}.tmp`, JSON.stringify(saved), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
    return saved;
  }

  rename(id: string, name: string): Widget | undefined {
    const widget = this.get(id);
    const wanted = name.trim().slice(0, 60);
    if (!widget || !plain(wanted)) return undefined;
    return this.save({ ...widget, name: this.freeName(wanted, id) });
  }

  setPinned(id: string, pinned: boolean): Widget | undefined {
    const widget = this.get(id);
    if (!widget) return undefined;
    const { pinned: _, ...rest } = widget;
    return this.write(pinned ? { ...rest, pinned: true } : rest);
  }

  reset(id: string): Widget | undefined {
    const widget = this.get(id);
    if (!widget) return undefined;
    const { waiting: _, ...rest } = widget;
    return this.save({ ...rest, state: {} });
  }

  remove(id: string): void {
    const widget = this.get(id);
    if (widget) this.save({ ...widget, deleted: this.now().toISOString() });
  }

  /** Bring back a widget that was deleted in the last week. */
  restore(name: string): Widget | undefined {
    const gone = this.find(name, [...this.all.values()].filter(({ deleted }) => deleted));
    if (!gone) return undefined;
    const { deleted: _, waiting: _waiting, ...widget } = gone;
    return this.save({ ...widget, name: this.freeName(widget.name) });
  }
}

function read(file: string): Widget | undefined {
  try {
    return Widget.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return undefined;
  }
}
