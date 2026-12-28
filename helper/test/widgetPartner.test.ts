/** Tests for Fiever taking part in a widget (widgets/partner.ts), with an AI that answers from a list. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceError } from "../src/errors.ts";
import type { ChatMessage, ChatModel, Tool, ToolCalls } from "../src/models/types.ts";
import { AppMessage, HelperMessage } from "../src/protocol.ts";
import { WidgetKeeper } from "../src/widgets/keeper.ts";
import { WidgetStore } from "../src/widgets/store.ts";
import { setupTurns } from "./setupTurns.ts";

let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), "fiever-partner-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** Two sides take places in turns. The program is only the board and the referee. */
const PLACES = `root = Card("Places", [row, yours])
$taken = ["", "", "", ""]
$turn = "me"
row = Stack(@Each(@Range(4), "i", Button($taken[i] == "" ? "Place " + (i + 1) : $taken[i], $taken[i] == "" ? Action([@Set($taken, @Replace($taken, i, $turn)), @Set($turn, $turn == "me" ? "Fiever" : "me")]) : Action([]))), "row")
yours = Timer(0, @ToAssistant("Take a free place."), $turn == "Fiever" && @Includes($taken, ""))`;
/** The same board, with a rule for the other side. */
const BY_RULES = `root = Card("Places", [row])
row = Stack(@Each(@Range(4), "i", Button($taken[i] == "" ? "Place " + (i + 1) : $taken[i], Action([@Set($taken, @Replace($taken, i, "me"))]))), "row")`;
/** A list with a button that asks for help no control can give. */
const TASKS = `root = Card("Tasks", [rows, form, sort, hint])
$tasks = [{id: 1, text: "Call"}, {id: 2, text: "Pay"}, {id: 3, text: "Pack"}]
$draft = ""
rows = Stack(@Each($tasks, "t", Text(t.text)))
form = Stack([Input("draft", "New task", $draft), Button("Add", $draft == "" ? Action([]) : Action([@Set($tasks, @Concat($tasks, {id: @Count($tasks) + 1, text: $draft})), @Reset($draft)]))], "row")
sort = Button("Best order", @ToAssistant("Put the tasks in the best order."))
hint = Button("Tip", @ToAssistant("Give a tip in words."))`;
const PACK_FIRST = '@Set($tasks, @Each([2, 0, 1], "i", $tasks[i]))';

/** What the AI gives the tool, or only text. */
type Act = { steps?: { fill?: { control: string; value: unknown }[]; press?: string }[]; change?: string[]; say?: string };
type Answer = string | Act;
type Step = Answer | Error | Promise<Answer>;
const call = (input: Act): ToolCalls => ({ calls: [{ id: "c1", name: "act", input }], replay: [] });
const press = (...names: string[]): Act => ({ steps: names.map((name) => ({ press: name })) });
const change = (...change: string[]): Act => ({ change });
const block = (verb: string, text: string, name = "W") => `\`\`\`${verb} ${name}\n${text}\n\`\`\`\n`;

/** A keeper with one saved widget, and an AI that gives these answers, one for each time it is asked. */
function setup(program: string, state: Record<string, unknown> = {}, ...answers: Step[]) {
  const sent: HelperMessage[] = [];
  const calls: { system: string; messages: ChatMessage[]; effort: string | undefined; tools: Tool[] | undefined }[] = [];
  const said: string[] = [];
  const model: ChatModel = {
    async *stream({ system, messages, effort, tools }) {
      calls.push({ system, messages: [...messages], effort, tools });
      const answer = await (answers.shift() ?? "");
      if (answer instanceof Error) throw answer;
      yield typeof answer === "string" ? answer : call(answer);
    },
  };
  const start = () => {
    const keeper = new WidgetKeeper({ store: new WidgetStore(folder), send: (message) => void sent.push(message), partner: { model: () => model, say: (name, asked, words) => void said.push(`${name}|${asked}|${words}`), limitMs: 200 } });
    return { keeper, partner: keeper.partner! };
  };
  const store = new WidgetStore(folder);
  const id = store.newId();
  store.save({ id, name: "W", program, checks: [], state });
  const saved = () => new WidgetStore(folder).get(id)!;
  const shown = () => sent.filter((m) => m.type === "widget.show");
  return { id, sent, calls, said, answers, start, saved, shown, ...start() };
}
/** What the AI heard last: the question, or why its action didn't count. */
const asks = ({ messages }: { messages: ChatMessage[] }) => {
  const last = messages.at(-1)!;
  return last.role === "tools" ? last.results[0]!.text : (last as { content: string }).content;
};
/** An answer that comes when the test says so. */
function later() {
  const { promise, resolve, reject } = Promise.withResolvers<Answer>();
  return { answer: promise, give: resolve, fail: reject };
}

