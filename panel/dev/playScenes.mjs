// playScenes.mjs: the scenes dev/play.mjs plays, each as the AI could write it after reading PLAY_GUIDE
// (helper/src/drawing/play.ts). One for every kind of play, from the first touch to the end.

const NOUGHTS = ["root = Stack([fig])", 'fig = Figure("Noughts and crosses", [board])', "board = Board({cols: 3, rows: 3, line: 3})"];

const HEART = [
  "root = Stack([fig])",
  'fig = Figure("The heart", [rightSide, leftSide, aorta, lungArtery, vein, valve, lRight])',
  'rightSide = Sphere(0.85, [-0.5, -0.1, 0], "paint:#5B7FC4", {scale: [0.9, 1.15, 0.85]})',
  'leftSide = Sphere(0.95, [0.45, -0.25, 0], "paint:#D65353", {scale: [0.9, 1.25, 0.9]})',
  'aorta = Tube([[0.25, 0.7, 0], [0.3, 1.5, 0], [0.85, 1.75, -0.1], [1.25, 1.2, -0.2]], 0.2, [0, 0, 0], "paint:#E88A4A")',
  'lungArtery = Tube([[-0.35, 0.7, 0.15], [-0.25, 1.35, 0.2], [-0.95, 1.6, 0.1]], 0.18, [0, 0, 0], "paint:#6D93DA")',
  'vein = Cyl(0.17, 1.5, [-1.05, 0.75, -0.1], "paint:#46639E")',
  'valve = Torus(0.3, 0.1, [0.2, 0.62, 0.35], "paint:#F0C9A0")',
];
const HEART_QUIZ =
  'quiz = Quiz([[aorta, "Aorta", "Where does blood leave for the whole body?", "It is as wide as a garden hose."], ' +
  '[lungArtery, "Lung artery", "Which one takes blood to the lungs?", "It is the only artery with tired blood."], ' +
  '[leftSide, "Left side", "Which side has to pump the hardest?", "Its wall is about three times as thick."], ' +
  '[vein, "Main vein", "Where does tired blood come back?", "It is the widest vein you have."]])';

const ENGINE = [
  'root = Stack([fig, row], "column")',
  "$throttle = 20",
  "rpm = @Round(700 + $throttle * 28)",
  "thrust = @Round(120 * @Pow($throttle / 100, 2))",
  'fig = Figure("Jet engine", [shell, fan, shaft, squeezer, burner, turbine, jet, air, lFan, lBurner, lJet])',
  'shell = Lathe([[1.1, -2.2], [1.25, -1.5], [1.15, 0.4], [0.7, 2]], [0, 0, 0], "paint:#C9D2DC", {axis: "x", thick: 0.06, cut: "z"})',
  'fan = Group([Repeat(Box([0.1, 0.95, 0.2], [0, 0.55, 0], "paint:#4F7CC0", {rotate: [0, 35, 0]}), 14, {ring: {radius: 0, axis: "x"}}), Sphere(0.24, [-0.12, 0, 0], "steel")], [-1.7, 0, 0], {spin: rpm / 400, spinAxis: "x"})',
  'shaft = Cyl(0.13, 3.1, [-0.1, 0, 0], "steel", {axis: "x"})',
  'squeezer = Group([Repeat(Box([0.08, 0.62, 0.14], [-0.4, 0.38, 0], "paint:#7FA6D9"), 14, {ring: {radius: 0, axis: "x"}}), Repeat(Box([0.08, 0.5, 0.14], [0, 0.32, 0], "paint:#7FA6D9"), 14, {ring: {radius: 0, axis: "x"}})], [-0.6, 0, 0], {spin: rpm / 250, spinAxis: "x"})',
  'burner = Torus(0.5, 0.2, [0.35, 0, 0], $throttle > 70 ? "glow:#FF7A2F" : $throttle > 0 ? "paint:#E08A3C" : "paint:#8A847E", {axis: "x"})',
  'turbine = Group([Repeat(Box([0.1, 0.5, 0.16], [0, 0.34, 0], "paint:#D9A441", {rotate: [0, -30, 0]}), 12, {ring: {radius: 0, axis: "x"}})], [1.1, 0, 0], {spin: rpm / 250, spinAxis: "x"})',
  'jet = Lathe([[0.5, 0], [0.34, $throttle * 0.009], [0.04, 0.05 + $throttle * 0.02]], [1.75, 0, 0], "glow:#FF9A4D", {axis: "x", opacity: 0.2 + $throttle * 0.006})',
  'air = Flow([[-3.3, 0.75, 0.3], [-1.5, 0.75, 0.3], [0.3, 0.6, 0.3], [2, 0.3, 0.3]], "#5FA8E6", {speed: 0.3 + $throttle * 0.03, count: 18})',
  'lFan = Label(fan, "Fan " + rpm + " rpm", {tone: "sky", side: "left"})',
  'lBurner = Label(burner, $throttle > 0 ? "Fuel burns" : "No fuel", {tone: "peach", side: "above"})',
  'lJet = Label(jet, "Pushes " + thrust + " kN", {tone: "lemon", side: "right"})',
  'row = Stack([dial, out], "row")',
  'dial = Slider("throttle", 0, 100, 5, $throttle, "Throttle (%)")',
  'out = Metric("Thrust (kN)", thrust)',
];

