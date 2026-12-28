/** Tests for whole answers with widgets in them: written, corrected, used, put away and brought back (widgets/keeper.ts). */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OPEN_TOOLS } from "../src/abilities/groups.ts";
import { SYSTEM_PROMPT } from "../src/prompt.ts";
import type { HelperMessage } from "../src/protocol.ts";
import { HelperMessage as Schema } from "../src/protocol.ts";
import { MAX_REPAIRS } from "../src/turn.ts";
import { WRITE_GUIDE } from "../src/widgets/guide.ts";
import { WidgetKeeper } from "../src/widgets/keeper.ts";
import { WidgetStore } from "../src/widgets/store.ts";
import { setupTurns } from "./setupTurns.ts";

let folder: string;
let clock = new Date("2026-12-26T10:00:00Z");
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "fiever-widgets-"));
  clock = new Date("2026-12-26T10:00:00Z");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const store = () => new WidgetStore(folder, () => clock);
const setup = () => setupTurns((send) => new WidgetKeeper({ store: store(), send }));
type Shown = Extract<HelperMessage, { type: "widget.show" }>;
const shows = (sent: HelperMessage[]) => sent.filter((m): m is Shown => m.type === "widget.show");
const last = (sent: HelperMessage[]) => shows(sent).at(-1)!;

const LIST = `root = Card("Shopping", [items, field])
$items = []
$draft = ""
items = Stack(@Each($items, "t", Text(t.text)))
field = Stack([Input("draft", "Add", $draft), Button("Add", $draft == "" ? Action([]) : Action([@Set($items, @Concat($items, {text: $draft})), @Reset($draft)]))], "row")
adds = Check("Add puts it on the list", {draft: "Milk"}, ["Add"], $items[0].text == "Milk")`;
const block = (text: string, name = "Shopping list", verb = "widget") => `\`\`\`${verb} ${name}\n${text}\n\`\`\`\n`;
/** The AI changes values in a widget with its tool. */
const change = (action: string, widget = "Shopping list") => ({ calls: [{ id: "u", name: "use_widget", input: { widget, change: [action] } }], replay: "kept" });
/** The AI opens the guide. */
const GUIDE = { calls: [{ id: "c", name: OPEN_TOOLS, input: { groups: ["make_widget"] } }], replay: "kept" };
const MADE = `Your list is ready.\n${block(LIST)}`;

