/**
 * Watching along: what the model is told and shown, and looking back at what was on earlier. Which
 * pictures are worth keeping is decided on the Mac (app/Tests/FieverCoreTests/Watch).
 */
import { describe, expect, it } from "vitest";
import { AppActions } from "../src/actions/appActions.ts";
import { runAbility } from "../src/abilities/index.ts";
import { ResultMemory } from "../src/abilities/results.ts";
import { watchAbilities } from "../src/abilities/watch.ts";
import type { ChatImage } from "../src/models/types.ts";
import type { HelperMessage } from "../src/protocol.ts";
import { describeScreen } from "../src/screen.ts";
import type { ScreenInfo } from "../src/screen.ts";
import { AppWatch, clock, noteAboutWatching, seconds, type WatchNews, type WatchedPicture } from "../src/watch/appWatch.ts";

const news: WatchNews = {
  seconds: 754,
  kept: 21,
  recent: [
    { jpeg: "AAAA", times: [{ from: 190, to: 245.6 }, { from: 600, to: 640 }] },
    { jpeg: "BBBB", times: [{ from: 700.2, to: 700.2 }] },
  ],
};
const watching: ScreenInfo = { status: "shown", app: "Safari", images: [{ jpeg: "CCCC" }], watch: news };

describe("times", () => {
  it("reads and writes them like a player does", () => {
    expect([0, 59.9, 245, 3729].map(clock)).toEqual(["0:00", "0:59", "4:05", "1:02:09"]);
    expect(["0:00", "4:05", "1:02:09", " 90:00 "].map(seconds)).toEqual([0, 245, 3729, 5400]);
    expect(["", "4", "4:5", "4:75", "soon", "-1:00"].map(seconds)).toEqual(Array(6).fill(undefined));
  });
});

describe("a question while watching along", () => {
  it("shows what was on before, oldest first, and the screen now last", () => {
    const { images } = describeScreen(watching, "What was that?");
    expect(images.map(({ jpeg }) => jpeg)).toEqual(["AAAA", "BBBB", "CCCC"]);
    expect(images.map(({ caption }) => caption)).toEqual([
      "Watched earlier: on the screen from 3:10 to 4:05, and from 10:00 to 10:40 (now is 12:34).",
      "Watched earlier: on the screen at 11:40 (now is 12:34).",
      "Snapshot 1 of 1. The screen when the user finished speaking.",
    ]);
  });

  it("says since when, that more is kept, and that it can't hear", () => {
    const note = noteAboutWatching(news);
    expect(note).toContain("for 12:34");
    expect(note).toContain("The first 2 pictures are what was on just before");
    expect(note).toContain("21 pictures are kept");
    expect(note).toContain("can't hear the sound");
    expect(note).not.toContain("black");
    expect(describeScreen(watching, "What was that?").content).toContain("[From the app: Safari is in front. You have been watching");
  });

  it("is honest about a player that hides its picture", () => {
    expect(noteAboutWatching({ ...news, black: true })).toContain("say plainly that you can't see it");
  });

  it("promises nothing to look back at when nothing more was kept", () => {
    const note = noteAboutWatching({ seconds: 4, kept: 0, recent: [] });
    expect(note).not.toContain("look_back");
    expect(note).not.toContain("The first");
  });

  it("passes no picture on when snapshots are off", () => {
    expect(describeScreen({ status: "off", images: [], watch: news }, "Hi").images).toEqual([]);
  });

  it("changes nothing for a question without it", () => {
    const { content, images } = describeScreen({ status: "shown", app: "Safari", images: [{ jpeg: "CCCC" }] }, "Hi");
    expect(content).toBe("[From the app: Safari is in front.]\n\nThe user said: Hi");
    expect(images).toHaveLength(1);
  });
});

/** The two abilities on a pretend Mac that answers with `picture`. */
function setup(picture?: WatchedPicture, answers = true) {
  const sent: HelperMessage[] = [];
  const actions = new AppActions((message) => {
    sent.push(message);
    if (message.type === "app.do") queueMicrotask(() => actions.answer({ type: "app.did", id: message.id, status: "done" }));
  }, "");
  const pictures: AppWatch = new AppWatch((message) => {
    sent.push(message);
    if (answers && message.type === "watch.look") queueMicrotask(() => pictures.answer({ type: "watch.looked", id: message.id, ...(picture ? { picture } : {}) }));
  }, "");
  const stop = new AbortController();
  const images: ChatImage[] = [];
  const run = (name: string, input: unknown) =>
    runAbility(watchAbilities({ actions, pictures }), { name, input }, { signal: stop.signal, turnId: "t1", results: new ResultMemory(), images });
  return { sent, run, images, stop, pictures };
}

describe("watch_along", () => {
  it("asks the app to start and to stop", async () => {
    const { run, sent } = setup();
    expect(await run("watch_along", { on: true })).toBe("Done.");
    await run("watch_along", { on: false });
    expect(sent.flatMap((message) => (message.type === "app.do" ? [message.action] : []))).toEqual([{ kind: "watch", on: true }, { kind: "watch", on: false }]);
  });
});

describe("look_back", () => {
  it("gives one picture in full size for a short stretch", async () => {
    const { run, sent, images } = setup({ jpeg: "DDDD", times: [{ from: 180, to: 250 }] });
    expect(await run("look_back", { from: "3:00", to: "3:10" })).toContain("What was on from 3:00 to 4:10, in full size.");
    expect(sent).toEqual([{ type: "watch.look", id: "w1", from: 180, to: 190 }]);
    expect(images).toEqual([{ jpeg: "DDDD", caption: "What you looked back at." }]);
  });

  it("gives a sheet for a long one, whichever way round the times are", async () => {
    const { run, sent } = setup({ jpeg: "DDDD", times: [{ from: 0, to: 50 }, { from: 60, to: 90 }] });
    expect(await run("look_back", { from: "12:00", to: "0:00" })).toContain("2 pictures, oldest first");
    expect(sent[0]).toMatchObject({ from: 0, to: 720 });
  });

  it("says so when nothing was kept, or a time makes no sense", async () => {
    const { run, images, sent } = setup();
    expect(await run("look_back", { from: "0:00", to: "1:00" })).toContain("Nothing was kept from then");
    expect(await run("look_back", { from: "early", to: "1:00" })).toContain("Not done");
    expect(images).toEqual([]);
    expect(sent).toHaveLength(1);
  });

  it("stops waiting when the user interrupts, and ignores an answer that comes late", async () => {
    const { run, stop, pictures, images } = setup(undefined, false);
    const looking = run("look_back", { from: "0:00", to: "1:00" });
    stop.abort();
    await expect(looking).rejects.toThrow();
    pictures.answer({ type: "watch.looked", id: "w1", picture: { jpeg: "DDDD", times: [{ from: 0, to: 1 }] } });
    expect(images).toEqual([]);
  });
});
