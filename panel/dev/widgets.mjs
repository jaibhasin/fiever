// widgets.mjs: makes widgets on a pretend Mac screen, uses them as a person would, puts them away and brings them
// back, and checks what is in them after every step. It takes pictures, or a film with VIDEO=1. Development only.
//   node dev/serve.mjs &   then   node dev/widgets.mjs [out-folder] [widget ...]
// Needs Playwright with Chromium. PRINT_SCREENS=1 also prints the pictures into the log, as screens.mjs does.
//
// No AI is asked. The programs in helper/dev/widgets are written by hand, in the form the AI has to write them. They
// go through the helper's real code: the same reading, checks and "act" that a real answer goes through.
import assert from "node:assert/strict";
import { mkdir, readFile, rename } from "node:fs/promises";
import { chromium } from "playwright";
import { standIn, standInNames } from "../../helper/dev/standIns.ts";
import { act, findProblems } from "../../helper/src/widgets/program.ts";

const out = process.argv[2] ?? "widgets";
const wanted = process.argv.slice(3);
const film = !!process.env.VIDEO;
await mkdir(out, { recursive: true });

async function print(file) {
  if (!process.env.PRINT_SCREENS) return;
  const data = (await readFile(`${out}/${file}`)).toString("base64");
  // In one go, because several widgets are used at the same time.
  console.log(`SCREEN-BEGIN ${file}`);
  for (let i = 0; i < data.length; i += 8000) console.log(`SCREEN ${data.slice(i, i + 8000)}`);
  console.log("SCREEN-END");
}