const HIS_TURN = { $taken: ["me", "", "", ""], $turn: "Fiever" };

describe("Fiever's turn", () => {
  it("is a press, checked by the widget's own rules, in silence", async () => {
    const t = setup(PLACES, HIS_TURN, press("Place 3"));
    t.keeper.openById(t.id);
    await t.partner.asked(t.id, "Take a free place.");
    expect(t.saved()).toMatchObject({ state: { $taken: ["me", "", "Fiever", ""], $turn: "me" } });
    expect(t.saved().waiting).toBeUndefined();
    expect(t.shown().map(({ waiting }) => waiting)).toEqual([undefined, { locked: true }, { locked: true }, undefined]);
    expect(t.shown()[2]!.state).toBe('{"$taken":["me","","Fiever",""],"$turn":"me"}');
    expect(t.said).toEqual([]);
    for (const message of t.sent) expect(() => HelperMessage.parse(message)).not.toThrow();
  });

  it("sends only this widget and what is in it, at low effort", async () => {
    const t = setup(PLACES, HIS_TURN, press("Place 2"));
    await t.partner.asked(t.id, "Take a free place.");
    const [call] = t.calls;
    expect(call).toMatchObject({ effort: "low", tools: [{ name: "act" }] });
    expect(call!.system).toContain(PLACES);
    expect(call!.messages).toHaveLength(1);
    expect(asks(call!)).toMatch(/Can be used now.*\n  "Place 2" \(button\).*\n  "Place 3" \(button\).*\n  "Place 4" \(button\)/);
    expect(call!.system.length).toBeLessThan(2500);
  });

  it("changes nothing when a press isn't allowed, and says why", async () => {
    const t = setup(PLACES, HIS_TURN, press("me"), press("Place 4"));
    await t.partner.asked(t.id, "Take a free place.");
    expect(asks(t.calls[1]!)).toMatch(/"me" can't be used now[\s\S]*Can be used now[\s\S]*"Place 2"/);
    expect(t.saved().state).toEqual({ $taken: ["me", "", "", "Fiever"], $turn: "me" });
  });

  it("gives up after two more tries, and offers to try again", async () => {
    const t = setup(PLACES, HIS_TURN, press("me"), press("me"), press("me"), press("Place 2"));
    await t.partner.asked(t.id, "Take a free place.");
    expect(t.calls).toHaveLength(3);
    expect(t.saved()).toMatchObject({ state: HIS_TURN, waiting: { turn: true, failed: "That didn't work." } });
    t.keeper.openById(t.id);
    expect(t.shown().at(-1)!.waiting).toEqual({ locked: false, failed: "That didn't work." }); // never stuck
    await t.partner.retry(t.id);
    expect(t.saved().state.$turn).toBe("me");
    expect(t.saved().waiting).toBeUndefined();
  });

  it("can't be got round by changing values, or by talking", async () => {
    const t = setup(PLACES, HIS_TURN, change('@Set($taken, ["Fiever", "Fiever", "Fiever", "Fiever"])'), "I take the second one.", press("Place 2"));
    await t.partner.asked(t.id, "Take a free place.");
    expect(asks(t.calls[1]!)).toContain("you can only press what is on the page");
    expect(asks(t.calls[2]!)).toContain("Use the tool act");
    expect(t.saved().state.$taken).toEqual(["me", "Fiever", "", ""]);
  });

  it("ends when it is over: Fiever can't move for the user too", async () => {
    const t = setup(PLACES, HIS_TURN, press("Place 2", "Place 3"), press("Place 2"));
    await t.partner.asked(t.id, "Take a free place.");
    expect(asks(t.calls[1]!)).toContain('After "Place 2" your turn is over. Leave out "Place 3".');
    expect(t.saved().state).toEqual({ $taken: ["me", "Fiever", "", ""], $turn: "me" });
  });

  const WRITE = 'root = Card("x", [form, y])\n$l = []\n$d = ""\n$mine = true\nform = Stack([Input("d", "Write", $d), Button("Add", $d == "" ? Action([]) : Action([@Set($l, @Concat($l, $d)), @Reset($d), @Set($mine, false)]))], "row")\ny = Timer(0, @ToAssistant("Write one."), $mine)';
  const hi = { control: "Write", value: "Hi" };

  it("fills in and presses in one step, with the same words", async () => {
    // Filled in only: it hears that this isn't enough, with its own words still in front of it, and nothing is saved.
    const t = setup(WRITE, {}, { steps: [{ fill: [hi] }], say: "Now I'll add it." }, { steps: [{ fill: [hi], press: "Add" }] });
    await t.partner.asked(t.id, "Write one.");
    expect(t.calls).toHaveLength(2);
    expect(asks(t.calls[1]!)).toContain("the same value, and right after it what to press");
    expect(asks(t.calls[1]!)).toContain('$d = ""');
    expect(t.saved().state).toEqual({ $l: ["Hi"], $d: "", $mine: false });
    expect(t.said).toEqual([]); // only words that come with a step that counted
    // The tool says so too: a step of a turn always has a press.
    expect(t.calls[0]!.tools).toMatchObject([{ parameters: { properties: { steps: { items: { required: ["press"] } } } } }]);
  });

  it("only fills in when that is all its turn needs", async () => {
    const t = setup('root = Card("x", [Input("d", "Write", $d), y])\n$d = ""\ny = Timer(0, @ToAssistant("Write one."), $d == "")', {}, { steps: [{ fill: [hi] }] });
    await t.partner.asked(t.id, "Write one.");
    expect(t.saved().state).toEqual({ $d: "Hi" });
    expect(t.calls).toHaveLength(1);
  });

  it("goes on while the program still waits, but not for ever", async () => {
    const twice = PLACES.replace('$turn == "me" ? "Fiever" : "me"', '@Count(@Filter($taken, "", "==", "Fiever")) >= 2 ? "me" : "Fiever"');
    const t = setup(twice, HIS_TURN, press("Place 2"), press("Place 3"), press("Place 4"));
    await t.partner.asked(t.id, "Go.");
    expect(t.calls.length).toBeGreaterThan(1);
    const endless = 'root = Card("x", [b, y])\n$n = 0\nb = Button("More", @Set($n, $n + 1))\ny = Timer(0, @ToAssistant("Go on"), true)';
    const e = setup(endless, {}, ...Array.from({ length: 30 }, () => press("More")));
    await e.partner.asked(e.id, "Go on");
    expect(e.calls).toHaveLength(10);
    expect(e.saved().waiting?.failed).toBeDefined();
  });
});

describe("while Fiever thinks", () => {
  it("nothing can be done in it by voice either, and it isn't asked twice", async () => {
    const { answer, give } = later();
    const t = setup(PLACES, HIS_TURN, answer);
    const thinking = t.partner.asked(t.id, "Take a free place.");
    await vi.waitFor(() => expect(t.calls).toHaveLength(1));
    await t.partner.asked(t.id, "Take a free place.");
    const voice = t.keeper.answer((await t.keeper.note("W")).told);
    expect(await voice.use({ widget: "W", ...press("Place 2") })).toMatchObject({ ok: false, text: expect.stringContaining("nothing else can be done in it now") });
    expect((await t.keeper.note("What's on W?")).text).toContain("You are thinking about what it asked you right now");
    give(press("Place 3"));
    await thinking;
    expect(t.calls).toHaveLength(1);
    expect(t.saved().state.$taken).toEqual(["me", "", "Fiever", ""]);
  });

  it("a clock in the widget goes on, and what it changed isn't lost", async () => {
    const { answer, give } = later();
    const t = setup(`${PLACES.replace("[row, yours]", "[row, yours, clock, tick]")}\n$left = 60\nclock = Text($left)\ntick = Timer(1, @Set($left, $left - 1))`, { ...HIS_TURN, $left: 60 }, answer);
    const thinking = t.partner.asked(t.id, "Take a free place.");
    await vi.waitFor(() => expect(t.calls).toHaveLength(1));
    t.keeper.changed(t.id, JSON.stringify({ ...HIS_TURN, $left: 57 }));
    give(press("Place 3"));
    await thinking;
    expect(t.saved().state).toEqual({ $taken: ["me", "", "Fiever", ""], $turn: "me", $left: 57 });
  });

  it("what somebody else changed meanwhile makes it look again", async () => {
    const { answer, give } = later();
    const t = setup(TASKS, {}, answer, change('@Set($tasks, @Each([1, 0], "i", $tasks[i]))'));
    const thinking = t.partner.asked(t.id, "Put the tasks in the best order.");
    await vi.waitFor(() => expect(t.calls).toHaveLength(1));
    t.keeper.changed(t.id, JSON.stringify({ $tasks: [{ id: 2, text: "Pay" }, { id: 3, text: "Pack" }] }));
    give(change(PACK_FIRST));
    await thinking;
    expect(asks(t.calls[1]!)).toMatch(/has changed since you looked[\s\S]*0: {"id":2,"text":"Pay"}/);
    expect((t.saved().state.$tasks as { id: number }[]).map(({ id }) => id)).toEqual([3, 2]);
  });

  it("hiding it stops nothing: the move is there when it comes back", async () => {
    const { answer, give } = later();
    const t = setup(PLACES, HIS_TURN, answer);
    t.keeper.openById(t.id);
    const thinking = t.partner.asked(t.id, "Take a free place.");
    await vi.waitFor(() => expect(t.calls).toHaveLength(1));
    t.keeper.closed(`kept:${t.id}`);
    t.keeper.openById(t.id); // back while it still thinks
    expect(t.shown().at(-1)!.waiting).toEqual({ locked: true });
    t.keeper.closed(`kept:${t.id}`);
    const before = t.shown().length;
    give(press("Place 3"));
    await thinking;
    expect(t.shown()).toHaveLength(before); // it doesn't pop up by itself
    t.keeper.openById(t.id);
    expect(t.shown().at(-1)).toMatchObject({ state: expect.stringContaining('["me","","Fiever",""]') });
    expect(t.shown().at(-1)!.waiting).toBeUndefined();
  });

  it("a restart carries on where it was", async () => {
    const t = setup(PLACES, HIS_TURN, new Promise<string>(() => {}), press("Place 3"));
    void t.partner.asked(t.id, "Take a free place.");
    await vi.waitFor(() => expect(t.calls).toHaveLength(1));
    expect(t.saved().waiting).toEqual({ words: "Take a free place.", turn: true });
    const again = t.start(); // the old helper is gone, and only the file is left
    await again.partner.resume();
    expect(t.saved()).toMatchObject({ state: { $taken: ["me", "", "Fiever", ""] } });
    expect(t.saved().waiting).toBeUndefined();
    t.partner.drop(t.id);
  });

  it("a widget in which nothing has changed yet is opened again after a restart, too", async () => {
    // The first turn is Fiever's, and the helper stopped while it was thinking about it.
    const FIRST = PLACES.replace('$turn = "me"', '$turn = "Fiever"');
    const t = setup(FIRST, {}, new Promise<Answer>(() => {}));
    void t.partner.asked(t.id, "Take a free place.");
    await vi.waitFor(() => expect(t.calls).toHaveLength(1));
    const again = t.start();
    t.answers.push(press("Place 1"));
    const over = again.partner.resume();
    again.keeper.changed(t.id, "{}"); // the app says what is on the screen
    await over;
    expect(t.shown().at(-2)!.state).toContain('"$turn":"me"');
    expect(t.shown().at(-1)!.waiting).toBeUndefined();
  });

  it("nothing in a widget is lost when the app only says that it is on the screen", () => {
    const t = setup(PLACES, HIS_TURN);
    t.keeper.changed(t.id, "{}");
    expect(t.saved().state).toEqual(HIS_TURN);
    expect(t.keeper.isOpen(t.id)).toBe(true);
  });

  it("deleting it ends it", async () => {
    const { answer, give } = later();
    const t = setup(PLACES, HIS_TURN, answer);
    const thinking = t.partner.asked(t.id, "Take a free place.");
    await vi.waitFor(() => expect(t.calls).toHaveLength(1));
    const voice = t.keeper.answer((await t.keeper.note("W")).told);
    voice.take({ verb: "delete", name: "W", text: "", done: true });
    await voice.settle(true);
    give(press("Place 3"));
    await thinking;
    expect(new WidgetStore(folder).list()).toEqual([]);
  });
});

describe("when it goes wrong", () => {
  it.each([
    ["no internet", new ServiceError("OpenAI", "unavailable"), "Can't reach OpenAI. Check your internet."],
    ["something unexpected", new Error("secret detail"), "That didn't work."],
    ["no answer in time", new Promise<string>(() => {}), "That took too long."],
  ])("%s: the widget says so, keeps everything, and can try again", async (_, step, failed) => {
    const t = setup(PLACES, HIS_TURN, step, press("Place 2"));
    await t.partner.asked(t.id, "Take a free place.");
    expect(t.saved()).toMatchObject({ state: HIS_TURN, waiting: { words: "Take a free place.", turn: true, failed } });
    await t.start().partner.resume(); // a restart doesn't try by itself what failed
    expect(t.calls).toHaveLength(1);
    await t.partner.retry(t.id);
    expect(t.saved().state.$turn).toBe("me");
  });

  it("the user can go on without it, and then there is nothing left to try", async () => {
    const t = setup(PLACES, HIS_TURN, new Error("x"));
    await t.partner.asked(t.id, "Take a free place.");
    t.keeper.changed(t.id, JSON.stringify({ $taken: ["me", "Fiever", "", ""], $turn: "me" }));
    await t.partner.retry(t.id);
    expect(t.calls).toHaveLength(1);
    expect(t.saved().waiting).toBeUndefined();
  });

  it('opens the widget again when "Try again" comes too late', async () => {
    const t = setup(PLACES, { $taken: ["", "", "", ""], $turn: "me" });
    t.keeper.openById(t.id);
    await t.partner.retry(t.id);
    expect(t.calls).toEqual([]);
    expect(t.shown()).toHaveLength(2); // the page locked itself with the press, and waits for this
  });

  it("after a button that asks for help, the user can go on without it", async () => {
    const t = setup(TASKS, {}, new Error("x"));
    t.keeper.openById(t.id);
    await t.partner.asked(t.id, "Give a tip in words.");
    expect(t.shown().at(-1)!.waiting).toEqual({ locked: false, failed: "That didn't work." });
  });
});

describe("when nothing can be saved, because the disk is full, say", () => {
  it.each([
    ["it didn't work", new Error("x"), { locked: false, failed: "That didn't work." }],
    ["it asks for help, and gets words", { say: "Start small." }, undefined],
  ])("the widget doesn't stay locked, and the helper goes on: %s", async (_, step, waiting) => {
    const answer = later();
    const t = setup(TASKS, {}, answer.answer);
    t.keeper.openById(t.id);
    const over = t.partner.asked(t.id, "Give a tip in words.");
    await vi.waitFor(() => expect(t.calls).toHaveLength(1));
    rmSync(folder, { recursive: true });
    if (step instanceof Error) answer.fail(step);
    else answer.give(step);
    await expect(over).resolves.toBeUndefined();
    expect(t.partner.isThinking(t.id)).toBe(false);
    expect(t.shown().at(-1)!.waiting).toEqual(waiting);
  });
});

describe("help from a button in the widget", () => {
  it("can put a list in another order, without a press", async () => {
    const t = setup(TASKS, {}, change(PACK_FIRST));
    await t.partner.asked(t.id, "Put the tasks in the best order.");
    expect((t.saved().state.$tasks as { text: string }[]).map(({ text }) => text)).toEqual(["Pack", "Call", "Pay"]);
    expect(t.calls[0]!.tools).toMatchObject([{ parameters: { properties: { change: {} } } }]);
    expect(t.said).toEqual([]);
  });

  it("never loses or doubles anything in it", async () => {
    const t = setup(TASKS, {}, change('@Set($tasks, [{id: 3, text: "Pack"}, {id: 1, text: "Call"}])'), change('@Set($tasks, @Each([2, 2, 0, 1], "i", $tasks[i]))'), change(PACK_FIRST));
    await t.partner.asked(t.id, "Put the tasks in the best order.");
    expect(asks(t.calls[1]!)).toContain('$tasks would lose {"id":2,"text":"Pay"}.');
    expect(asks(t.calls[2]!)).toContain('$tasks would have {"id":3,"text":"Pack"} twice.');
    expect((t.saved().state.$tasks as { id: number }[]).map(({ id }) => id)).toEqual([3, 1, 2]);
  });

  it("is all or nothing, so a second try doesn't do the first half twice", async () => {
    const add = '@Set($tasks, @Concat($tasks, {id: 9, text: "Rest"}))';
    const t = setup(TASKS, {}, { change: [add], ...press("Nope") }, change(add));
    await t.partner.asked(t.id, "Add one.");
    expect((t.saved().state.$tasks as { id: number }[]).map(({ id }) => id)).toEqual([1, 2, 3, 9]);
  });

  it("can use the controls, and can answer in words", async () => {
    const t = setup(TASKS, {}, { steps: [{ fill: [{ control: "New task", value: 'Rest "well"' }], press: "Add" }] }, { say: "Do the shortest one first." });
    await t.partner.asked(t.id, "Add what is missing.");
    expect((t.saved().state.$tasks as { text: string }[]).at(-1)).toEqual({ id: 4, text: 'Rest "well"' });
    await t.partner.asked(t.id, "Give a tip in words.");
    expect(t.said).toEqual(["W|Give a tip in words.|Do the shortest one first."]);
  });

  it("never has code read aloud", async () => {
    const t = setup(TASKS, {}, { say: 'Do the shortest one first. @Set($tasks, [{id: 1, text: "Call"}])' });
    await t.partner.asked(t.id, "Give a tip in words.");
    expect(t.said).toEqual(["W|Give a tip in words.|Do the shortest one first."]);
  });

  // Some plain words look like code too, and are left out: then the user would press the button and hear nothing.
  it.each(["$tasks = []", "x = 5.", "do the shortest one first"])("asks for other words when nothing of them can be said: %s", async (say) => {
    const t = setup(TASKS, {}, { say }, { say: "Start with the shortest one." });
    await t.partner.asked(t.id, "Give a tip in words.");
    expect(asks(t.calls[1]!)).toContain("looks like code");
    expect(t.said).toEqual(["W|Give a tip in words.|Start with the shortest one."]);
  });

  it("doesn't invent names", async () => {
    const t = setup(TASKS, {}, change("@Set($taks, [])"), change(PACK_FIRST));
    await t.partner.asked(t.id, "Put the tasks in the best order.");
    expect(asks(t.calls[1]!)).toContain("There is no $taks in the program");
    expect(t.saved().state).not.toHaveProperty("$taks");
  });
});

/** The same by voice: a whole answer of the conversation, with the same keeper behind it. */
describe("asked by voice", () => {
  function voice(program: string, state: Record<string, unknown> = {}, ...own: Act[]) {
    const model: ChatModel = { async *stream() { yield call(own.shift() ?? {}); } };
    const store = new WidgetStore(folder);
    const id = store.newId();
    store.save({ id, name: "W", program, checks: [], state });
    const t = setupTurns((send) => new WidgetKeeper({ store: new WidgetStore(folder), send, partner: { model: () => model, say: () => {} } }));
    return { ...t, id, saved: () => new WidgetStore(folder).get(id)! };
  }
  const use = (input: Act): ToolCalls => ({ calls: [{ id: "u", name: "use_widget", input: { widget: "W", ...input } }], replay: [] });
  /** What the AI heard back from the first thing it did. */
  const heard = (messages: ChatMessage[]) => messages.find((m) => m.role === "tools")!.results[0]!.text;

  it("puts a list in another order, and stops at a lost item", async () => {
    const t = voice(TASKS);
    const { messages } = await t.say("Put W in a better order", ["Done.", use(change('@Set($tasks, [{id: 3, text: "Pack"}])'))], [use(change(PACK_FIRST))], "Pack is first.");
    expect(heard(messages)).toContain('$tasks would lose {"id":1,"text":"Call"}.');
    expect(heard(messages)).toContain("In it now");
    expect((t.saved().state.$tasks as { id: number }[]).map(({ id }) => id)).toEqual([3, 1, 2]);
    expect(t.spoken()).toEqual(["Pack is first."]);
  });

  it("presses for the user, and then it is Fiever's turn by itself, also when it is put away", async () => {
    const t = voice(PLACES, {}, press("Place 4"));
    const { user } = await t.say("On W, take the first place for me", [use(press("Place 1"))], "Yours.");
    expect(user).toContain('"Place 1" (button)');
    await vi.waitFor(() => expect(t.saved().state).toEqual({ $taken: ["me", "", "", "Fiever"], $turn: "me" }));
    expect(t.sent.some(({ type }) => type === "widget.show")).toBe(false);
  });

  it("can't change values while it is Fiever's turn", async () => {
    const t = voice(PLACES, { ...HIS_TURN });
    const { messages } = await t.say("W: go on", [use(change('@Set($turn, "me")'))], [use(press("Place 2"))], "Ok.");
    expect(heard(messages)).toContain("you can only press what is on the page");
    expect(t.saved().state.$taken).toEqual(["me", "Fiever", "", ""]);
  });

  it("switches a widget to Fiever and back, with everything still in it", async () => {
    const t = voice(`${BY_RULES}\n$taken = ["me", "", "", ""]\n$turn = "me"`, { $taken: ["me", "", "", ""], $turn: "Fiever" }, press("Place 2"));
    await t.say("In W, I want you to think yourself", `Sure.\n${block("widget", PLACES)}`);
    await vi.waitFor(() => expect(t.saved().state).toEqual({ $taken: ["me", "Fiever", "", ""], $turn: "me" }));
    expect(t.saved().program).toContain("@ToAssistant");
    await t.say("W should go by rules again", `Ok.\n${block("widget", `${BY_RULES}\nyours = null`)}`);
    expect(t.saved().program).not.toContain("@ToAssistant");
    expect(t.saved().state.$taken).toEqual(["me", "Fiever", "", ""]);
    expect(t.saved().waiting).toBeUndefined();
  });

  it("says ready words without asking the AI", async () => {
    const t = voice(TASKS);
    await t.tell('asked this in the widget "W": Give a tip', "Start small. Then rest.");
    expect(t.spoken()).toEqual(["Start small.", "Then rest."]);
    expect(t.calls).toEqual([]);
    expect((await t.say("Why?", "Because.")).messages.some((m) => m.role === "assistant" && m.content.includes("Start small."))).toBe(true);
  });
});

it("knows the new messages", () => {
  const id = "3f0c1b52-6a0e-4a53-9f0e-6b1f3f3f8a10";
  expect(() => AppMessage.parse({ type: "widget.asked", id, words: "x".repeat(1001) })).toThrow();
  expect(AppMessage.parse({ type: "widget.retry", id })).toEqual({ type: "widget.retry", id });
});
