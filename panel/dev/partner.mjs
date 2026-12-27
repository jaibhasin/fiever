// partner.mjs: lets Fiever take part in widgets on a pretend Mac screen, and checks what comes of it: its move in a
// game, the lock while it thinks, "Try again", and the right one of two things with the same name. Development only.
//   node dev/serve.mjs &   then   node dev/partner.mjs [out-folder]
// Needs Playwright with Chromium. PRINT_SCREENS=1 also prints the pictures into the log, as screens.mjs does.
//
// The page, the rules and the helper's code are the real ones (widgets/keeper.ts, widgets/partner.ts). Only what the AI
// answers is written here. For the real AI, see helper/dev/try-partner.ts.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { standIn } from "../../helper/dev/standIns.ts";
import { WidgetKeeper } from "../../helper/src/widgets/keeper.ts";
import { change } from "../../helper/src/widgets/program.ts";
import { WidgetStore } from "../../helper/src/widgets/store.ts";

const out = process.argv[2] ?? "partner";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** One saved widget in its window, with the helper behind it as in the app. */
async function open(name, program, state = {}) {
  const page = await browser.newPage({ viewport: { width: 456, height: 620 }, deviceScaleFactor: 2 });
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.goto("http://127.0.0.1:5211/widget-desk.html");

  /** What the AI does next, given by the test when it is asked. */
  let answer;
  const model = {
    async *stream() {
      const input = await new Promise((resolve, reject) => (answer = { resolve, reject }));
      yield { calls: [{ id: "1", name: "act", input }], replay: [] };
    },
  };
  const store = new WidgetStore(await mkdtemp(join(tmpdir(), "fiever-partner-")));
  const id = store.newId();
  store.save({ id, name, program, checks: [], state });
  let toPage = Promise.resolve(); // in order, as in the app
  const send = (message) => {
    if (message.type !== "widget.show") return;
    toPage = toPage.then(() => page.evaluate((w) => desk.show({ ...w, x: 20, y: 10 }), message));
  };
  const keeper = new WidgetKeeper({ store, send, partner: { model: () => model, say: () => {} } });
  await page.exposeFunction("heard", (_, note) => {
    if (note.state) keeper.changed(id, note.state);
    if (note.asked) void keeper.partner.asked(id, note.asked);
    if (note.retry) void keeper.partner.retry(id);
  });
  keeper.openById(id);
  await toPage;
  const inside = await (await page.waitForSelector("iframe")).contentFrame();
  await inside.waitForSelector(".openui-three-root:not(.oui3-streaming)", { state: "attached" });
  await page.waitForTimeout(1200); // the parts of a figure grow in

  const until = async (what, isTrue) => {
    for (let i = 0; i < 100; i++) {
      if (await isTrue()) return;
      await page.waitForTimeout(100);
    }
    assert.fail(`waited too long for ${what}`);
  };
  const widget = {
    inside, until,
    state: () => store.get(id).state,
    text: () => inside.evaluate(() => document.body.innerText),
    /** Tap in the 3D figure, at parts of its width and height. */
    async tap(x, y) {
      const box = await inside.locator(".oui3-figure-viewport").boundingBox();
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
      await page.waitForTimeout(500);
    },
    isAsked: () => until("the AI to be asked", () => answer !== undefined),
    /** The AI answers with this action, or with an error. */
    async answers(input) {
      await widget.isAsked();
      const { resolve, reject } = answer;
      answer = undefined;
      input instanceof Error ? reject(input) : resolve(input);
    },
    isFree: () => until("the widget to be the user's again", async () => !keeper.partner.isThinking(id) && !(await inside.evaluate(() => document.body.classList.contains("locked")))),
    /** The user says something, and the AI uses its tool. `steps` gets what the AI was told. */
    async says(words, steps) {
      const { text, told } = await keeper.note(words);
      const reply = keeper.answer(told);
      const { ok, text: heard } = await reply.use({ widget: name, steps: steps(text) });
      assert.ok(ok, heard);
      await toPage;
    },
    async shot(file) {
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${out}/${file}.jpg`, type: "jpeg", quality: 86 });
      if (!process.env.PRINT_SCREENS) return;
      const data = (await readFile(`${out}/${file}.jpg`)).toString("base64");
      console.log(`SCREEN-BEGIN ${file}.jpg`);
      for (let i = 0; i < data.length; i += 8000) console.log(`SCREEN ${data.slice(i, i + 8000)}`);
      console.log("SCREEN-END");
    },
    async end() {
      await page.close();
      assert.deepEqual(problems, []);
    },
  };
  return widget;
}

/** The game in helper/dev/widgets has a rule for the other side. These lines hand that side over to Fiever. */
async function gameWithFiever() {
  const { name, code } = await standIn("noughts");
  const squares = /^squares = .*$/m.exec(code.program)[0].replace(/Action\(\[@Set\(\$cells, @Replace.*?"O"\)\)\]\)/, 'Action([@Set($cells, @Replace($cells, i, $turn)), @Set($turn, $turn == "X" ? "O" : "X")])');
  assert.match(squares, /\$turn/);
  const { program } = await change(code, `root = Stack([fig, bar, yours])
$turn = "X"
${squares}
yours = Timer(0, @ToAssistant("You play the noughts, O. Take the best free square."), $turn == "O" && !over)`);
  return open(name, program);
}

const FORM = `root = Card("Book a table", [form, done])
$booked = null
$day = "Friday"
form = Form("table", [Input("who", "Name", null, {required: true}), Input("mail", "Email", null, {required: true, email: true}), Select("day", [SelectItem("Friday", "Friday"), SelectItem("Saturday", "Saturday")], $day), Slider("people", 1, 8, 1, $people, "People"), Button("Book", Action([@Set($booked, $day + " for " + $people)]))])
$people = 2
done = $booked == null ? null : Text("Booked: " + $booked, "heading")`;

const tests = {
  async "a game against Fiever"() {
    const game = await gameWithFiever();
    await game.tap(0.5, 0.5);
    await game.isAsked();
    assert.equal(game.state().$cells[4], "X");
    assert.match(await game.text(), /Fiever is thinking/);
    await game.shot("thinking");
    await game.tap(0.27, 0.72);
    assert.equal(game.state().$cells.filter(Boolean).length, 1, "nothing can be pressed while Fiever thinks");
    await game.answers({ steps: [{ press: "square 5" }] }); // that one is taken, so the widget refuses
    await game.answers({ steps: [{ press: "square 3" }] });
    await game.isFree();
    assert.deepEqual(game.state(), { $cells: ["", "", "O", "", "X", "", "", "", ""], $turn: "X" });
    await game.tap(0.27, 0.72);
    await game.isAsked();
    assert.equal(game.state().$cells.filter((c) => c === "X").length, 2, "and then it is the user's turn again");
    await game.answers({ steps: [{ press: "square 1" }] });
    await game.isFree();
    await game.shot("game");
    await game.end();
  },
  async "an answer that fails"() {
    const game = await gameWithFiever();
    await game.tap(0.5, 0.5);
    await game.answers(new Error("no internet, say"));
    await game.isFree();
    assert.match(await game.text(), /That didn't work\.\s*Try again/);
    await game.shot("try-again");
    await game.inside.getByRole("button", { name: "Try again" }).click();
    await game.answers({ steps: [{ press: "square 1" }] });
    await game.isFree();
    assert.equal(game.state().$cells[0], "O");
    assert.doesNotMatch(await game.text(), /Try again|thinking/);
    await game.end();
  },
  async "the right one of two with the same name"() {
    const { name, code } = await standIn("todo");
    const item = (id, text) => ({ id, text, done: false });
    const list = await open(name, code.program, { $todos: [item(1, "Milk"), item(2, "Call Mom"), item(3, "Milk"), item(4, "Eggs")] });
    await list.shot("list-before");
    await list.says("Delete the second milk.", (told) => {
      const crosses = [...told.matchAll(/"✕" \(button\) next to "(\w[^"]*)": (#\S+)/g)];
      assert.deepEqual(crosses.map(([, words]) => words), ["Milk", "Call Mom", "Milk", "Eggs"]);
      return [{ press: crosses[2][2] }];
    });
    assert.deepEqual(list.state().$todos.map(({ id }) => id), [1, 2, 4]);
    await list.until("the page to show it", async () => (await list.text()).includes("3 left"));
    await list.shot("list-after");
    await list.end();
  },
  async "a form"() {
    const form = await open("Book a table", FORM);
    await form.says("Book a table for five on Saturday. I'm Asha, asha@example.com.", () => [
      { fill: [{ control: "Name", value: "Asha" }, { control: "Email", value: "asha@example.com" }, { control: "day", value: "Saturday" }, { control: "People", value: 5 }], press: "Book" },
    ]);
    await form.until("the page to show it", async () => (await form.text()).includes("Booked: Saturday for 5"));
    await form.shot("form");
    await form.end();
  },
};

const failed = [];
for (const [what, run] of Object.entries(tests)) {
  try {
    await run();
    console.log(`ok ${what}`);
  } catch (error) {
    failed.push(what);
    console.log(`FAILED ${what}: ${error.stack}`);
  }
}
await browser.close();
if (failed.length > 0) {
  console.log(`${failed.length} failed: ${failed.join(", ")}`);
  process.exit(1);
}
