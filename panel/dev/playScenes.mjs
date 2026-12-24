// playScenes.mjs: the scenes dev/play.mjs plays, each as the AI could write it. They stand for the kinds of
// play in docs/playable-3d.md: a board game, another board, a quiz on parts, live controls, and asking.

const NOUGHTS = ["root = Stack([fig])", 'fig = Figure("Noughts and crosses", [board])', "board = Board({cols: 3, rows: 3, line: 3})"];

export const HEART = [
  "root = Stack([fig])",
  'fig = Figure("How the heart pumps", [rightRoom, leftRoom, aorta, lungArtery, vein, septum, lAorta, lVein])',
  'rightRoom = Sphere(0.85, [-0.5, -0.1, 0], "paint:#5B7FC4", {scale: [0.9, 1.15, 0.85]})',
  'leftRoom = Sphere(0.95, [0.45, -0.25, 0], "paint:#D65353", {scale: [0.9, 1.25, 0.9]})',
  'aorta = Tube([[0.25, 0.7, 0], [0.3, 1.5, 0], [0.85, 1.75, -0.1], [1.25, 1.2, -0.2]], 0.2, [0, 0, 0], "paint:#E0605A")',
  'lungArtery = Tube([[-0.35, 0.7, 0.15], [-0.25, 1.35, 0.2], [-0.95, 1.6, 0.1]], 0.18, [0, 0, 0], "paint:#6D93DA")',
  'vein = Cyl(0.17, 1.5, [-1.05, 0.75, -0.1], "paint:#46639E")',
  'septum = Torus(0.32, 0.07, [0.3, 0.72, 0], "paint:#F0C9A0")',
];

const ENGINE = [
  "root = Stack([fig, dial])",
  "$throttle = 0.2",
  'fig = Figure("Jet engine", [shell, fan, core, burner, turbine, air, jet, lFan, lSpeed])',
  'shell = Lathe([[1.15, -2], [1.25, -1], [1.05, 1], [0.7, 2]], [0, 0, 0], "paint:#C9D2DC", {axis: "z", thick: 0.05, arc: 215, arcStart: 160})',
  'fan = Group([Repeat(Box([0.12, 1.02, 0.05], [0, 0.55, 0], "paint:#4F7CC0", {rotate: [0, 30, 0]}), 14, {ring: {radius: 0, axis: "z"}}), Sphere(0.22, [0, 0, -0.1], "steel")], [0, 0, -1.65], {spin: 1 + $throttle * 16, spinAxis: "z"})',
  'core = Cyl(0.16, 3.2, [0, 0, 0.1], "steel", {axis: "z"})',
  'burner = Torus(0.5, 0.16, [0, 0, 0.5], $throttle > 0.7 ? "glow:#FF7A2F" : $throttle > 0.05 ? "paint:#E08A3C" : "paint:#7A7470", {axis: "z"})',
  'turbine = Group([Repeat(Box([0.1, 0.5, 0.05], [0, 0.35, 0], "paint:#D9A441", {rotate: [0, -25, 0]}), 12, {ring: {radius: 0, axis: "z"}})], [0, 0, 1.15], {spin: 1 + $throttle * 16, spinAxis: "z"})',
  'air = Flow([[0.75, 0, -3], [0.75, 0, -0.5], [0.4, 0, 1.4]], "#7FB7E6", {speed: 0.4 + $throttle * 3})',
  'jet = Cyl(0.5, 0.2 + $throttle * 2.6, [0, 0, 2.05 + $throttle * 1.3], "glow:#FF9A4D", {axis: "z", rTop: 0.12, opacity: 0.25 + $throttle * 0.5})',
  'lFan = Label(fan, "Fan", {tone: "sky", side: "left"})',
  'lSpeed = Label(jet, $throttle > 0.7 ? "Full thrust" : $throttle > 0.05 ? "Idling" : "Engine off", {tone: "peach", side: "right"})',
  'dial = Slider("throttle", 0, 1, 0.05, $throttle, "Throttle")',
];

