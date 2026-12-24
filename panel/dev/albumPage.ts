// albumPage.ts: one scene of dev/album.mjs in the real page. scene.html#heart draws the scene "heart".
//   ?far     also moves every slider to its far end, for a second picture
//   ?check   also tries every slider and part, and writes what is wrong into <script id="seen">
// Development only.
import { pointOf } from "./play.ts";
import { readQuestions } from "../src/play/quiz.ts";
import { readCall } from "../src/play/words.ts";

interface Scene {
  name: string;
  kind: "game" | "quiz" | "values";
  codes: string[];
}
const page = window as unknown as { SCENES: Scene[]; WRONG: string[]; TAPPED: () => void };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const all = <E extends HTMLElement>(selector: string) => [...document.querySelectorAll<E>(selector)];

const scene = page.SCENES.find(({ name }) => name === decodeURIComponent(location.hash.slice(1)));
if (scene) void show(scene);

async function show({ kind, codes }: Scene): Promise<void> {
  // There is no AI here. After a moment the page hears that nothing came, and makes Fiever's move itself.
  const fiever = window.fiever!;
  page.TAPPED = () => void setTimeout(() => fiever.settled(), 500);
  fiever.start();
  for (const code of codes) fiever.draw(0, code);
  fiever.lineStarted(0, 0.1);
  fiever.finish();
  fiever.settled();
  if (location.search === "?far") {
    await wait(1500);
    for (const slider of sliders()) move(slider, slider.max);
  }
  if (location.search === "?check") {
    await wait(2500);
    const wrong = [...page.WRONG];
    if (all("canvas").length === 0) wrong.push("nothing was drawn");
    if (kind === "quiz") wrong.push(...hiddenParts(codes));
    if (kind === "values") wrong.push(...(await trySliders()));
    if (kind === "values" && sliders().length === 0 && !codes.some((code) => code.includes("@Set("))) wrong.push("there is nothing to change");
    const report = document.createElement("script");
    report.id = "seen";
    report.type = "application/json";
    report.textContent = JSON.stringify([...new Set(wrong)]);
    document.body.append(report);
  }
}

const sliders = () => all<HTMLInputElement>(".oui3-slider");

function move(slider: HTMLInputElement, to: string): void {
  slider.value = to;
  slider.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Parts the quiz asks for that no tap can reach. */
function hiddenParts(codes: string[]): string[] {
  const quiz = codes.map(readCall).find((call) => call?.type === "Quiz");
  return readQuestions(quiz?.args[0]).flatMap(({ part, name }) => (pointOf(part) ? [] : [`${name} is hidden, so it can't be tapped`]));
}

/** Moves each slider to both ends and back. The numbers have to stay numbers: a Metric shows a dash without one. */
async function trySliders(): Promise<string[]> {
  const wrong: string[] = [];
  const words = () => all(".oui3-label-tag, .oui3-metric-value").map((el) => el.textContent ?? "");
  for (const slider of sliders()) {
    const start = slider.value;
    for (const end of [slider.min, slider.max]) {
      move(slider, end);
      await wait(400);
      const broken = words().find((text) => /NaN|Infinity|undefined|null|^\u2014$/.test(text));
      if (broken !== undefined) wrong.push(`${slider.name} at ${end} shows "${broken}"`);
    }
    move(slider, start);
    await wait(200);
  }
  return wrong;
}
