/**
 * The abilities to watch a GitHub Actions build in a live card, and to stop watching.
 *
 * Where it fits: two of the abilities in index.ts. builds/watcher.ts does the watching and sends the
 * card to the Mac app; this file only picks the repository and tells the AI what the card says.
 *
 *   "watch my build"         ──▶ watch_builds()            ──▶ newest build among recent repositories
 *   "how's the fiever build" ──▶ watch_builds("fiever")    ──▶ checks again now, the same card updates
 *   "stop watching"          ──▶ stop_watching()
 */
import { z } from "zod";
import { GitHubProblem, type GitHub } from "../builds/github.ts";
import { BuildWatcher, chooseRepository, describe } from "../builds/watcher.ts";
import type { Ability } from "./types.ts";

const watchInput = z.object({
  repository: z
    .string()
    .trim()
    .max(140)
    .optional()
    .describe('The repository as the user said it: "owner/name" or just its name. Leave it out for their newest build'),
});
const stopInput = z.object({
  repository: z.string().trim().max(140).optional().describe("Leave it out to stop every watch"),
});

/** Words for the AI when GitHub can't be read. */
function problemText(error: unknown): string {
  if (!(error instanceof GitHubProblem)) throw error;
  switch (error.problem) {
    case "no_access":
      return "Not done: Fiever can't read GitHub yet. The user can add a GITHUB_TOKEN to Fiever's .env file, or install GitHub's gh tool and sign in with gh auth login. Tell them in one short sentence.";
    case "not_found":
      return "Not done: GitHub has no such repository, or it isn't visible to this account. Ask which repository they mean.";
    case "unavailable":
      return "It failed: GitHub didn't answer. Tell the user in one short sentence.";
  }
}

export function buildAbilities(deps: { github: () => GitHub; watcher: BuildWatcher }): Ability<any>[] {
  const watch: Ability<z.infer<typeof watchInput>> = {
    name: "watch_builds",
    group: "github",
    inUse: () => deps.watcher.latest().length > 0,
    description: "Show the newest GitHub Actions build of a repository in a live card that updates itself.",
    input: watchInput,
    rules: `watch_builds: for "watch my build", "is the build passing", "how's the deploy going" and the like. It opens a live card under the menu bar that keeps updating, and turns green or red when the build ends. Answer in one or two short sentences with the state and the job that matters, and draw nothing yourself. Call it again for "how's it going now".`,
    async run({ repository }, { signal }) {
      let chosen: string | undefined;
      try {
        const choice = await chooseRepository(deps.github(), repository, signal);
        if ("ask" in choice) return `Two or more repositories match: ${choice.ask.join(", ")}. Ask which one.`;
        if ("none" in choice) {
          return choice.none.length
            ? `No build found${repository ? ` for "${repository}"` : ""}. The user's recent repositories are: ${choice.none.join(", ")}. Ask which one.`
            : "No repositories were found for this GitHub account.";
        }
        chosen = choice.repo;
        const widget = await deps.watcher.watch(choice.repo, signal);
        if (!widget) return `${choice.repo} has no GitHub Actions builds yet. Fiever keeps an eye on it and shows a card when one starts.`;
        return `${describe(widget)} The live card is on screen and updates itself.`;
      } catch (error) {
        signal.throwIfAborted();
        // The watch is named after the repository GitHub knows ("jai/fiever"), not the words said.
        if (chosen) deps.watcher.stop(`build:${chosen}`);
        return problemText(error);
      }
    },
  };

  const stop: Ability<z.infer<typeof stopInput>> = {
    name: "stop_watching",
    group: "github",
    description: "Stop updating build cards.",
    input: stopInput,
    rules: `stop_watching: when the user wants no more build updates. The cards stay until they close them.`,
    async run({ repository }, { signal }) {
      signal.throwIfAborted();
      if (repository) {
        const id = deps.watcher.latest().find((w) => w.id.toLowerCase().endsWith(repository.toLowerCase()))?.id;
        return id && deps.watcher.stop(id) ? "Stopped." : "That repository wasn't being watched.";
      }
      const stopped = deps.watcher.stop();
      return stopped ? "Stopped." : "Nothing was being watched.";
    },
  };
  return [watch, stop];
}