describe("writing a widget", () => {
  it("shows it while it grows, then keeps it", async () => {
    const t = setup();
    await t.say("Make me a shopping list", [GUIDE], MADE);
    // The AI decides by itself, whatever the words were. It thinks little for that, and more once it writes.
    expect(t.calls[0]!.user).not.toContain(WRITE_GUIDE);
    expect(t.calls.map(({ effort }) => effort)).toEqual(["low", "medium"]);
    const all = shows(t.sent);
    expect(all.length).toBeGreaterThan(3);
    expect(all.slice(0, -1).every(({ writing }) => writing)).toBe(true);
    expect(last(t.sent)).toMatchObject({ name: "Shopping list", writing: false });
    expect(last(t.sent).program).not.toContain("Check(");
    expect(t.spoken()).toEqual(["Your list is ready."]); // the code is never read aloud
    expect(t.sent.filter(({ type }) => type === "turn.drawing")).toEqual([]);
    for (const message of t.sent) expect(() => Schema.parse(message)).not.toThrow();
    expect(store().list()).toMatchObject([{ name: "Shopping list", state: {}, checks: [expect.stringContaining("adds = Check(")] }]);
    expect(t.sent.at(-1)!.type).toBe("turn.done");
  });

  it("puts a mistake right before the user can touch it, without a word", async () => {
    const t = setup();
    const wrong = MADE.replace("@Concat($items, {text: $draft})", "@Concat($items, {txt: $draft})");
    const right = `Sorry, fixed!\n${block('items = Stack(@Each($items, "t", Text(t.txt)))\nadds = Check("Add puts it on the list", {draft: "Milk"}, ["Add"], $items[0].txt == "Milk")')}`;
    const { messages } = await t.say("Make me a shopping list", wrong, right);
    expect(t.calls).toHaveLength(2);
    const asked = messages.at(-1) as { content: string };
    expect(asked.content).toContain("This isn't right yet");
    expect(asked.content).toMatch(/Check adds|Text/);
    expect(t.spoken()).toEqual(["Your list is ready."]);
    expect(shows(t.sent).filter(({ writing }) => !writing)).toHaveLength(1); // only the good one could be used
    expect(last(t.sent).program).toContain("t.txt");
    expect(store().list()).toHaveLength(1);
  });

  it("gives up after a few tries, keeps it, and says honestly what doesn't work", async () => {
    const t = setup();
    const wrong = MADE.replace('== "Milk")', '== "Bread")');
    await t.say("Make me a shopping list", wrong, ...Array<string>(MAX_REPAIRS).fill(block("$draft = \"\"")), "Adding things doesn't work yet.");
    expect(t.calls).toHaveLength(MAX_REPAIRS + 2);
    expect(t.spoken()).toEqual(["Your list is ready.", "Adding things doesn't work yet."]);
    expect(store().list()[0]!.problems![0]).toContain("Check adds");
    await t.say("Fix my shopping list");
    expect(t.calls.at(-2)!.user).toContain("Still wrong with it: Check adds");
  });

  it("keeps one that the user closed while it was written, without opening it again", async () => {
    const t = setup();
    const send = t.sent.push.bind(t.sent);
    t.sent.push = (...messages) => {
      const count = send(...messages);
      for (const m of messages) if (m.type === "widget.show") t.keeper.closed(`kept:${m.id}`);
      return count;
    };
    await t.say("Make me a shopping list", MADE);
    expect(shows(t.sent)).toHaveLength(1);
    expect(store().list()).toHaveLength(1);
    expect(t.sent.some(({ type }) => type === "widgets")).toBe(true); // its name is in the notch
  });

  it("gives the guide once, and says that it is no tool", async () => {
    const t = setup();
    await t.say("I keep forgetting how much water I drank", ["Let's count it.", GUIDE], [GUIDE], block(LIST, "Water"));
    const heard = t.calls.flatMap(({ messages }) => messages.slice(-1)).filter(({ role }) => role === "tools") as { results: { text: string }[] }[];
    expect(heard[0]!.results[0]!.text).toContain(WRITE_GUIDE);
    expect(heard[0]!.results[0]!.text).toContain("make_widget is no tool");
    expect(heard[1]!.results[0]!.text).toMatch(/^Already open: make_widget/);
    expect(heard[1]!.results[0]!.text).not.toContain(WRITE_GUIDE);
    expect(store().list()[0]!.name).toBe("Water");
  });

  it("asks again when the program stood in no block, and nobody hears the code", async () => {
    const t = setup();
    const lost = `Your list is ready.\n${LIST}`;
    const { messages, effort } = await t.say("Make me a shopping list", [GUIDE], lost, MADE);
    expect((messages.at(-1) as { content: string }).content).toContain("code outside a block");
    expect(effort).toBe("medium");
    expect(t.spoken()).toEqual(["Your list is ready."]);
    expect(t.sent.filter(({ type }) => type === "turn.drawing")).toEqual([]);
    expect(store().list()).toMatchObject([{ name: "Shopping list" }]);
  });

  it("asks once more when it opened the guide and then only talked, but not when it has a question", async () => {
    const t = setup();
    const { messages } = await t.say("Make me a shopping list", [GUIDE], "Sure, a list is a great idea.", MADE);
    expect((messages.at(-1) as { content: string }).content).toContain("there is no block in your answer");
    expect(t.spoken()).toEqual(["Sure, a list is a great idea."]);
    expect(store().list()).toHaveLength(1);

    const asks = setup();
    await asks.say("Make me a list", [GUIDE], "What goes on it?");
    expect(asks.calls).toHaveLength(2);
    const stays = setup();
    await stays.say("Make me a list", [GUIDE], "Words do it better here.", "Really.");
    expect(stays.calls).toHaveLength(3); // it is reminded only once
    expect(stays.spoken()).toEqual(["Words do it better here."]);
  });

  it("says that it is done once, however often the AI says so", async () => {
    const t = setup();
    await t.say("Make me a shopping list", ["I'll make you a list.", GUIDE], ["Your list is made.", GUIDE], ["It's all ready now.", GUIDE], `Your list is ready.\n${block(LIST)}\nThere, your list is done. Enjoy your list!`);
    expect(t.spoken()).toEqual(["I'll make you a list.", "Your list is ready."]);
    expect(store().list()).toHaveLength(1);
    const same = setup();
    await same.say("Make me a shopping list", [GUIDE], `Your list is ready.\nYour list is ready.\n${block(LIST)}`);
    expect(same.spoken()).toEqual(["Your list is ready."]);
    // Words that only come behind it are still heard.
    const after = setup();
    await after.say("Make me a shopping list", [GUIDE], `${block(LIST, "Another list")}\nYour list is ready.`);
    expect(after.spoken()).toEqual(["Your list is ready."]);
  });

  it("is an answer also without a word", async () => {
    const t = setup();
    await t.say("Make me a shopping list", [GUIDE], block(LIST));
    expect(t.sent.at(-1)!.type).toBe("turn.done");
    // The first try was wrong and said nothing, so the second one may speak.
    const again = setup();
    await again.say("Make me a shopping list", [GUIDE], block(LIST.replace('== "Milk")', '== "Bread")'), "List"), `Here it is.\n${block(LIST, "List")}`);
    expect(again.spoken()).toEqual(["Here it is."]);
  });

  it("asks for words when an ordinary answer was only code", async () => {
    const t = setup();
    await t.say("How do I greet somebody in Swift?", 'print("Hello, \\(name)", terminator: "")', "Print the word hello with their name.");
    expect(t.spoken()).toEqual(["Print the word hello with their name."]);
  });

  it("drops one that is half written when the user interrupts, and keeps one that is whole", async () => {
    for (const [answer, kept] of [[MADE.slice(0, -40), 0], [MADE, 1]] as const) {
      const t = setup();
      let stopped = false;
      const send = t.sent.push.bind(t.sent);
      t.sent.push = (...messages) => {
        // As soon as the widget is on the screen, and before anything was tried out.
        const now = messages.some((m) => m.type === "widget.show" && m.program.includes("field ="));
        const count = send(...messages);
        if (now && !stopped && kept === 0) {
          stopped = true;
          t.runner.cancel("turn-1", 0);
        }
        return count;
      };
      await t.say("Make me a shopping list", answer);
      expect(store().list()).toHaveLength(kept);
      if (!kept) expect(t.sent.at(-1)!.type).toBe("widget.hide");
    }
  });

  it("costs nothing until it is needed", async () => {
    const t = setup();
    expect((await t.say("Why is the sky blue?")).user).not.toMatch(/widget/i);
    expect(SYSTEM_PROMPT).not.toContain("Check(");
    expect(SYSTEM_PROMPT).toContain("open make_widget first"); // the one line that is always there
    expect(WRITE_GUIDE.length).toBeLessThan(12_000); // about 3,000 tokens
  });
});

