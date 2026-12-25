import { beforeEach, describe, expect, it } from "vitest";
import { Pacer } from "../src/pacer.ts";
import { Play, type PlayHost, type Report, type Status } from "../src/play/play.ts";
import { wordsOf } from "../src/play/program.ts";

/** A pretend page: it plays answers through the real pacer, and time passes only when asked. */
class Page {
  posts: Report[] = [];
  statuses: (Status | null)[] = [];
  flashes: string[] = [];
  landed: string[] = [];
  offers: (string | null)[] = [];
  program = "";
  draws = 0;
  private raw = "";
  private timers: { at: number; run: () => void }[] = [];
  private now = 0;
  readonly host: PlayHost = {
    post: (report) => this.posts.push(report),
    redraw: () => {
      this.draws++;
      this.show(this.raw);
    },
    status: (status) => this.statuses.push(status),
    flash: (id, tone) => this.flashes.push(`${tone}: ${id}`),
    land: (id) => this.landed.push(id),
    select: (about) => this.offers.push(about?.words ?? null),
    later: (ms, run) => {
      const timer = { at: this.now + ms, run };
      this.timers.push(timer);
      return () => (this.timers = this.timers.filter((t) => t !== timer));
    },
  };
  readonly play = new Play(this.host);
  private readonly pacer = new Pacer((p, streaming) => this.show(p, !streaming), undefined, () => this.play.forget(), (code, isNew) => this.play.reveal(code, isNew));

