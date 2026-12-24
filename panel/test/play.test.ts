import { beforeEach, describe, expect, it } from "vitest";
import { Pacer } from "../src/pacer.ts";
import { Play, wordsOf, type PlayHost, type Report, type Status } from "../src/play/play.ts";

/** A pretend page: it plays answers through the real pacer, and time passes only when asked. */
class Page {
  posts: Report[] = [];
  statuses: (Status | null)[] = [];
  flashes: string[] = [];
  landed: string[] = [];
  offers: (string | null)[] = [];
  program = "";
  private raw = "";
  private timers: { at: number; run: () => void }[] = [];
  private now = 0;
  readonly host: PlayHost = {
    post: (report) => this.posts.push(report),
    redraw: () => this.show(this.raw),
    status: (status) => this.statuses.push(status),
    flash: (ids, tone) => this.flashes.push(`${tone}: ${ids.join(" ")}`),
    land: (id) => this.landed.push(id),
    offer: (about) => this.offers.push(about?.words ?? null),
    later: (ms, run) => {
      const timer = { at: this.now + ms, run };
      this.timers.push(timer);
      return () => (this.timers = this.timers.filter((t) => t !== timer));
    },
  };
  readonly play = new Play(this.host);
  private readonly pacer = new Pacer((p) => this.show(p), undefined, () => this.play.forget(), (code, isNew) => this.play.reveal(code, isNew));

  private show(raw: string): void {
    this.raw = raw;
    this.program = this.play.program(raw);
    this.play.drawn();
  }
  /** One whole answer, spoken in one sentence. */
  answer(...codes: string[]): void {
    this.pacer.start();
    codes.forEach((code) => this.pacer.draw(0, code));
    this.pacer.lineStarted(0, 0);
    this.pacer.finish();
    this.play.settled();
  }
  wait(ms: number): void {
    this.now += ms;
    const due = this.timers.filter(({ at }) => at <= this.now);
    this.timers = this.timers.filter(({ at }) => at > this.now);
    due.forEach(({ run }) => run());
  }
  get status(): Status | null {
    return this.statuses.at(-1) ?? null;
  }
  get asked(): string[] {
    return this.posts.flatMap(({ did }) => (did ? [did] : []));
  }
}

let page: Page;
beforeEach(() => (page = new Page()));
const NOUGHTS = ["root = Stack([fig])", 'fig = Figure("Noughts and crosses", [board])', "board = Board({cols: 3, rows: 3, line: 3})"];
const tapSquare = (cell: number) => page.play.tap({ ids: [`board_c${cell}`, "board"] });

