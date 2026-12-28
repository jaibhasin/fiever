/** Reads the answers in dev/widgets, which stand in for the AI's (see the README there). */
import { readdirSync, readFileSync } from "node:fs";
import { type Code, tidy } from "../src/widgets/program.ts";

const folder = new URL("./widgets/", import.meta.url);

export const standInNames = readdirSync(folder).filter((file) => file.endsWith(".txt")).map((file) => file.slice(0, -4));

export async function standIn(name: string): Promise<{ name: string; code: Code }> {
  const [, title, text] = /```widget ([^\n]*)\n([\s\S]*?)```/.exec(readFileSync(new URL(`${name}.txt`, folder), "utf8"))!;
  return { name: title!, code: await tidy(text!) };
}
