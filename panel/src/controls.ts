// controls.ts: makes the renderer's sliders, numbers and buttons fit a widget. Fits in: library.ts wraps the
// renderer's own components with this, once. We never edit vendor/.
//
//   - A unit written in a label, "Speed (rpm)", moves to the number: "2,400 rpm".
//   - A button without an action does nothing. In a chat it would send its label to the AI, which in a
//     widget is never meant: `$left > 0 ? @Set(...) : null` is how the AI writes "not now".

import type { Library } from "../vendor/threejs-lang.mjs";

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

interface Control {
  update(inst: Record<string, HTMLElement>, props: Record<string, unknown>, ...rest: unknown[]): void;
}

export function fitControls(library: Library): void {
  const { components } = library as unknown as { components: Record<string, { component: Control }> };
  for (const [name, label, value] of [["Slider", "caption", "readout"], ["Metric", "label", "value"]] as const) {
    const { component } = components[name]!;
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

  const { component: button } = components.Button!;
  const update = button.update.bind(button);
  button.update = (inst, props, ...rest) => update(inst, props.action == null ? { ...props, action: { steps: [] } } : props, ...rest);
}
