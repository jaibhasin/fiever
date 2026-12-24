/**
 * The renderer's list of shapes and cards, made shorter for the AI without losing anything.
 *
 * Where it fits: scripts/update-renderer.sh writes language.txt from the renderer itself, so that file
 * is never edited by hand. It was a third of the whole prompt, mostly because every shape repeats the
 * same dozen options. Here those are said once, under a name, and each shape then uses the name.
 */
import { readFileSync } from "node:fs";

/** Every shape takes these. The text must be exactly as in language.txt, or nothing is replaced. */
const PART_OPTIONS =
  'rotate?: Vec3, scale?: number | Vec3, bevel?: number, mirror?: "x" | "y" | "z" | "x" | "y" | "z"[], cut?: "x" | "-x" | "y" | "-y" | "z" | "-z", cutAt?: number, name?: string, hidden?: boolean, opacity?: number, pulse?: boolean, outline?: boolean';
const SOLID = "Box | Cyl | Sphere | Torus | Plane | Tube | Lathe | Extrude | Gear | Helix";

const NAMES = `### Short names used below
PartOptions = {${PART_OPTIONS}}. A shape written with PartOptions & {...} takes both sets, in one plain object.
Solid = ${SOLID}.`;

/** The list with the repeated parts named once. */
export function compact(list: string): string {
  const short = list
    // Most answers have nothing to tap. When one should, drawing/play.ts tells the AI how.
    .replaceAll(", onClick?: ActionExpression", "")
    .replaceAll(`{${PART_OPTIONS}}`, "PartOptions")
    .replaceAll(`{${PART_OPTIONS}, `, "PartOptions & {")
    // Lathe names its own options first.
    .replaceAll(new RegExp(`\\{([^{}]*), ${escape(PART_OPTIONS)}\\}`, "g"), "PartOptions & {$1}")
    .replaceAll(SOLID, "Solid");
  return short.replace("### 3D figure", `${NAMES}\n\n### 3D figure`);
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What goes into the prompt. Read once, when the helper starts. */
export const DRAWING_LANGUAGE = compact(readFileSync(new URL("./language.txt", import.meta.url), "utf8").trim());
