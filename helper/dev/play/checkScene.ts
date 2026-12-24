/**
 * Reads a drawing that the AI wrote and says what would make it a poor thing to play with: a slider that
 * changes only one thing, a quiz about a part that isn't there, a number without a unit.
 *
 * Where it fits: ../try-play.ts runs it on every answer of a real model. Whether the lines can be drawn, and
 * whether a finger can reach every part, is for a browser to say (panel/dev/album.mjs).
 */
import { labelsIn, nameOf, reachable } from "../../../panel/src/play/program.ts";
import { readQuestions } from "../../../panel/src/play/quiz.ts";
import { readCall, readState } from "../../../panel/src/play/words.ts";

/** What the user asked for: a game, a quiz, or something with values to change. */
export type Kind = "game" | "quiz" | "values";

/** Words that stand in a line without being the name of another line. */
const KNOWN = new Set(["true", "false", "null"]);
const MOST_WORDS = 45;

/** The names a line uses, leaving out texts, option names, calls and its own name. */
export function namesIn(code: string): string[] {
  const value = code.slice(code.indexOf("=") + 1).replace(/"(?:[^"\\]|\\.)*"/g, '""');
  const names = [...value.matchAll(/([{,]\s*)?(@?\$?\b[A-Za-z_]\w*)(\s*[(:])?/g)].flatMap(([, before, name = "", after = ""]) => {
    const isCall = after.endsWith("(") || name.startsWith("@");
    const isOption = after.endsWith(":") && before !== undefined;
    return isCall || isOption || KNOWN.has(name) ? [] : [name];
  });
  return [...new Set(names)];
}

/** Every line that changes when `name` changes, also through a sum or a Group in between. */
function changedBy(name: string, uses: Map<string, string[]>): Set<string> {
  const found = new Set<string>();
  const look = (from: string) => {
    for (const [line, names] of uses) {
      if (found.has(line) || !names.includes(from)) continue;
      found.add(line);
      look(line);
    }
  };
  look(name);
  return found;
}

export function checkScene(codes: string[], kind: Kind, said = ""): string[] {
  const lines = new Map<string, string>();
  for (const code of codes) lines.set(nameOf(code) ?? code, code);
  if (!lines.has("root")) return ["there is no root, so nothing shows"];
  const shown = reachable([...lines.values()]);
  const uses = new Map([...lines].map(([name, code]) => [name, namesIn(code)]));
  const problems: string[] = [];

  for (const [name, names] of uses) {
    for (const missing of names) if (!lines.has(missing)) problems.push(`${name} uses ${missing}, which isn't there`);
  }
  for (const [name, code] of lines) {
    const happensOnce = /=\s*(?:Quiz|Move)\(/.test(code);
    if (!shown.has(name) && !name.startsWith("$") && !happensOnce) problems.push(`${name} is written but never shown`);
  }
  const words = said.split(/\s+/).filter(Boolean).length;
  if (words > MOST_WORDS) problems.push(`Fiever speaks ${words} words before the user can play`);

  if (kind === "game" && !codes.some((code) => /=\s*Board\(/.test(code))) problems.push("there is no Board to play on");
  if (kind === "quiz") problems.push(...checkQuiz(codes, shown));
  if (kind === "values") problems.push(...checkValues(lines, uses, shown));
  return problems;
}

function checkQuiz(codes: string[], shown: Set<string>): string[] {
  const quiz = codes.findLast((code) => /=\s*Quiz\(/.test(code));
  const questions = quiz ? readQuestions(readCall(quiz)?.args[0]) : [];
  if (questions.length === 0) return ["there is no Quiz with questions"];
  const problems: string[] = [];
  if (questions.length < 4) problems.push(`the quiz has only ${questions.length} questions`);
  const labelled = new Set(labelsIn(codes).map(({ part }) => part));
  for (const { part, name, ask, fact } of questions) {
    if (!shown.has(part)) problems.push(`the quiz asks for ${part}, which isn't in the drawing`);
    if (labelled.has(part)) problems.push(`a label already gives away ${name}`);
    if (ask.toLowerCase().includes(name.toLowerCase())) problems.push(`the question about ${name} has the answer in it`);
    if (!fact) problems.push(`there is nothing to learn after finding ${name}`);
  }
  return problems;
}

function checkValues(lines: Map<string, string>, uses: Map<string, string[]>, shown: Set<string>): string[] {
  const values = [...lines.keys()].filter((name) => name.startsWith("$"));
  if (values.length === 0) return ["there is no value to change"];
  const problems: string[] = [];
  const sliders = [...shown].flatMap((name) => {
    // readCall knows no values, and where the slider starts is read from the value's own line.
    const call = readCall((lines.get(name) ?? "").replace(/,\s*\$\w+/g, ", null"));
    return call?.type === "Slider" ? [{ name, args: call.args }] : [];
  });
  if (sliders.length > 3) problems.push(`${sliders.length} sliders are too many to follow`);

  const all = [...lines.values()].join("\n");
  for (const value of values) {
    const slider = sliders.find(({ args }) => `$${args[0]}` === value);
    if (!slider && !all.includes(`@Set(${value},`)) problems.push(`nothing changes ${value}`);
    // A Stack or the Figure changes with everything in it, so those say nothing.
    const seen = [...changedBy(value, uses)].filter(
      (name) => shown.has(name) && /=\s*[A-Z]\w*\(/.test(lines.get(name)!) && !/=\s*(?:Stack|Card|Figure|Button|Slider)\(/.test(lines.get(name)!),
    );
    if (seen.length < 2) problems.push(`${value} changes ${seen[0] ? `only ${seen[0]}` : "nothing that shows"}`);
  }
  for (const { name, args } of sliders) {
    const [value, low, high, step, , label] = args;
    if (!lines.has(`$${value}`)) problems.push(`${name} moves $${value}, which isn't there`);
    if (typeof low !== "number" || typeof high !== "number" || typeof step !== "number") {
      problems.push(`${name} needs numbers for its lowest, highest and step`);
      continue;
    }
    const stops = Math.round((high - low) / step);
    if (!(stops >= 2 && stops <= 1000)) problems.push(`${name} has ${stops} steps`);
    const start = readState(lines.get(`$${value}`) ?? "")?.value;
    if (typeof start === "number" && (start < low || start > high)) problems.push(`${name} starts at ${start}, outside ${low} to ${high}`);
    // Two or three batteries need no unit. A long scale does.
    if (stops > 12 && !/\([^()]+\)\s*$/.test(String(label ?? ""))) problems.push(`${name} has no unit`);
  }
  return problems;
}
