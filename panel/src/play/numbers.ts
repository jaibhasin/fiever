// numbers.ts: what makes "what if?" drawings worth trusting: units on every number, and the few sums that a
// curve, a swing or a loan needs. Fits in: library.ts adds the sums to the drawing language and wraps the
// renderer's Slider and Metric, whose own numbers are bare ("0.35").

import { z } from "zod/v4";
import type { LanguageFunction, Library } from "../../vendor/threejs-lang.mjs";

const number = z.number();
const sum = (name: string, description: string, params: z.ZodObject, fn: (args: never) => number): LanguageFunction => ({ name, description, params, returns: number, fn });
const RADIANS = Math.PI / 180;

/** Written with an @, as in @Pow(1.08, 10). Angles are in degrees, as everywhere in a drawing. */
export const functions: LanguageFunction[] = [
  sum("Pow", "base to the power of exponent", z.object({ base: number, exponent: number }), ({ base, exponent }: { base: number; exponent: number }) => base ** exponent),
  sum("Sqrt", "Square root", z.object({ number }), ({ number: n }: { number: number }) => Math.sqrt(Math.max(0, n))),
  sum("Sin", "Sine of an angle in degrees", z.object({ degrees: number }), ({ degrees }: { degrees: number }) => Math.sin(degrees * RADIANS)),
  sum("Cos", "Cosine of an angle in degrees", z.object({ degrees: number }), ({ degrees }: { degrees: number }) => Math.cos(degrees * RADIANS)),
];

/** "Speed (rpm)" is a label and its unit. */
const UNIT = /^(.*\S)\s*\(([^()]{1,12})\)$/;
/** Signs that stand in front of a number. */
const BEFORE = /^[₹$€£¥]$/;

/** 2400 with "rpm" is "2,400 rpm", and 540 with "₹" is "₹540". */
export function withUnit(value: number, unit: string): string {
  const digits = Math.abs(value) >= 100 ? 0 : 2;
  const words = value.toLocaleString("en-US", { maximumFractionDigits: digits });
  if (BEFORE.test(unit)) return value < 0 ? `-${unit}${words.slice(1)}` : `${unit}${words}`;
  return /^[%°]/.test(unit) ? words + unit : `${words} ${unit}`;
}

interface Field {
  update(inst: Record<string, HTMLElement>, props: Record<string, unknown>, ...rest: unknown[]): void;
  hasUnits?: boolean;
}

/** Move the unit from a label to its number, on every slider and number under a drawing. */
export function showUnits(library: Library): void {
  const { components } = library as unknown as { components: Record<string, { component: Field }> };
  for (const [name, label, value] of [["Slider", "caption", "readout"], ["Metric", "label", "value"]] as const) {
    const component = components[name]?.component;
    if (!component || component.hasUnits) continue;
    component.hasUnits = true;
    const update = component.update.bind(component);
    component.update = (inst, props, ...rest) => {
      update(inst, props, ...rest);
      const [, words, unit] = UNIT.exec(String(props.label ?? "")) ?? [];
      const shown = name === "Slider" ? Number((inst.input as HTMLInputElement).value) : props.value;
      if (words === undefined || unit === undefined || typeof shown !== "number" || !Number.isFinite(shown)) return;
      inst[label]!.textContent = words;
      inst[value]!.textContent = withUnit(shown, unit);
      if (name === "Slider") inst.input!.setAttribute("aria-valuetext", withUnit(shown, unit));
    };
  }
}
