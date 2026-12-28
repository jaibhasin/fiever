import { describe, expect, it } from "vitest";
import { Asking, inSentence, wordsOf, type Part, type Report } from "../src/asking.ts";

function setup() {
  const posts: Report[] = [];
  const offers: (Part | null)[] = [];
  const timers = new Set<() => void>();
  const asking = new Asking({
    post: (report) => void posts.push(report),
    offer: (part) => void offers.push(part),
    later: (_, run) => {
      timers.add(run);
      return () => void timers.delete(run);
    },
  });
  asking.drawn('root = Stack([fig])\nfig = Figure("Engine", [body, blades, b1])\nl = Label(blades, "Main \\"fan\\"")\nbody = Cyl(1)');
  return { asking, posts, offers, timers };
}

describe("asking about a part of a drawing", () => {
  it("offers to ask, and tells Fiever what \"this\" is", () => {
    const t = setup();
    t.asking.tap(["body"]);
    expect(t.offers).toEqual([{ id: "body", words: "body" }]);
    expect(t.posts).toEqual([{ note: 'The user tapped the body (body), so "this" may mean that part.' }]);
    t.asking.ask();
    expect(t.posts[1]).toMatchObject({ did: "tapped the body and wants to know about it" });
  });

  it("calls a part what its label says, before the name of its statement", () => {
    const t = setup();
    expect(t.asking.find(["b1", "blades", "fig"])).toEqual({ id: "blades", words: 'main "fan"' });
    expect(t.asking.find(["b1", "body"])).toEqual({ id: "body", words: "body" });
    expect(t.asking.find(["b1"])).toBeUndefined(); // b1 says nothing to anybody
    expect(t.asking.parts).toEqual([{ id: "blades", words: 'Main "fan"' }]);
  });

  it("lets go after a tap beside everything, after a while, and with another drawing", () => {
    const t = setup();
    for (const letGo of [() => t.asking.tap([]), () => t.timers.forEach((run) => run()), () => t.asking.forget()]) {
      t.asking.tap(["blades"]);
      letGo();
      expect(t.offers.at(-1)).toBeNull();
      expect(t.posts.at(-1)).toEqual({ note: "" });
    }
    const { length } = t.posts;
    t.asking.tap([]);
    t.asking.ask();
    expect(t.posts).toHaveLength(length); // nothing was chosen, so there is nothing to say
  });
});

it("reads names as words", () => {
  expect(["fuelPump2", "left_wing", "b1", "xyz", "rpm"].map(wordsOf)).toEqual(["fuel pump", "left wing", undefined, "xyz", undefined]);
  expect(["Main vein", "DNA", "pH"].map(inSentence)).toEqual(["main vein", "DNA", "pH"]);
});
