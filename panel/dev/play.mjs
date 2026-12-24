// play.mjs: plays the scenes a user can touch in a real browser, taps them, and takes a picture before and
// after each tap. It also checks what the page tells the app. Development only; screens.yml runs it.
//   node dev/serve.mjs &   then   node dev/play.mjs [out-folder] [scene ...]
// Needs Playwright with Chromium. PRINT_SCREENS=1 also prints the pictures into the log, as screens.mjs
// does. VIDEO=1 films each scene instead. The lines the AI would write are in playScenes.mjs: no AI is asked.
import assert from "node:assert/strict";
import { mkdir, readFile, rename } from "node:fs/promises";
import { chromium } from "playwright";
import { scenes } from "./playScenes.mjs";

const out = process.argv[2] ?? "play";
const asked = process.argv.slice(3);
const size = { width: 760, height: 600 };
await mkdir(out, { recursive: true });

async function print(file) {
  if (!process.env.PRINT_SCREENS) return;
  const data = (await readFile(`${out}/${file}`)).toString("base64");
  console.log(`SCREEN-BEGIN ${file}`);
  for (let i = 0; i < data.length; i += 8000) console.log(`SCREEN ${data.slice(i, i + 8000)}`);
  console.log("SCREEN-END");
}

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failed = 0;
for (const [name, scene] of Object.entries(scenes)) {
  if (asked.length > 0 && !asked.some((a) => name.includes(a))) continue;
  const context = await browser.newContext({
    viewport: size, deviceScaleFactor: 1.5, colorScheme: scene.dark ? "dark" : "light",
    ...(process.env.VIDEO ? { recordVideo: { dir: out, size } } : {}),
  });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await page.goto("http://127.0.0.1:5211/play.html");
  let shots = 0;
  const tools = {
    page,
    /** One answer of the AI. With {speaking: true} first, the voice doesn't come to an end. */
    async answer(...codes) {
      const speaking = typeof codes[0] === "object" && codes.shift().speaking;
      await page.evaluate(
        ([lines, goesOn]) => {
          window.fiever.start();
          lines.forEach((code) => window.fiever.draw(0, code));
          window.fiever.lineStarted(0, 0.1);
          if (goesOn) return;
          window.fiever.finish();
          window.fiever.settled();
        },
        [codes, speaking],
      );
      await page.waitForTimeout(1600);
    },
    /** Moves a slider the way a hand does: with real input events, and only if it isn't locked. */
    async slide(name, value) {
      const input = page.locator(`input[name="${name}"]`);
      assert.equal(await input.isDisabled(), false, `${name} is locked`);
      await input.evaluate((el, v) => {
        el.value = v;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, String(value));
      await page.waitForTimeout(120);
    },
    /** Where a part is in the figure, for tap(). */
    part: (id) => page.evaluate((name) => window.__pointOf(name), id),
    text: (selector) => page.locator(selector).first().textContent(),
    async wait(ms) {
      await page.waitForTimeout(ms);
    },
    async shot(what) {
      if (process.env.VIDEO) return; // a picture makes the film jump
      const file = `${name}-${++shots}-${what}.jpg`;
      await page.screenshot({ path: `${out}/${file}`, type: "jpeg", quality: 80 });
      await print(file);
    },
    /** Tap at a place given as parts of the figure's width and height. */
    async tap(x, y) {
      const box = await page.locator(".oui3-figure-viewport").boundingBox();
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
    },
    said: () => page.evaluate(() => window.__said),
    did: () => page.evaluate(() => window.__said.flatMap((s) => (s.did ? [s.did] : []))),
    /** Waits until the strip says this. A slow machine needs a while. */
    async turnIs(text) {
      await page.waitForFunction((want) => document.querySelector(".fv-turn-text")?.textContent === want, text, { timeout: 8000 });
    },
    assert,
  };
  const began = Date.now();
  try {
    await scene.play(tools);
    assert.deepEqual(problems, []);
    console.log(`PASS ${name} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}: ${error.message}\n${problems.join("\n")}`);
    console.log(`  said: ${JSON.stringify(await tools.said().catch(() => null))}`);
    await tools.shot("failed").catch(() => {});
  }
  const video = page.video();
  await context.close();
  if (video) {
    await rename(await video.path(), `${out}/${name}.webm`);
    await print(`${name}.webm`);
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