const CIRCUIT = [
  "root = Stack([fig, row])",
  "$closed = false",
  "$cells = 1",
  'fig = Figure("A simple circuit", [battery, tip, wireA, wireB, wireC, post1, post2, lever, bulb, socket, current, lSwitch, lBulb])',
  'battery = Cyl(0.32, 1.1 * $cells, [-1.6, -0.6, 0], "paint:#3A4A5E", {axis: "x"})',
  'tip = Cyl(0.12, 0.12, [-1 + ($cells - 1) * 0.55, -0.6, 0], "gold", {axis: "x"})',
  'wireA = Tube([[-0.9, -0.6, 0], [0.3, -0.6, 0], [1.7, -0.6, 0], [1.7, 0.3, 0]], 0.05, [0, 0, 0], "copper")',
  'wireB = Tube([[-2.3, -0.6, 0], [-2.7, -0.6, 0], [-2.7, 0.8, 0], [-1.3, 0.8, 0]], 0.05, [0, 0, 0], "copper")',
  'wireC = Tube([[-0.2, 0.8, 0], [0.9, 0.8, 0], [1.45, 0.45, 0]], 0.05, [0, 0, 0], "copper")',
  'post1 = Sphere(0.13, [-1.3, 0.8, 0], "gold")',
  'post2 = Sphere(0.13, [-0.2, 0.8, 0], "gold")',
  'lever = Group([Box([1.15, 0.12, 0.2], [0.55, 0, 0], "paint:#E8553D", {bevel: 0.04}), Sphere(0.15, [1.15, 0.1, 0], "paint:#2B2F36")], [-1.3, 0.85, 0], {rotate: [0, 0, $closed ? 0 : 38]}, Action([@Set($closed, !$closed)]))',
  'bulb = Sphere(0.45, [1.7, 0.95, 0], $closed ? ($cells > 1 ? "glow:#FFE9A8" : "glow:#FFC64D") : "paint:#D9DDE2")',
  'socket = Cyl(0.24, 0.4, [1.7, 0.42, 0], "steel")',
  'current = Flow([[-0.9, -0.6, 0], [1.7, -0.6, 0], [1.7, 0.4, 0]], "#FFC64D", {speed: $closed ? $cells : 0, count: $closed ? 16 : 0})',
  'lSwitch = Label(lever, $closed ? "Closed" : "Open", {tone: "peach", side: "left"})',
  'lBulb = Label(bulb, $closed ? "Lit" : "Dark", {tone: "lemon", side: "right"})',
  "row = Stack([cells, ask], \"row\")",
  'cells = Slider("cells", 1, 2, 1, $cells, "Batteries")',
  'ask = Button("Why does it light up?", @ToAssistant("asked why the bulb lights up"))',
];

