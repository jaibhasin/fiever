/**
 * The list of models the user can pick in Settings, and the factory that builds one.
 *
 * Where it fits: the turn runner calls createModel(id, keys) and gets back a ChatModel. It never
 * needs to know whether GPT or Claude is behind it; this file is the only place that decides.
 */
import { createAnthropicModel } from "./anthropic.ts";
import { createOpenAIModel } from "./openai.ts";
import type { ChatModel } from "./types.ts";

export interface ModelInfo {
  id: string;
  label: string;
  vendor: "openai" | "anthropic";
  /** Runs in OpenAI's fast mode when the user is waiting for the answer. It costs twice as much. */
  fast?: boolean;
}

export const MODELS: readonly ModelInfo[] = [
  { id: "gpt-6-luna", label: "GPT-6 Luna", vendor: "openai", fast: true },
  { id: "gpt-6.2-sol", label: "GPT-6.2 Sol", vendor: "openai", fast: true },
  { id: "gpt-6.3-astra", label: "GPT-6.3 Astra", vendor: "openai" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", vendor: "anthropic" },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", vendor: "anthropic" },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2", vendor: "anthropic" },
];

export const DEFAULT_MODEL = "gpt-6-luna";

/** The cheap, fast model for the work the user doesn't wait on: the learning pass and the research and
 * tidying robots. */
export const CHEAP_MODEL = "gpt-6-luna";

export interface ModelKeys {
  openai?: string | undefined;
  anthropic?: string | undefined;
}

export interface ModelOptions {
  /** The user is waiting: use fast mode if the model has it. Background work leaves this out to save money. */
  waiting?: boolean;
  /** Lets a test replace the network with a fake. */
  fetch?: typeof fetch;
}

/**
 * Build the model for `id`. An unknown id quietly becomes the default model.
 * A missing key does not throw here; the error appears when the model is used.
 */
export function createModel(id: string, keys: ModelKeys, options: ModelOptions = {}): ChatModel {
  const info = MODELS.find((m) => m.id === id) ?? MODELS.find((m) => m.id === DEFAULT_MODEL)!;
  return info.vendor === "openai"
    ? createOpenAIModel(info.id, keys.openai, { fetch: options.fetch, fast: options.waiting && info.fast })
    : createAnthropicModel(info.id, keys.anthropic, options);
}