const CIRCUIT = [
  'root = Stack([fig, row], "column")',
  "$closed = false",
  "$cells = 1",
  "burnt = ($cells > 2 && $closed)",
  "amps = @Round($closed && !burnt ? $cells * 0.15 : 0, 2)",
  'fig = Figure("A simple circuit", [battery, tip, wireA, wireB, wireC, post1, post2, lever, bulb, socket, current, lSwitch, lBulb])',
  'battery = Repeat(Cyl(0.3, 0.52, [0, 0, 0], "paint:#3A8F5C", {axis: "x"}), $cells, {line: {step: [0.56, 0, 0]}}, [-2, -0.6, 0])',
  'tip = Cyl(0.1, 0.1, [-1.7 + ($cells - 1) * 0.56, -0.6, 0], "gold", {axis: "x"})',
  'wireA = Tube([[-1.7, -0.6, 0], [0.3, -0.6, 0], [1.7, -0.6, 0], [1.7, 0.3, 0]], 0.05, [0, 0, 0], "copper")',
  'wireB = Tube([[-2.2, -0.6, 0], [-2.7, -0.6, 0], [-2.7, 0.8, 0], [-1.3, 0.8, 0]], 0.05, [0, 0, 0], "copper")',
  'wireC = Tube([[-0.2, 0.8, 0], [0.9, 0.8, 0], [1.45, 0.45, 0]], 0.05, [0, 0, 0], "copper")',
  'post1 = Sphere(0.13, [-1.3, 0.8, 0], "gold")',
  'post2 = Sphere(0.13, [-0.2, 0.8, 0], "gold")',
  'lever = Group([Box([1.15, 0.14, 0.24], [0.55, 0, 0], "paint:#E8553D", {bevel: 0.04}), Sphere(0.17, [1.15, 0.1, 0], "paint:#2B2F36")], [-1.3, 0.85, 0], {rotate: [0, 0, $closed ? 0 : 38]}, @Set($closed, !$closed))',
  'bulb = Sphere(0.45, [1.7, 0.95, 0], burnt ? "paint:#3B3634" : $closed ? ($cells > 1 ? "glow:#FFE08A" : "glow:#D99A3C") : "paint:#D9DDE2")',
  'socket = Cyl(0.24, 0.4, [1.7, 0.42, 0], "steel")',
  'current = Flow([[-1.7, -0.6, 0.12], [1.7, -0.6, 0.12], [1.7, 0.4, 0.12]], "#FFC64D", {speed: amps * 6, count: amps > 0 ? 16 : 0, size: 0.07})',
  'lSwitch = Label(lever, $closed ? "Closed" : "Tap to close", {tone: "peach", side: "left"})',
  'lBulb = Label(bulb, burnt ? "Burnt out" : $closed ? "Lit" : "Dark", {tone: "lemon", side: "right"})',
  'row = Stack([cells, out, why], "row")',
  'cells = Slider("cells", 1, 3, 1, $cells, "Batteries")',
  'out = Metric("Current (A)", amps)',
  'why = Button("Why?", @ToAssistant(burnt ? "burnt the bulb with 3 batteries and asks why" : "asks why the bulb is like that"))',
];