// 3D needs WebGL, which has no graphics card to use here.
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** A pretend screen, and everything a user can do on it. */
async function open({ width, height, dark = false }) {
  const size = { width, height };
  const context = await browser.newContext({
    viewport: size, deviceScaleFactor: film ? 1 : 2, colorScheme: dark ? "dark" : "light", ...(film ? { recordVideo: { dir: out, size } } : {}),
  });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => ["error", "warning"].includes(message.type()) && /\[fiever\]|Error/.test(message.text()) && problems.push(message.text()));
  await page.goto("http://127.0.0.1:5211/widget-desk.html");
  const programs = {};
  /**
   * Wait until the finished widget is on the page. A slow machine needs seconds for a 3D board, and a tap on a board
   * that isn't drawn yet hits nothing. Two frames, because the second starts when the first has been drawn.
   */
  const drawn = async (name) => {
    const frame = await (await page.evaluateHandle((n) => desk.frame(n), name)).asElement().contentFrame();
    await frame.waitForSelector(".openui-three-root:not(.oui3-streaming)", { state: "attached" });
    await frame.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  };
  const user = {
    page, problems,
    wait: (ms) => page.waitForTimeout(ms),
    say: async (words) => {
      await page.evaluate((w) => desk.say("You", w), words);
      if (film) await page.waitForTimeout(1300);
    },
    /** The AI writes it: the page gets the first lines, then more of them, as they come. */
    async make(file, place) {
      const { name, code } = await standIn(file);
      assert.deepEqual(await findProblems(code), [], `${file} has a mistake`);
      programs[name] = code.program;
      const lines = code.program.split("\n");
      for (let n = 1; n < lines.length; n++) {
        await page.evaluate((w) => desk.show(w), { name, program: lines.slice(0, n).join("\n"), writing: true, ...place });
        await page.waitForTimeout(film ? 160 : 15);
      }
      await page.evaluate((w) => desk.show(w), { name, program: code.program, ...place });
      await page.evaluate(() => desk.quiet());
      await drawn(name);
      await page.waitForTimeout(700);
      return user.widget(name, place);
    },
    widget(name, place) {
      const inside = async () => (await page.evaluateHandle((n) => desk.frame(n), name)).asElement().contentFrame();
      return {
        name,
        text: async () => (await inside()).evaluate(() => document.body.innerText),
        async press(words) {
          await (await inside()).getByRole("button", { name: words, exact: true }).first().click();
          await page.waitForTimeout(film ? 550 : 120);
        },
        async tick(words) {
          await (await inside()).locator("label", { hasText: words }).first().click();
          await page.waitForTimeout(film ? 550 : 120);
        },
        async type(words) {
          const field = (await inside()).locator("input.oui3-input").first();
          await field.click();
          assert.equal(await page.evaluate(() => desk.typing), true, "a click into the field asks for the keyboard");
          await field.pressSequentially(words, { delay: film ? 55 : 5 });
          await field.press("Enter");
          await page.waitForTimeout(film ? 450 : 120);
        },
        async slide(label, value) {
          await (await inside()).locator(".oui3-field", { hasText: label }).locator("input[type=range]").first().evaluate((el, v) => {
            el.value = v;
            el.dispatchEvent(new Event("input", { bubbles: true }));
          }, String(value));
          await page.waitForTimeout(film ? 500 : 150);
        },
        /** Tap in the 3D figure, at parts of its width and height. */
        async tap(x, y) {
          const box = await (await inside()).locator(".oui3-figure-viewport").boundingBox();
          await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: film ? 12 : 1 });
          await page.waitForTimeout(film ? 250 : 60);
          await page.mouse.down();
          await page.mouse.up();
          await page.waitForTimeout(film ? 800 : 400);
        },
        state: async () => {
          await page.waitForTimeout(500); // it is reported a moment late, and later still on a busy machine
          await page.waitForFunction((n) => desk.saved[n], name, { timeout: 10_000 });
          return JSON.parse((await page.evaluate((n) => desk.saved[n], name)) ?? "{}");
        },
        /** What the helper does with a `do` block: works out the new values, and sends only those. */
        async tell(words, action) {
          await page.evaluate((n) => desk.listening(n, true), name);
          await user.say(words);
          await page.evaluate((n) => desk.listening(n, false), name);
          const state = JSON.stringify(await act(programs[name], await this.state(), action));
          await page.evaluate((w) => { // the helper keeps it, and the page shows it
            desk.saved[w.name] = w.state;
            return desk.show(w);
          }, { name, program: programs[name], state });
          await page.waitForTimeout(film ? 900 : 200);
          await page.evaluate(() => desk.quiet());
        },
        async hide() {
          await page.evaluate((n) => desk.hide(n), name);
          await page.waitForTimeout(film ? 900 : 100);
          await page.evaluate(() => desk.quiet());
        },
        async show() {
          await page.evaluate(([w, n]) => desk.show({ ...w, state: desk.saved[n] ?? null }), [{ name, program: programs[name], ...place }, name]);
          await page.waitForTimeout(film ? 1200 : 700);
          await page.evaluate(() => desk.quiet());
        },
      };
    },
    async shot(file) {
      if (film) return; // a picture makes the film jump
      await page.screenshot({ path: `${out}/${file}.jpg`, type: "jpeg", quality: 86 });
      await print(`${file}.jpg`);
    },
    async end(file) {
      const video = page.video();
      await context.close();
      if (video) await rename(await video.path(), `${out}/${file}.webm`);
      assert.deepEqual(problems, []);
    },
  };
  return user;
}

const has = async (widget, ...words) => {
  const text = await widget.text();
  for (const word of words) assert.ok(text.includes(word), `"${word}" is missing in ${widget.name}:\n${text}`);
};

