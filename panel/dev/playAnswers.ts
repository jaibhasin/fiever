// playAnswers.ts: drawings to play with, line by line, each as the AI could write it after reading PLAY_GUIDE
// (helper/src/drawing/play.ts). dev/play.mjs plays them, and helper/dev/try-play.ts --dry answers with them.

export const NOUGHTS = ["root = Stack([fig])", 'fig = Figure("Noughts and crosses", [board])', "board = Board({cols: 3, rows: 3, line: 3})"];

export const CONNECT = ["root = Stack([fig])", 'fig = Figure("Connect four", [board])', "board = Board({cols: 7, rows: 6, line: 4, drop: true})"];

export const HEART = [
  "root = Stack([fig])",
  'fig = Figure("The heart", [rightSide, leftSide, aorta, lungArtery, vein, valve])',
  'rightSide = Sphere(0.85, [-0.5, -0.1, 0], "paint:#5B7FC4", {scale: [0.9, 1.15, 0.85]})',
  'leftSide = Sphere(0.95, [0.45, -0.25, 0], "paint:#D65353", {scale: [0.9, 1.25, 0.9]})',
  'aorta = Tube([[0.25, 0.7, 0], [0.3, 1.5, 0], [0.85, 1.75, -0.1], [1.25, 1.2, -0.2]], 0.2, [0, 0, 0], "paint:#E88A4A")',
  'lungArtery = Tube([[-0.35, 0.7, 0.15], [-0.25, 1.35, 0.2], [-0.95, 1.6, 0.1]], 0.18, [0, 0, 0], "paint:#6D93DA")',
  'vein = Cyl(0.17, 1.5, [-1.05, 0.75, -0.1], "paint:#46639E")',
  'valve = Torus(0.3, 0.1, [0.2, 0.62, 0.35], "paint:#F0C9A0")',
];
export const HEART_QUIZ =
  'quiz = Quiz([[aorta, "Aorta", "Where does blood leave for the whole body?", "It is as wide as a garden hose."], ' +
  '[lungArtery, "Lung artery", "Which one takes blood to the lungs?", "It is the only artery with tired blood."], ' +
  '[leftSide, "Left side", "Which side has to pump the hardest?", "Its wall is about three times as thick."], ' +
  '[vein, "Main vein", "Where does tired blood come back?", "It is the widest vein you have."]])';

export const ENGINE = [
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
  'air = Flow([[-2.7, 0.75, 0.3], [-1.5, 0.75, 0.3], [0.3, 0.6, 0.3], [2, 0.3, 0.3]], "#3F8FD8", {speed: 0.3 + $throttle * 0.03, count: 14, size: 0.13})',
  'lFan = Label(fan, "Fan " + rpm + " rpm", {tone: "sky", side: "above"})',
  'lBurner = Label(burner, $throttle > 0 ? "Fuel burns" : "No fuel", {tone: "peach", side: "above"})',
  'lJet = Label(jet, "Pushes " + thrust + " kN", {tone: "lemon", side: "above"})',
  'row = Stack([dial, out], "row")',
  'dial = Slider("throttle", 0, 100, 5, $throttle, "Throttle (%)")',
  'out = Metric("Thrust (kN)", thrust)',
];

export const CIRCUIT = [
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
  'current = Flow([[-1.7, -0.6, 0.12], [1.7, -0.6, 0.12], [1.7, 0.4, 0.12]], "#FFC64D", {speed: amps * 6, count: 12, size: amps > 0 ? 0.16 : 0.001})',
  'lSwitch = Label(lever, $closed ? "Closed" : "Tap to close", {tone: "peach", side: "left"})',
  'lBulb = Label(bulb, burnt ? "Burnt out" : $closed ? "Lit" : "Dark", {tone: "lemon", side: "right"})',
  'row = Stack([cells, out, why], "row")',
  'cells = Slider("cells", 1, 3, 1, $cells, "Batteries")',
  'out = Metric("Current (A)", amps)',
  'why = Button("Why?", @ToAssistant(burnt ? "burnt the bulb with 3 batteries and asks why" : "asks why the bulb is like that"))',
];

const MONTHLY = (rate: string): string => `@Round(50 * 100000 * (${rate} / 1200) * @Pow(1 + ${rate} / 1200, $years * 12) / (@Pow(1 + ${rate} / 1200, $years * 12) - 1))`;
export const LOAN = [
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

export const LAUNCH = [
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