export const scenes = {
  noughts: {
    async play({ answer, tap, shot, wait, did, said, status, page, assert }) {
      await answer(...NOUGHTS);
      await shot("your turn");
      assert.equal(await status(), "Your turn");
      await tap(0.5, 0.5);
      await wait(120);
      await shot("tapped");
      await wait(900);
      await shot("fiever thinks");
      assert.deepEqual(await did(), ["played b2"]);
      assert.equal(await status(), "Fiever's turn");
      await answer('play_1 = Move("a1")');
      await shot("fiever played");
      assert.equal(await status(), "Your turn");
      // The rest by the hidden buttons, as VoiceOver would press them.
      const square = (id) => page.locator(".fv-squares button", { hasText: `Square ${id}` }).evaluate((b) => b.click());
      await square("C1");
      await wait(300);
      await answer('play_2 = Move("b1")');
      await square("A3");
      await wait(1600);
      await shot("you win");
      assert.equal(await status(), "You win");
      assert.equal((await did()).at(-1), "played a3, and won the game");
      await page.locator(".fv-turn-again").click();
      await wait(900);
      assert.equal(await status(), "Your turn");
      await tap(0.5, 0.5);
      await page.evaluate(() => window.fiever.settled()); // the AI could not be reached
      await wait(1600);
      assert.equal(await status(), "Your turn");
      assert.match((await said()).at(-1).note, /Last move: you/);
      await shot("played without the AI");
    },
  },
  "connect-four": {
    dark: true,
    async play({ answer, tap, shot, wait, did, status, assert }) {
      await answer("root = Stack([fig])", 'fig = Figure("Connect four", [board])', "board = Board({cols: 7, rows: 6, line: 4, drop: true})");
      await shot("empty");
      await tap(0.5, 0.35);
      await wait(200);
      await shot("falling");
      await wait(900);
      assert.deepEqual(await did(), ["played d6"]);
      await answer('play_1 = Move("d")');
      for (const [x, reply] of [[0.57, "c"], [0.64, "f"]]) {
        await tap(x, 0.4);
        await answer(`play_${reply} = Move("${reply}")`);
      }
      await shot("later");
      assert.equal(await status(), "Your turn");
    },
  },
  "find-the-part": {
    async play({ answer, tap, shot, wait, did, status, page, assert }) {
      await answer(...HEART, 'play_1 = Find(aorta, "Tap where the blood leaves for the body")');
      await shot("question");
      const part = async (id) => page.evaluate((name) => window.__pointOf(name), id);
      assert.equal(await status(), "Tap where the blood leaves for the body");
      const wrong = await part("lungArtery");
      await tap(wrong.x, wrong.y);
      await wait(180);
      await shot("wrong");
      await wait(900);
      assert.match((await did())[0], /lung artery, which is not it/);
      await page.evaluate(() => window.fiever.settled());
      const right = await part("aorta");
      await tap(right.x, right.y);
      await wait(250);
      await shot("right");
      assert.match((await did())[1], /aorta, which is right/);
      await wait(900);
      await answer('lAorta = Label(aorta, "Aorta", {side: "right", tone: "peach"})', 'play_2 = Find(vein, "And where does tired blood come back in?")');
      await shot("next question");
    },
  },
  "jet-throttle": {
    async play({ answer, shot, wait, said, page, assert }) {
      await answer(...ENGINE);
      await wait(600);
      await shot("idling");
      const slide = (value) => page.locator(".oui3-slider").evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }, String(value));
      for (const v of [0.4, 0.6, 0.8, 1]) { await slide(v); await wait(120); }
      await wait(900);
      await shot("full thrust");
      assert.match((await said()).at(-1).note, /\$throttle = 1/);
      assert.equal((await said()).filter((s) => s.did).length, 0); // sliding costs nothing
      await answer("$throttle = 0");
      await shot("fiever turned it off");
      assert.equal(await page.locator(".oui3-slider").inputValue(), "0");
    },
  },
  circuit: {
    dark: true,
    async play({ answer, tap, shot, wait, said, did, page, assert }) {
      await answer(...CIRCUIT);
      await shot("open");
      const lever = await page.evaluate(() => window.__pointOf("lever"));
      await tap(lever.x, lever.y);
      await wait(700);
      await shot("closed");
      assert.match((await said()).at(-1).note, /\$closed = true/);
      await page.getByRole("button", { name: "Why does it light up?" }).click();
      await wait(300);
      assert.deepEqual(await did(), ["asked why the bulb lights up"]);
    },
  },
  "ask-about": {
    async play({ answer, tap, shot, wait, did, page, assert }) {
      await answer(...HEART, 'lAorta = Label(aorta, "Aorta", {side: "right", tone: "peach"})', 'lVein = Label(vein, "Main vein", {side: "left", tone: "sky"})');
      await shot("before");
      const at = await page.evaluate(() => window.__pointOf("vein"));
      await tap(at.x, at.y);
      await wait(400);
      await shot("tapped");
      assert.deepEqual(await did(), []);
      assert.equal(await page.locator(".fv-ask").textContent(), "Ask about the main vein");
      await page.locator(".fv-ask").click();
      assert.deepEqual(await did(), ["tapped the main vein and wants to know about it"]);
      // Turning the model is not a tap.
      const box = await page.locator(".oui3-figure-viewport").boundingBox();
      await page.mouse.move(box.x + 380, box.y + 260);
      await page.mouse.down();
      await page.mouse.move(box.x + 300, box.y + 250, { steps: 6 });
      await page.mouse.up();
      await wait(300);
      assert.equal(await page.locator(".fv-ask").count(), 0);
      await shot("turned");
    },
  },
};