/** What a person does with each. Everything else that a widget should do is in its own checks. */
const uses = {
  async todo(user, place) {
    await user.say("Make me a to-do list.");
    const list = await user.make("todo", place);
    await list.type("Book the train to Hyderabad");
    await list.type("Call Mom");
    await has(list, "Call Mom", "2 left");
    await list.tick("Call Mom");
    await list.tell("Add milk and eggs.", '@Set($todos, @Concat($todos, [{id: 3, text: "Milk", done: false}, {id: 4, text: "Eggs", done: false}]))');
    await has(list, "Milk", "Eggs", "3 left");
    return list;
  },
  async noughts(user, place) {
    await user.say("Let's play noughts and crosses.");
    const game = await user.make("noughts", place);
    await game.tap(0.5, 0.5);
    const { $cells } = await game.state();
    assert.equal($cells.filter((c) => c === "X").length, 1, "a tap on a square plays there");
    assert.equal($cells.filter((c) => c === "O").length, 1, "and is answered");
    return game;
  },
  async calculator(user, place) {
    await user.say("I need a calculator.");
    const calculator = await user.make("calculator", place);
    for (const key of ["1", "8", "4", "0", "×", ".", "1", "8", "="]) await calculator.press(key);
    await has(calculator, "331.2");
    return calculator;
  },
  async quiz(user, place) {
    await user.say("Quiz me on the planets.");
    const quiz = await user.make("quiz", place);
    await quiz.press("Jupiter");
    await has(quiz, "Yes!");
    await quiz.press("Next");
    await quiz.press("Venus");
    await has(quiz, "It's Mercury", "2 of 5");
    return quiz;
  },
  async coin(user, place) {
    await user.say("Toss a coin.");
    const coin = await user.make("coin", place);
    for (let i = 0; i < 3; i++) await coin.press("Toss");
    const { $heads, $tails } = await coin.state();
    assert.equal($heads + $tails, 3);
    return coin;
  },
  async puzzle(user, place) {
    await user.say("Give me a sliding puzzle.");
    const puzzle = await user.make("puzzle", place);
    // It mixes itself, 60 moves in about 2 seconds, or more on a busy machine.
    for (let i = 0; i < 40 && !(await puzzle.text()).includes("0 moves"); i++) await user.wait(250);
    await has(puzzle, "0 moves");
    return puzzle;
  },
  async balls(user, place) {
    await user.say("Show me how gravity changes a bouncing ball.");
    const balls = await user.make("balls", place);
    await user.wait(film ? 1500 : 600);
    await balls.slide("Gravity", 1.6);
    await user.wait(film ? 2000 : 600);
    return balls;
  },
  async timer(user, place) {
    await user.say("Start a focus timer.");
    const timer = await user.make("timer", place);
    await timer.press("Start");
    await user.wait(1600);
    await has(timer, "24:5", "Pause");
    return timer;
  },
};

const names = standInNames.filter((name) => wanted.length === 0 || wanted.includes(name));
const failed = [];
async function attempt(what, run) {
  try {
    await run();
    console.log(`ok ${what}`);
  } catch (error) {
    failed.push(what);
    console.log(`FAILED ${what}: ${error.message}`);
  }
}

if (film) {
  await attempt("film", async () => {
    const user = await open({ width: 1280, height: 800 });
    const list = await uses.todo(user, { x: 40, y: 30 });
    await user.say("Hide it for now.");
    await list.hide();
    const game = await uses.noughts(user, { x: 430, y: 30 });
    await game.tap(0.3, 0.72);
    await user.wait(700);
    await user.say("Show me my to-do list.");
    await list.show();
    await has(list, "Book the train to Hyderabad", "Eggs", "3 left");
    await user.wait(900);
    await uses.quiz(user, { x: 840, y: 30 });
    await user.wait(1200);
    await user.end("widgets");
  });
} else {
  // Three at a time: more would only wait for the software that stands in for a graphics card.
  const queue = names.flatMap((name) => [[name, false], [name, true]]);
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, dark] = next;
      await attempt(`${name}${dark ? " dark" : ""}`, async () => {
        const user = await open({ width: 456, height: 640, dark });
        const widget = await uses[name](user, { x: 20, y: 10 }).catch(async (error) => {
          await user.shot(`${name}-failed`);
          throw error;
        });
        await user.shot(`${name}-${dark ? "dark" : "light"}`);
        const before = await widget.text();
        await widget.hide();
        await widget.show();
        const after = await widget.text();
        if (name === "timer") assert.match(after, /24:5\d/, "the clock goes on from where it was");
        else assert.equal(after, before, "it comes back with the same things in it");
        await user.end(name);
      });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (wanted.length === 0) {
    await attempt("all at once", async () => {
      const user = await open({ width: 1720, height: 1180 });
      const heights = [0, 0, 0, 0];
      for (const [i, name] of names.entries()) {
        const column = i % 4;
        const widget = await uses[name](user, { x: 10 + column * 422, y: 10 + heights[column] });
        heights[column] += await user.page.evaluate((n) => desk.frame(n).getBoundingClientRect().height, widget.name);
      }
      await user.shot("all");
      await user.end("all");
    });
  }
}
await browser.close();
if (failed.length > 0) {
  console.log(`${failed.length} failed: ${failed.join(", ")}`);
  process.exit(1);
}