describe("using one", () => {
  const made = async () => {
    const t = setup();
    await t.say("Make me a shopping list", MADE);
    const { id } = store().list()[0]!;
    t.sent.length = 0;
    return { ...t, id };
  };
  const items = (...names: string[]) => names.map((text) => ({ text }));

  it("keeps what the user put in", async () => {
    const t = await made();
    t.keeper.changed(t.id, JSON.stringify({ $items: items("Milk"), $draft: "Br" }));
    expect(store().list()[0]!.state).toEqual({ $items: items("Milk"), $draft: "Br" });
    expect(t.sent).toEqual([]); // the page has it already
  });

  it("lets the user say it instead, and sends only what changed", async () => {
    const t = await made();
    t.keeper.changed(t.id, JSON.stringify({ $items: items("Milk"), $draft: "Br" }));
    const { user } = await t.say("Add eggs", [change('@Set($items, @Concat($items, {text: "Eggs"}))')], "Eggs are on it.");
    expect(user).toContain('$items, a list, each with its place:\n  0: {"text":"Milk"}'); // it is on the screen, so the AI sees what is in it
    expect(user).not.toContain(WRITE_GUIDE);
    expect(JSON.parse(last(t.sent).state!)).toEqual({ $items: items("Milk", "Eggs") }); // what is being typed is left alone
    expect(store().list()[0]!.state.$draft).toBe("Br");
    expect(t.calls).toHaveLength(3);
  });

  it("puts it away and brings it back with the same things in it, also after a restart", async () => {
    const t = await made();
    t.keeper.changed(t.id, JSON.stringify({ $items: items("Milk") }));
    await t.say("Hide it", "Gone.\n```hide Shopping list\n");
    expect(t.sent.some((m) => m.type === "widget.hide" && m.id === t.id)).toBe(true);

    const later = setup(); // Fiever was quit in between
    await later.say("Can you show me my shopping list?", "Here it is.\n```show Shopping list\n```\n");
    expect(later.calls.at(-2)!.user).toContain('put away: "Shopping list"'.replace("put", "Put"));
    expect(last(later.sent)).toMatchObject({ id: t.id, writing: false, state: JSON.stringify({ $items: items("Milk") }) });
  });

  it("brings it back also when the AI forgot the marks, and nobody hears the command", async () => {
    const t = await made();
    t.keeper.closed(`kept:${t.id}`);
    await t.say("I still don't see it", "I'm bringing it back.\nshow Shopping list.", "NO");
    expect(last(t.sent)).toMatchObject({ id: t.id, writing: false });
    expect(t.spoken()).toEqual(["I'm bringing it back."]);
  });

  it("deletes nothing when the marks are missing, but asks for the line again", async () => {
    const t = await made();
    let kept = 0;
    async function* again() {
      kept = store().list().length; // when it is asked again, the list is still there
      yield "It's gone.\n```delete Shopping list\n";
    }
    await t.say("Delete my shopping list", "Deleted.\ndelete Shopping list", again());
    expect(kept).toBe(1);
    expect((t.calls.at(-1)!.messages.at(-1) as { content: string }).content).toContain("```delete Shopping list");
    expect(store().list()).toEqual([]);
    expect(t.spoken()).toEqual(["It's gone."]); // and not "Deleted.", which wasn't true yet
  });

  it("acts in one that is put away, without opening it", async () => {
    const t = await made();
    t.keeper.closed(`kept:${t.id}`);
    await t.say("Put eggs on my shopping list", [change('@Set($items, @Concat($items, {text: "Eggs"}))', "shopping list")], "Done.");
    expect(shows(t.sent)).toEqual([]);
    expect(store().list()[0]!.state).toMatchObject({ $items: items("Eggs") });
  });

  it("changes how it looks and keeps what is in it", async () => {
    const t = await made();
    t.keeper.changed(t.id, JSON.stringify({ $items: items("Milk"), $draft: "" }));
    await t.say("Number the shopping list", `Numbered.\n${block('items = Stack(@Each(@Range(@Count($items)), "i", Text(i + 1 + ". " + $items[i].text)))')}`);
    const [widget, ...others] = store().list();
    expect(others).toEqual([]);
    expect(widget).toMatchObject({ id: t.id, state: { $items: items("Milk") } });
    expect(widget!.program).toContain("@Range");
    expect(widget!.program).toContain("Input("); // the lines it didn't write are still there
  });

  it("makes a second one when the AI didn't know there was one, instead of writing over it", async () => {
    const t = await made();
    t.keeper.changed(t.id, JSON.stringify({ $items: items("Milk") }));
    t.keeper.closed(`kept:${t.id}`);
    await t.say("I need something for groceries", MADE);
    expect(store().list().map(({ name }) => name).sort()).toEqual(["Shopping list", "Shopping list 2"]);
    expect(store().get(t.id)!.state).toEqual({ $items: items("Milk") });
  });

  it("tells the AI when it got a name or an action wrong", async () => {
    const t = await made();
    const { messages } = await t.say("Tick off milk", ["Ticked.", change("@Set($items, nope)")], "Hm.");
    expect((messages.at(-1) as { results: { text: string }[] }).results[0]!.text).toContain("nope");
    expect(t.spoken()).not.toContain("Ticked.");
    await t.say("Show my recipes", "Here.\n```show Recipes\n");
    expect((t.calls.at(-2)!.messages.at(-1) as { content: string }).content).toContain('There is no widget called "Recipes". There is "Shopping list".');
  });

  it("deletes one, and can still bring it back for a week", async () => {
    const t = await made();
    await t.say("Delete my shopping list", "Deleted.\n```delete Shopping list\n");
    expect(store().list()).toEqual([]);
    expect(t.sent.filter((m) => m.type === "widgets").at(-1)).toEqual({ type: "widgets", widgets: [] });
    clock = new Date("2027-01-01T10:00:00Z");
    await setup().say("No wait, bring the shopping list back", "Phew.\n```show Shopping list\n");
    expect(store().list()).toHaveLength(1);
    await setup().say("Delete my shopping list", "Deleted.\n```delete Shopping list\n");
    clock = new Date("2027-01-09T10:00:00Z");
    expect(store().restore("Shopping list")).toBeUndefined();
    expect(readdirSync(folder)).toEqual([]);
  });

  it("is known to be on the screen after the helper had to start again", async () => {
    const t = await made();
    const again = setup();
    again.keeper.changed(t.id, JSON.stringify({ $items: items("Milk") }));
    await again.say("What's missing?");
    expect(again.calls.at(-2)!.user).toContain('On the screen: "Shopping list"');
  });

  it("is a window the app closes by itself, too", async () => {
    const t = await made();
    expect(t.keeper.closed("drawing")).toBe(false);
    expect(t.keeper.closed(`kept:${t.id}`)).toBe(true);
    t.keeper.openById(t.id);
    expect(last(t.sent).id).toBe(t.id);
  });
});

describe("the files", () => {
  it("are only for the user, and a damaged one harms nobody", async () => {
    await setup().say("Make me a shopping list", MADE);
    const [file] = readdirSync(folder);
    expect(statSync(join(folder, file!)).mode & 0o777).toBe(0o600);
    writeFileSync(join(folder, "broken.json"), "{");
    writeFileSync(join(folder, "other.json"), '{"name": "?"}');
    expect(store().list()).toHaveLength(1);
    expect(JSON.parse(readFileSync(join(folder, file!), "utf8"))).toMatchObject({ name: "Shopping list" });
  });

  it("finds one by what people call it", () => {
    const s = store();
    for (const name of ["To-do", "Planets quiz", "Rivers quiz"]) s.save({ id: s.newId(), name, program: "", checks: [], state: {} });
    expect(s.find("to do list")?.name).toBe("To-do");
    expect(s.find("PLANETS QUIZ!")?.name).toBe("Planets quiz");
    expect(s.find("quiz")).toBeUndefined(); // it could be either
  });
});