describe("noughts and crosses", () => {
  beforeEach(() => page.answer(...NOUGHTS));

  it("turns the Board line into squares, seen from above", () => {
    expect(page.program).not.toContain("Board(");
    expect(page.program).toContain('fig = Figure("Noughts and crosses", [board], {tilt: 47})');
    expect(page.program.match(/board_c\d = Box/g)).toHaveLength(9);
    expect(page.status).toMatchObject({ text: "Your turn", thinking: false, undo: false });
  });

  it("puts the user's piece down at once and asks Fiever for its move", () => {
    tapSquare(4);
    expect(page.program).toContain("board_p1_0 = ");
    expect(page.landed).toEqual(["board_p1_0"]);
    expect(page.asked).toEqual(["played b2"]);
    expect(page.posts.at(-1)!.note).toContain("It is YOUR turn");
    expect(page.status).toMatchObject({ text: "Fiever's turn", thinking: true });
  });

  it("plays Fiever's move when its sentence is spoken", () => {
    tapSquare(4);
    page.answer('play1 = Move("a1")');
    expect(page.program).toContain("board_p1_1 = ");
    expect(page.status).toMatchObject({ text: "Your turn", undo: true });
    page.wait(1000);
    expect(page.posts.at(-1)!.note).toContain("Rows from the top: O../.X./...");
  });

  it("ignores taps while it is Fiever's turn, however quick", () => {
    tapSquare(4);
    tapSquare(0);
    tapSquare(4);
    expect(page.asked).toEqual(["played b2"]);
    expect(page.program).not.toContain("board_p1_1");
    expect(page.flashes).toEqual(["wrong: board_c0", "wrong: board_c4"]);
  });

  it.each([["a taken square", 'play1 = Move("b2")'], ["a square that isn't there", 'play1 = Move("z9")'], ["nothing at all", "play1 = Move()"]])(
    "plays a good move itself when the AI names %s",
    (_, code) => {
      tapSquare(4);
      page.answer(code);
      expect(page.program).toContain("board_p1_1 = ");
      expect(page.status!.text).toBe("Your turn");
    },
  );

  it("never lets the AI move out of turn", () => {
    page.answer('play1 = Move("a1")');
    page.wait(1000);
    expect(page.program).not.toContain("board_p1_0");
  });

  it("moves by itself when the answer never came", () => {
    tapSquare(4);
    page.play.settled(); // no internet
    expect(page.program).not.toContain("board_p1_1");
    page.wait(1000);
    expect(page.program).toContain("board_p1_1 = ");
  });

  it("takes a move said aloud like a tap", () => {
    page.answer('play1 = Move("b2", "user")', 'play2 = Move("c3")');
    page.wait(1000);
    expect(page.posts.at(-1)!.note).toContain("Rows from the top: .../.X./..O");
    expect(page.asked).toEqual([]); // the answer to the words is going on already
  });

  it("takes back a move, by the button or by voice", () => {
    tapSquare(4);
    page.play.undo();
    expect(page.program).toContain("board_p1_0"); // not while Fiever is thinking about it
    page.answer('play1 = Move("a1")');
    page.play.undo();
    expect(page.program).not.toContain("board_p1_0");
    tapSquare(8);
    page.answer('play2 = Move("undo")');
    expect(page.status).toMatchObject({ text: "Your turn", undo: false });
  });

  it("says who won, and offers another game", () => {
    for (const [mine, theirs] of [[0, "a2"], [1, "b2"]] as const) {
      tapSquare(mine);
      page.answer(`play1 = Move("${theirs}")`);
    }
    tapSquare(2);
    expect(page.asked.at(-1)).toBe("played c1, and won the game");
    expect(page.status).toEqual({ text: "You win", tone: "good", again: true });
    page.play.settled();
    page.wait(1000);
    expect(page.program.match(/board_p1_\d = /g)).toHaveLength(5); // nobody moves after the end
    page.play.again();
    expect(page.program).not.toMatch(/board_p\d_\d = /);
    expect(page.status!.text).toBe("Your turn");
  });

  it("asks Fiever to begin again when it goes first", () => {
    page.answer("root = Stack([fig])", 'fig = Figure("Game", [board])', 'board = Board({first: "fiever"})', 'play1 = Move("b2")');
    expect(page.program).toContain("board_p1_0 = ");
    expect(page.landed).toEqual(["board_p1_0"]);
    page.play.again();
    expect(page.asked.at(-1)).toContain("you go first");
  });

  it("keeps the game while the AI changes the look of it", () => {
    tapSquare(4);
    page.answer('play1 = Move("a1")', 'board = Board({cols: 3, rows: 3, line: 3, userColor: "#FFD700"})', 'lamp = Sphere(0.2)');
    expect(page.program).toContain("paint:#FFD700");
    expect(page.program.match(/board_p1_\d = /g)).toHaveLength(2);
  });

  it("starts clean when another drawing takes its place", () => {
    tapSquare(4);
    page.answer("root = Stack([fig])", 'fig = Figure("Heart", [heart])', "heart = Sphere(1)");
    page.wait(1000);
    expect(page.status).toBeNull();
    expect(page.play.note()).toBe("");
    expect(page.program).not.toContain("board");
  });
});

describe("other boards", () => {
  it("lets a tap anywhere in a column drop a piece", () => {
    page.answer("root = Stack([fig])", 'fig = Figure("Connect four", [board])', "board = Board({cols: 7, rows: 6, line: 4, drop: true})");
    tapSquare(3); // the very top
    expect(page.asked).toEqual(["played d6"]);
    page.answer('play1 = Move("d")');
    page.wait(1000);
    expect(page.play.note()).toContain("Last move: you, d5.");
  });

  it("finds a figure for a board that was put straight on the page", () => {
    page.answer("root = Stack([board])", "board = Board({cols: 3, rows: 3, line: 3})");
    expect(page.program).toContain("root = Stack([board_fig])");
    expect(page.program).toContain('board_fig = Figure("", [board], {tilt: 47})');
  });
});

const HEART = [
  "root = Stack([fig])", 'fig = Figure("Heart", [chamber, aorta, valve, lA, lV])', "chamber = Sphere(1)", "aorta = Tube([[0, 0, 0], [0, 1, 0]], 0.2)",
  "valve = Torus(0.3, 0.1)", 'lA = Label(aorta, "Aorta", {side: "left"})', 'lV = Label(valve, "Heart valve")',
];

describe("find the part", () => {
  beforeEach(() => page.answer(...HEART, 'play1 = Find(aorta, "Where does the blood leave?")'));

  it("shows the question under the drawing", () => {
    expect(page.program).not.toContain("Find(");
    expect(page.status!.text).toBe("Where does the blood leave?");
  });

  it("knows right from wrong before the AI hears of it", () => {
    page.play.tap({ ids: ["valve"] });
    expect(page.flashes).toEqual(["wrong: valve"]);
    expect(page.asked).toEqual(["tapped the heart valve, which is not it"]);
    page.play.settled();
    page.play.tap({ ids: ["aorta"] });
    expect(page.flashes.at(-1)).toBe("right: aorta");
    expect(page.asked.at(-1)).toBe("tapped the aorta, which is right");
    expect(page.posts.at(-1)!.note).toContain("with 1 wrong tap");
    expect(page.status).toMatchObject({ text: "Found it", tone: "good" });
  });

  it("counts a tap on an inner piece for the whole part", () => {
    page.answer('play2 = Find(chamber, "Where is the blood pushed?")');
    page.play.tap({ ids: ["fibre", "chamber"] });
    expect(page.flashes).toEqual(["right: chamber"]);
  });

  it("takes several parts in the right order, and speaks only at the end or after a mistake", () => {
    page.answer('play2 = Find([chamber, valve, aorta], "Follow the blood")');
    expect(page.status!.text).toBe("Follow the blood  0 of 3");
    page.play.tap({ ids: ["chamber"] });
    page.play.tap({ ids: ["valve"] });
    expect(page.asked).toEqual([]);
    expect(page.status!.text).toBe("Follow the blood  2 of 3");
    page.play.tap({ ids: ["aorta"] });
    expect(page.asked).toEqual(["tapped the aorta, which is right"]);
  });

  it("takes a tap on a label for its part", () => {
    page.play.tapLabel("Aorta");
    expect(page.flashes).toEqual(["right: aorta"]);
  });
});

