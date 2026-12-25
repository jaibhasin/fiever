// playScenes.mjs: what dev/play.mjs does with each drawing of playAnswers.ts, from the first touch to the end.
import { CIRCUIT, CONNECT, ENGINE, HEART, HEART_QUIZ, LAUNCH, LOAN, NOUGHTS } from "./playAnswers.ts";

/** The two ends of a board's lowest row are level, and as far from the middle on both sides. */
async function facesTheUser(part, assert, left, right) {
  const [a, b] = [await part(left), await part(right)];
  assert.ok(Math.abs(a.y - b.y) < 0.03 && Math.abs(a.x + b.x - 1) < 0.05, `the board is turned away: ${JSON.stringify([a, b])}`);
}

export const scenes = {
  noughts: {
    async play({ answer, tap, shot, wait, did, turnIs, part, page, assert }) {
      await answer(...NOUGHTS);
      await turnIs("Your turn");
      await shot("your turn");
      await facesTheUser(part, assert, "board_c6", "board_c8");
      await tap(0.5, 0.5);
      await wait(120);
      await shot("tapped");
      await turnIs("Fiever's turn");
      assert.deepEqual(await did(), ["played b2"]);
      await wait(700);
      await answer('play_1 = Move("a1")');
      await turnIs("Your turn");
      await shot("fiever played");
      for (const [square, reply] of [["board_c2", "b1"], ["board_c6", undefined]]) {
        const at = await part(square);
        await tap(at.x, at.y);
        await wait(700);
        if (reply) await answer(`play_${reply} = Move("${reply}")`);
      }
      await turnIs("You win");
      await wait(900);
      await shot("you win");
      assert.equal((await did()).at(-1), "played a3, and won the game");
      await page.getByRole("button", { name: "Play again" }).click();
      await turnIs("Fiever's turn"); // the other side begins
      await page.evaluate(() => window.fiever.settled()); // the AI could not be reached
      await turnIs("Your turn");
      await wait(900);
      await shot("played without the AI");
    },
  },
  "connect-four": {
    dark: true,
    async play({ answer, tap, shot, wait, did, turnIs, part, assert }) {
      await answer(...CONNECT);
      await shot("empty");
      await facesTheUser(part, assert, "board_c35", "board_c41");
      await tap(0.5, 0.35);
      await wait(250);
      await shot("falling");
      await wait(900);
      assert.deepEqual(await did(), ["played d6"]);
      await answer('play_1 = Move("d")');
      for (const [square, reply] of [["board_c4", "c"], ["board_c5", "f"]]) {
        const at = await part(square);
        await tap(at.x, at.y);
        await wait(900);
        await answer(`play_${reply} = Move("${reply}")`);
      }
      await turnIs("Your turn");
      await wait(1800);
      await shot("later");
    },
  },
  "heart-quiz": {
    async play({ answer, tap, shot, wait, did, turnIs, part, page, assert }) {
      await answer(...HEART, HEART_QUIZ);
      await turnIs("Where does blood leave for the whole body?  1 of 4");
      await shot("first question");
      const touch = async (id) => {
        const at = await part(id);
        await tap(at.x, at.y);
        await wait(700);
      };
      await touch("aorta");
      await turnIs("Which one takes blood to the lungs?  2 of 4");
      await shot("right");
      await touch("vein");
      await shot("wrong");
      await touch("lungArtery"); // at the second try, so it comes back
      await touch("leftSide");
      await touch("vein");
      await turnIs("Which one takes blood to the lungs?  4 of 4");
      await shot("the missed one is back");
      assert.deepEqual(await did(), []); // no AI was needed so far
      await touch("lungArtery");
      await turnIs("You know all 4 now, 3 at the first try");
      await shot("done");
      assert.match((await did())[0], /3 of 4 parts at the first try. Not yet sure of: Lung artery/);
      assert.deepEqual(await page.evaluate(() => window.__labelled()), ["aorta", "leftSide", "lungArtery", "vein"]); // each points at its part
    },
  },
  "jet-engine": {
    async play({ answer, shot, wait, slide, said, page, text, assert }) {
      // The voice is still going: the slider has to work all the same.
      await answer({ speaking: true }, ...ENGINE);
      await wait(700);
      await shot("idling");
      for (const v of [40, 60, 80, 100]) await slide("throttle", v);
      await page.waitForFunction(() => window.__fits(), undefined, { timeout: 8000 }); // the flame has grown
      await wait(900);
      await shot("full power");
      assert.equal(await text(".oui3-metric-value"), "120 kN");
      assert.equal(await text(".oui3-slider-value"), "100%");
      assert.match((await said()).at(-1).note, /\$throttle = 100/);
      assert.equal((await said()).filter((s) => s.did).length, 0); // sliding costs nothing
      await answer("$throttle = 0");
      await wait(700);
      await shot("fiever turned it off");
      assert.equal(await page.locator(".oui3-slider").inputValue(), "0");
    },
  },
  circuit: {
    dark: true,
    async play({ answer, tap, shot, wait, slide, said, did, part, page, text, assert }) {
      await answer(...CIRCUIT);
      await wait(500);
      await shot("open");
      const lever = await part("lever");
      await tap(lever.x, lever.y);
      await wait(800);
      await shot("closed");
      assert.match((await said()).at(-1).note, /\$closed = true/);
      assert.equal(await text(".oui3-metric-value"), "0.15 A");
      await slide("cells", 2);
      await wait(800);
      await shot("two batteries");
      await slide("cells", 3);
      await wait(800);
      await shot("burnt out");
      assert.equal(await text(".oui3-metric-value"), "0 A");
      await page.getByRole("button", { name: "Why?" }).click();
      await wait(300);
      assert.deepEqual(await did(), ["burnt the bulb with 3 batteries and asks why"]);
    },
  },
  "loan-compare": {
    async play({ answer, shot, wait, slide, page, assert }) {
      await answer(...LOAN);
      await wait(700);
      const outs = () => page.locator(".oui3-metric-value").allTextContents();
      assert.deepEqual(await outs(), ["₹43,391", "₹46,607", "8 lakh"]);
      await shot("one percent apart");
      await slide("rateB", 12);
      await slide("years", 30);
      await wait(900);
      assert.deepEqual(await outs(), ["₹38,446", "₹51,431", "47 lakh"]);
      await shot("30 years at 12 percent");
    },
  },
  "hit-the-ring": {
    async play({ answer, shot, wait, slide, text, assert }) {
      await answer(...LAUNCH);
      await wait(700);
      await shot("too short");
      await slide("angle", 45);
      await slide("speed", 14);
      await wait(900);
      await shot("hit");
      assert.equal(await text(".oui3-metric-value"), "20 m");
    },
  },
  "ask-about": {
    async play({ answer, tap, shot, wait, did, part, page, assert }) {
      await answer(...HEART, 'fig = Figure("The heart", [rightSide, leftSide, aorta, lungArtery, vein, valve, lRight])', 'lRight = Label(rightSide, "Right side", {side: "left", tone: "sky"})');
      const at = await part("valve");
      await page.mouse.move(400, 200);
      await tap(at.x, at.y);
      await wait(1200);
      await shot("tapped");
      assert.deepEqual(await did(), []);
      assert.equal(await page.locator(".fv-ask").textContent(), "Ask about the valve");
      await page.locator(".fv-ask").click();
      assert.deepEqual(await did(), ["tapped the valve and wants to know about it"]);
      await wait(400);
      await answer('lValve = Label(valve, "Valve", {side: "right", tone: "lemon"})', 'fig = Figure("The heart", [rightSide, leftSide, aorta, lungArtery, vein, valve, lRight, lValve])');
      await wait(400);
      await shot("fiever answered");
      assert.equal(await page.locator(".fv-ask").count(), 0);
      // Turning the model is not a tap.
      const box = await page.locator(".oui3-figure-viewport").boundingBox();
      await page.mouse.move(box.x + 380, box.y + 260);
      await page.mouse.down();
      await page.mouse.move(box.x + 300, box.y + 250, { steps: 6 });
      await page.mouse.up();
      await wait(300);
      assert.equal(await page.locator(".fv-ask").count(), 0);
    },
  },
};