const MONTHLY = (rate) => `@Round(50 * 100000 * (${rate} / 1200) * @Pow(1 + ${rate} / 1200, $years * 12) / (@Pow(1 + ${rate} / 1200, $years * 12) - 1))`;
const LOAN = [
  'root = Stack([fig, rates, outs], "column")',
  "$rateA = 8.5",
  "$rateB = 9.5",
  "$years = 20",
  `emiA = ${MONTHLY("$rateA")}`,
  `emiB = ${MONTHLY("$rateB")}`,
  "interestA = @Round(emiA * $years * 12 / 100000 - 50)",
  "interestB = @Round(emiB * $years * 12 / 100000 - 50)",
  'fig = Figure("What a ₹50 lakh loan costs", [floor, baseA, coinsA, baseB, coinsB, lA, lB, lLoan])',
  'floor = Box([5, 0.1, 1.8], [0, -1.05, 0], "paint:#DAD6CE", {bevel: 0.04})',
  'baseA = Cyl(0.55, 1, [-1.1, -0.5, 0], "paint:#6B8FC7", {bevel: 0.03})',
  'baseB = Cyl(0.55, 1, [1.1, -0.5, 0], "paint:#6B8FC7", {bevel: 0.03})',
  'coinsA = Repeat(Cyl(0.55, 0.085, [0, 0, 0], "gold", {bevel: 0.02}), @Max([1, @Round(interestA / 5)]), {line: {step: [0, 0.1, 0]}}, [-1.1, 0.06, 0])',
  'coinsB = Repeat(Cyl(0.55, 0.085, [0, 0, 0], "gold", {bevel: 0.02}), @Max([1, @Round(interestB / 5)]), {line: {step: [0, 0.1, 0]}}, [1.1, 0.06, 0])',
  'lLoan = Label(baseA, "The loan", {tone: "sky", side: "left"})',
  'lA = Label(coinsA, "Interest ₹" + interestA + " lakh", {tone: "lemon", side: "left"})',
  'lB = Label(coinsB, "Interest ₹" + interestB + " lakh", {tone: "lemon", side: "right"})',
  'rates = Stack([a, b, y], "row")',
  'a = Slider("rateA", 6, 14, 0.25, $rateA, "Left (%)")',
  'b = Slider("rateB", 6, 14, 0.25, $rateB, "Right (%)")',
  'y = Slider("years", 5, 30, 1, $years, "Time (years)")',
  'outs = Stack([mA, mB, extra], "row")',
  'mA = Metric("Left, a month (₹)", emiA)',
  'mB = Metric("Right, a month (₹)", emiB)',
  'extra = Metric("Difference in all (lakh)", @Abs(interestB - interestA))',
];

const LAUNCH = [
  'root = Stack([fig, row], "column")',
  "$angle = 30",
  "$speed = 12",
  "range = @Round($speed * $speed * @Sin($angle * 2) / 9.81, 1)",
  "peak = $speed * $speed * @Sin($angle) * @Sin($angle) / 19.62",
  "hit = @Abs(range - 20) < 1",
  'fig = Figure("Hit the ring at 20 metres", [ground, barrel, path, ball, ring, lBall, lPeak])',
  'ground = Box([6.2, 0.1, 1.6], [0.2, -0.05, 0], "paint:#9CBF8B", {bevel: 0.03})',
  'barrel = Group([Cyl(0.16, 0.8, [0.3, 0, 0], "paint:#3E4757", {axis: "x"})], [-2.6, 0.18, 0], {rotate: [0, 0, $angle]})',
  `path = Tube([${[0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((k) => `[-2.6 + range * ${k / 5}, 0.12 + peak * ${(4 * k * (1 - k)) / 5}, 0]`).join(", ")}], 0.035, [0, 0, 0], "paint:#E8A33D")`,
  'ball = Sphere(0.15, [-2.6 + range / 5, 0.15, 0], hit ? "glow:#6FD38B" : "paint:#D65353")',
  'ring = Torus(0.34, 0.06, [1.4, 0.03, 0], hit ? "glow:#6FD38B" : "paint:#F5F2EA", {axis: "y"})',
  'lBall = Label(ball, hit ? "Hit!" : range + " m", {tone: "peach", side: "right"})',
  'lPeak = Label(path, @Round(peak, 1) + " m high", {tone: "sky", side: "above"})',
  'row = Stack([a, s, out], "row")',
  'a = Slider("angle", 10, 80, 1, $angle, "Angle (°)")',
  's = Slider("speed", 6, 18, 0.5, $speed, "Speed (m/s)")',
  'out = Metric("Lands at (m)", range)',
];

export const scenes = {
  noughts: {
    async play({ answer, tap, shot, wait, did, turnIs, part, page, assert }) {
      await answer(...NOUGHTS);
      await turnIs("Your turn");
      await shot("your turn");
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
    async play({ answer, tap, shot, wait, did, turnIs, assert }) {
      await answer("root = Stack([fig])", 'fig = Figure("Connect four", [board])', "board = Board({cols: 7, rows: 6, line: 4, drop: true})");
      await shot("empty");
      await tap(0.5, 0.35);
      await wait(250);
      await shot("falling");
      await wait(900);
      assert.deepEqual(await did(), ["played d6"]);
      await answer('play_1 = Move("d")');
      for (const [x, reply] of [[0.57, "c"], [0.64, "f"]]) {
        await tap(x, 0.4);
        await wait(900);
        await answer(`play_${reply} = Move("${reply}")`);
      }
      await turnIs("Your turn");
      await wait(600);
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
      assert.equal(await page.locator(".oui3-label:not([hidden])").count(), 4);
    },
  },
  "jet-engine": {
    async play({ answer, shot, wait, slide, said, page, text, assert }) {
      // The voice is still going: the slider has to work all the same.
      await answer({ speaking: true }, ...ENGINE);
      await wait(700);
      await shot("idling");
      for (const v of [40, 60, 80, 100]) await slide("throttle", v);
      await wait(1100);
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
      await answer(...HEART, 'lRight = Label(rightSide, "Right side", {side: "left", tone: "sky"})');
      const at = await part("valve");
      await page.mouse.move(400, 200);
      await tap(at.x, at.y);
      await wait(500);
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