describe("switches and sliders", () => {
  beforeEach(() => page.answer(...HEART, "$rate = 60"));

  it("reports the values once they come to rest", () => {
    page.wait(1000);
    page.posts = [];
    for (const rate of [70, 80, 90, 100]) page.play.state({ $rate: rate, form: "ignored" });
    expect(page.posts).toEqual([]);
    page.wait(1000);
    expect(page.posts).toEqual([{ note: "Values now: $rate = 100." }]);
  });

  it("lets Fiever move a value the user has set, once", () => {
    page.play.state({ $rate: 100 });
    page.play.takeForced();
    page.answer("$rate = 60");
    expect(page.play.takeForced()).toEqual({ $rate: 60 });
    expect(page.play.takeForced()).toBeUndefined();
    expect(page.play.allValues()).toEqual({ $rate: 60 });
  });

  it("does not force the values of a new drawing", () => {
    page.answer(...HEART, "$rate = 60");
    expect(page.play.takeForced()).toBeUndefined();
  });

  it("runs a part's own action, and hints only until the first touch", () => {
    page.answer('knob = Sphere(1, [0, 0, 0], "gold", {}, @Set($rate, 90))');
    expect(page.status).toMatchObject({ text: "Tap or slide to try it" });
    let ran = 0;
    page.play.tap({ ids: ["knob"], act: () => ran++ });
    expect(ran).toBe(1);
    expect(page.status).toBeNull();
    expect(page.offers.filter(Boolean)).toEqual([]);
  });

  it("passes on only words for Fiever, never a link or another action", () => {
    page.play.action({ type: "open_url", humanFriendlyMessage: "https://example.com" });
    page.play.action({ type: "CopyToClipboard", humanFriendlyMessage: "secret" });
    page.play.action({ type: "continue_conversation", humanFriendlyMessage: "  " });
    page.play.action({ type: "continue_conversation", humanFriendlyMessage: 42 });
    expect(page.asked).toEqual([]);
    page.play.action({ type: "continue_conversation", humanFriendlyMessage: "launched the ball" });
    expect(page.asked).toEqual(["launched the ball"]);
  });

  it("cuts what gets too long", () => {
    page.play.action({ type: "continue_conversation", humanFriendlyMessage: "x".repeat(5000) });
    page.play.state(Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`$v${i}`, "y".repeat(500)])));
    page.wait(1000);
    for (const { did, note } of page.posts) expect((did ?? "").length + note.length).toBeLessThanOrEqual(1700);
  });
});

describe("tapping a part of any drawing", () => {
  beforeEach(() => page.answer(...HEART));

  it("offers to ask about it, and only asks on the second click", () => {
    page.play.tap({ ids: ["valve"] });
    expect(page.offers.at(-1)).toBe("heart valve");
    expect(page.asked).toEqual([]);
    page.play.askAbout();
    expect(page.asked).toEqual(["tapped the heart valve and wants to know about it"]);
    expect(page.offers.at(-1)).toBeNull();
  });

  it("tells the AI what 'this' means when the user speaks next", () => {
    page.play.tap({ ids: ["valve"] });
    page.wait(1000);
    expect(page.posts.at(-1)!.note).toContain("The user tapped the heart valve (valve)");
  });

  it("takes the offer away on a tap beside the model", () => {
    page.play.tap({ ids: ["valve"] });
    page.play.tap({ ids: [] });
    expect(page.offers.at(-1)).toBeNull();
    page.play.askAbout();
    expect(page.asked).toEqual([]);
  });

  it("finds a name for a part without a label", () => {
    expect(wordsOf("lowTurbine2")).toBe("low turbine");
    expect(wordsOf("fuel_pump")).toBe("fuel pump");
    expect([wordsOf("b1"), wordsOf("lb"), wordsOf("p_3")]).toEqual([undefined, undefined, undefined]);
    page.play.tap({ ids: ["b1", "outerWall"] });
    expect(page.offers.at(-1)).toBe("outer wall");
    page.play.tap({ ids: ["b1"] });
    expect(page.offers.at(-1)).toBe("part");
  });
});
