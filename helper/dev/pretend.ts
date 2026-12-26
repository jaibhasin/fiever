/**
 * For the scripts that try Fiever with a real model: everything around the model, but pretend, so nothing on the Mac
 * opens, plays or gets written. It can be built from an older version of the source too, to compare before and after.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The source of an older version, copied out of Git into a temporary folder. The repo stays as it is. */
export function sourceOf(commit: string): string {
  const folder = mkdtempSync(join(tmpdir(), "fiever-before-"));
  const root = fileURLToPath(new URL("../..", import.meta.url));
  // helper/vendor came later than the oldest versions that are worth comparing.
  const paths = ["helper/src", "helper/vendor", "helper/package.json"].filter((path) => execFileSync("git", ["ls-tree", commit, path], { cwd: root }).length > 0);
  const tar = execFileSync("git", ["archive", commit, ...paths], { cwd: root, maxBuffer: 1e9 });
  execFileSync("tar", ["-x", "-C", folder], { input: tar });
  symlinkSync(join(root, "helper", "node_modules"), join(folder, "helper", "node_modules"));
  return join(folder, "helper", "src");
}

/** All the tools of the real app, with ready answers. `wrote` hears the text of a draft mail. */
export async function pretendAbilities(src: string, { send, actions, wrote = () => {} }: { send: (message: any) => void; actions: unknown; wrote?: (body: string) => void }) {
  const { createAbilities } = await import(join(src, "abilities/index.ts"));
  const { walkthroughAbilities } = await import(join(src, "abilities/walkthrough.ts"));
  const { MemoryBook } = await import(join(src, "memory/book.ts"));
  const priya = {
    id: "m1", threadId: "t1", from: "Priya Shah <priya@example.com>", subject: "Dinner on Saturday",
    date: "Tue, 22 Dec 2026 15:10", snippet: "Saturday 26 December at 8 PM works for me, at Olive.",
  };
  return [
    ...createAbilities({
      search: () => ({
        search: async ({ kind, query }: { kind: string; query: string }) =>
          kind === "video"
            ? [{ title: "Avicii - Levels", source: "YouTube", text: "Official video", url: "https://www.youtube.com/watch?v=_ovdm2yX4MA" }]
            : [{ title: `About ${query}`, source: "Example", text: "A useful page.", url: "https://example.com" }],
      }),
      weather: () => ({
        forecast: async () => ({
          place: "Gurugram", now: 18, feels: 17, words: "Light rain", icon: "rain", high: 20, low: 11, rain: 80, unit: "C",
          days: [{ day: "Today", icon: "rain", high: 20, low: 11, rain: 80 }],
        }),
      }),
      city: () => "Gurugram",
      places: { find: async () => ({ error: "not_found" }) },
      send,
      builds: {
        github: () => ({ get: async (path: string) => (path.startsWith("user/repos") ? [{ full_name: "jaibhasin/fiever" }] : []) }),
        watcher: { latest: () => [], stop: () => 0, stopMatching: () => 0, watch: async () => undefined },
      },
      gmail: () => ({ search: async () => [priya], read: async () => ({ ...priya, to: "me@example.com", body: priya.snippet, messageId: "<m1>" }), draft: async ({ body }: { body: string }) => { wrote(body); return { id: "d1" }; } }),
      jobs: { list: () => [], start: () => ({ robot: "Mochi" }), stop: () => false },
      codingReady: async () => undefined,
      actions,
      memory: new MemoryBook(mkdtempSync(join(tmpdir(), "fiever-pretend-"))),
    }),
    ...walkthroughAbilities({ isOn: false, step: () => "Circled.", end: () => "Ended." }, () => ({ spoken: true })),
  ];
}