  private show(raw: string, whole = true): void {
    this.raw = raw;
    this.program = this.play.program(raw, whole);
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
    expect(page.status).toMatchObject({ text: "Your turn", buttons: [] });
  });

  it.each(["{spin: 1}", "{tilt: 20, spin: 1}", "opts"])("keeps the board facing the user, whatever view the AI asks for: %s", (options) => {
    page.answer("root = Stack([fig])", `fig = Figure("Game", [board], ${options})`, "board = Board({cols: 3, rows: 3, line: 3})");
    expect(page.program).toContain('fig = Figure("Game", [board], {tilt: 47})');
    expect(page.program).toMatch(/board = Group\(\[.*\], \[0, 0, 0\], \{rotate: \[0, 28.65, 0\]\}\)/);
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
    expect(page.status).toMatchObject({ text: "Your turn", aloud: "Fiever played A1.", buttons: ["undo"] });
    page.wait(1000);
    expect(page.posts.at(-1)!.note).toContain('start: "O../.X./..."');
  });

  it("ignores taps while it is Fiever's turn, however quick", () => {
    tapSquare(4);
    tapSquare(0);
    tapSquare(4);
    expect(page.asked).toEqual(["played b2"]);
    expect(page.program).not.toContain("board_p1_1");
    expect(page.flashes).toEqual([]); // the strip says whose turn it is: nobody did anything wrong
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
    expect(page.posts.at(-1)!.note).toContain('start: ".../.X./..O"');
    expect(page.asked).toEqual([]); // the answer to the words is going on already
  });

  it("does not mistake the end of the answer before for the answer to this tap", () => {
    tapSquare(4); // the app hasn't heard of it yet when it says that Fiever is quiet
    page.play.settled(0);
    page.wait(1000);
    expect(page.program).not.toContain("board_p1_1");
    page.play.settled(1);
    page.wait(1000);
    expect(page.program).toContain("board_p1_1 = ");
  });

  it("draws once for a tap, before anything is worked out", () => {
    page.draws = 0;
    tapSquare(4);
    expect(page.draws).toBe(1);
  });

  it("takes back a move, by the button or by voice", () => {
    tapSquare(4);
    page.play.press("undo");
    expect(page.program).toContain("board_p1_0"); // not while Fiever is thinking about it
    page.answer('play1 = Move("a1")');
    page.play.press("undo");
    expect(page.program).not.toContain("board_p1_0");
    tapSquare(8);
    page.answer('play2 = Move("undo")');
    expect(page.status).toMatchObject({ text: "Your turn", buttons: [] });
  });

  it("says who won, and offers another game", () => {
    for (const [mine, theirs] of [[0, "a2"], [1, "b2"]] as const) {
      tapSquare(mine);
      page.answer(`play1 = Move("${theirs}")`);
    }
    tapSquare(2);
    expect(page.asked.at(-1)).toBe("played c1, and won the game");
    expect(page.status).toMatchObject({ text: "You win", good: true, buttons: ["again"] });
    page.play.settled();
    page.wait(1000);
    expect(page.program.match(/board_p1_\d = /g)).toHaveLength(5); // nobody moves after the end
    page.play.press("again");
    expect(page.program).not.toMatch(/board_p\d_\d = /);
    expect(page.status!.text).toBe("Fiever's turn"); // the other side begins
    expect(page.asked.at(-1)).toContain("you go first");
  });

  it("lets Fiever begin", () => {
    page.answer("root = Stack([fig])", 'fig = Figure("Game", [board])', 'board = Board({first: "fiever"})', 'play1 = Move("b2")');
    expect(page.program).toContain("board_p1_0 = ");
    expect(page.landed).toEqual(["board_p1_0"]);
    page.play.press("again");
    expect(page.asked).toEqual([]);
    expect(page.status!.text).toBe("Your turn");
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
  it("shows the board that the figure shows, when the AI writes a bigger one", () => {
    page.answer(...NOUGHTS);
    tapSquare(4);
    page.answer("big = Board({cols: 5, rows: 5, line: 4})", 'fig = Figure("Bigger", [big])');
    expect(page.program).not.toContain("Board(");
    expect(page.program.match(/big_c\d+ = Box/g)).toHaveLength(25);
    expect(page.status!.text).toBe("Your turn");
  });

  it("tells the AI of a new board by itself", () => {
    page.answer(...NOUGHTS);
    page.wait(1000);
    page.answer(...NOUGHTS); // the helper has forgotten the first one, so the same words are news
    page.wait(1000);
    expect(page.posts.filter(({ note }) => note.includes("the user's turn"))).toHaveLength(2);
  });

  it("stays quiet in a window that shows another figure", () => {
    page.answer("root = Stack([other])", 'other = Figure("Heart", [heart])', "heart = Sphere(1)", ...NOUGHTS.slice(1));
    page.wait(1000);
    expect(page.status).toBeNull();
    expect(page.posts).toEqual([]);
  });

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

const QUIZ = `quiz = Quiz([[aorta, "Aorta", "Where does the blood leave?", "It is your widest artery."], [valve, "Heart valve", "What stops it flowing back?", "It shuts by itself."], [chamber, "Chamber", "Where is it pushed?"]])`;
const tapPart = (...ids: string[]) => page.play.tap({ ids });

describe("a quiz on the parts", () => {
  beforeEach(() => page.answer(...HEART, QUIZ));

  it("asks the first question, and hides the names it asks for", () => {
    expect(page.program).not.toContain("Quiz(");
    expect(page.program).not.toMatch(/^l[AV] = /m);
    expect(page.status).toMatchObject({ text: "Where does the blood leave?  1 of 3", buttons: ["help", "end"] });
  });

  it("goes on by itself, says something about each part and puts its name up", () => {
    tapPart("aorta");
    expect(page.flashes).toEqual(["right: aorta"]);
    expect(page.status).toMatchObject({ above: "Right: Aorta. It is your widest artery.", good: true, text: "What stops it flowing back?  2 of 3" });
    expect(page.program).toMatch(/^lA = Label\(aorta/m);
    tapPart("valve");
    tapPart("fibre", "chamber"); // an inner piece counts for the whole part
    expect(page.program).toContain('chamber_name = Label(chamber, "Chamber")');
    expect(page.program).toContain('fig = Figure("Heart", [chamber_name, chamber, aorta');
    expect(page.asked).toEqual(["finished the quiz: 3 of 3 parts at the first try."]); // Fiever spoke only once
    expect(page.status).toMatchObject({ text: "All 3 at the first try!", thinking: true });
  });

  it("says what was tapped instead, helps after two misses, and brings the part back", () => {
    tapPart("chamber");
    expect(page.flashes).toEqual(["wrong: chamber"]);
    expect(page.status).toMatchObject({ above: "You tapped Chamber. Try once more.", good: false, text: "Where does the blood leave?  1 of 3" });
    tapPart("valve");
    expect(page.flashes.at(-1)).toBe("right: aorta");
    expect(page.status).toMatchObject({ above: "Here it is: Aorta. It is your widest artery.", text: "What stops it flowing back?  1 of 3" });
    tapPart("valve");
    tapPart("chamber");
    expect(page.status!.text).toBe("Where does the blood leave?  3 of 3");
    tapPart("aorta");
    expect(page.asked).toEqual(["finished the quiz: 2 of 3 parts at the first try. Not yet sure of: Aorta"]);
    expect(page.status!.text).toBe("You know all 3 now, 2 at the first try");
  });

  it("never gets stuck on the last part", () => {
    page.answer('quiz = Quiz([[aorta, "Aorta", "Where?"]])');
    tapPart("valve");
    tapPart("aorta"); // at the second try, and no other question is left to ask in between
    expect(page.asked).toHaveLength(1);
  });

  it("shows a part when asked, can be stopped, and starts again with the hard ones", () => {
    page.play.press("help");
    expect(page.flashes).toEqual(["right: aorta"]);
    for (const id of ["valve", "chamber", "aorta"]) tapPart(id);
    page.play.press("again");
    expect(page.status!.text).toBe("Where does the blood leave?  1 of 3");
    expect(page.program).not.toMatch(/^lA = /m);
    page.play.settled(); // Fiever has said something about the result
    page.play.press("end");
    expect(page.status).toBeNull();
    expect(page.program).toMatch(/^lA = /m); // and the names are back
    tapPart("valve");
    expect(page.offers.at(-1)).toBe("heart valve");
  });

  it("leaves out questions nobody could answer, and ends with an empty line", () => {
    page.answer('quiz = Quiz([[aotra, "Aorta", "Where?"], [valve, "Valve", "Which one?"], [valve], "x"])');
    expect(page.status!.text).toBe("Which one?  1 of 1");
    page.answer("quiz = Quiz([])");
    expect(page.status).toBeNull();
    page.answer('quiz = Quiz([[aotra, "Aorta", "Where?"]])');
    expect(page.status).toBeNull();
  });

  it("tells the AI how it is going, and to keep the answer to itself", () => {
    tapPart("aorta");
    page.wait(1000);
    expect(page.posts.at(-1)!.note).toContain("Found so far: Aorta.");
    expect(page.posts.at(-1)!.note).toContain("The answer is Heart valve: never give it away.");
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
    page.answer('knob = Sphere(1, [0, 0, 0], "gold", {}, @Set($rate, 90))', 'fig = Figure("Heart", [chamber, knob])');
    expect(page.status).toMatchObject({ text: "Tap the parts and watch what changes" });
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
  });

  it("keeps the part lit until it is answered, and doesn't mean it for ever", () => {
    tapPart("valve");
    page.play.askAbout();
    expect(page.offers.at(-1)).toBe("heart valve");
    page.play.settled(1);
    expect(page.offers.at(-1)).toBeNull();
    tapPart("valve");
    page.wait(60_000);
    expect(page.offers.at(-1)).toBeNull();
    expect(page.play.note()).toBe("");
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
    page.play.tap({ ids: ["b1"] }); // nothing that could be asked about
    expect(page.offers.at(-1)).toBeNull();
  });
});
