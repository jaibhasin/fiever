// words.ts: reads one simple call the AI wrote, such as `play1 = Move("b2", "user")`.
// Fits in: src/play/play.ts uses it for the lines that the renderer never sees (Board, Move, Find) and
// for the start value of a `$variable`. The renderer reads everything else with its own parser.
//
// It only knows values: text, numbers, true/false/null, lists, objects, and names of other parts. No
// sums, no functions. Anything else makes the whole line unreadable, and the caller then ignores it.

/** The name of another part, as in Label(valve, "Valve"). */
export interface Ref {
  ref: string;
}
export type Value = string | number | boolean | null | Ref | Value[] | { [key: string]: Value };

export interface Call {
  name: string;
  type: string;
  args: Value[];
}

export const isRef = (value: unknown): value is Ref =>
  typeof value === "object" && value !== null && !Array.isArray(value) && typeof (value as Ref).ref === "string";

const TOKEN = /\s*(?:("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(-?\d+(?:\.\d+)?)|([A-Za-z_]\w*)|([[\]{}(),:]))/y;

/** Cuts text into tokens. Undefined if it holds anything we don't know. */
function tokens(text: string): string[] | undefined {
  const found: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (!match) return text.slice(at).trim() === "" ? found : undefined;
    found.push(match[0].trim());
  }
  return found;
}

class Reader {
  private at = 0;
  private readonly list: string[];
  constructor(list: string[]) {
    this.list = list;
  }

  get done(): boolean {
    return this.at >= this.list.length;
  }

  /** Values up to `end`, with commas between them. */
  until(end: string): Value[] {
    const values: Value[] = [];
    while (this.list[this.at] !== end) {
      values.push(this.value());
      if (this.list[this.at] === ",") this.at++;
      else if (this.list[this.at] !== end) throw new Error("expected a comma");
    }
    this.at++;
    return values;
  }

  value(): Value {
    const token = this.list[this.at++];
    if (token === undefined) throw new Error("ended too early");
    if (token[0] === '"' || token[0] === "'") return token.slice(1, -1).replace(/\\(.)/g, (_, c: string) => (c === "n" ? "\n" : c));
    if (/^-?\d/.test(token)) return Number(token);
    if (token === "true" || token === "false") return token === "true";
    if (token === "null") return null;
    if (/^[A-Za-z_]/.test(token)) return { ref: token };
    if (token === "[") return this.until("]");
    if (token === "{") return this.object();
    throw new Error("unexpected sign");
  }

  private object(): Value {
    // No prototype, so a key such as "__proto__" is only ever a key.
    const out: { [key: string]: Value } = Object.create(null);
    while (this.list[this.at] !== "}") {
      const key = this.value();
      const name = isRef(key) ? key.ref : key;
      if (typeof name !== "string" || this.list[this.at++] !== ":") throw new Error("expected a key");
      out[name] = this.value();
      if (this.list[this.at] === ",") this.at++;
      else if (this.list[this.at] !== "}") throw new Error("expected a comma");
    }
    this.at++;
    return out;
  }
}

/** `name = Type(arguments)`, or undefined if it is anything else. */
export function readCall(code: string): Call | undefined {
  const match = /^\s*(\$?\w+)\s*=\s*([A-Z]\w*)\(([\s\S]*)\)\s*$/.exec(code);
  const list = match && tokens(`${match[3]})`);
  if (!list) return undefined;
  try {
    const reader = new Reader(list);
    const args = reader.until(")");
    return reader.done ? { name: match![1]!, type: match![2]!, args } : undefined;
  } catch {
    return undefined;
  }
}

/** The value of `$throttle = 0.3`. Undefined for a sum or anything else that has to be worked out. */
export function readState(code: string): { name: string; value: Value } | undefined {
  const match = /^\s*(\$[A-Za-z_]\w*)\s*=(?!=)\s*([\s\S]+)$/.exec(code);
  const list = match && tokens(match[2]!);
  if (!list) return undefined;
  try {
    const reader = new Reader(list);
    const value = reader.value();
    return reader.done && !holdsRef(value) ? { name: match![1]!, value } : undefined;
  } catch {
    return undefined;
  }
}

function holdsRef(value: Value): boolean {
  if (typeof value !== "object" || value === null) return false;
  return isRef(value) || Object.values(value).some((inner) => holdsRef(inner as Value));
}
