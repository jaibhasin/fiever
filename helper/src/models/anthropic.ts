/**
 * Claude models through Anthropic's streaming Messages API.
 *
 * Where it fits: catalog.ts builds this for the three claude-* models. It speaks the shared
 * ChatModel shape and turns every failure into a ServiceError("Anthropic", ...).
 */
import Anthropic from "@anthropic-ai/sdk";
import { ServiceError, problemForStatus } from "../errors.ts";
import type { ChatMessage, ChatModel, Tool, ToolCalls } from "./types.ts";

function toServiceError(error: unknown): ServiceError {
  if (error instanceof ServiceError) return error;
  const status = (error as { status?: unknown } | null)?.status;
  // No HTTP status means the request never got an answer (offline, DNS, timeout).
  return new ServiceError("Anthropic", typeof status === "number" ? problemForStatus(status) : "unavailable");
}

/**
 * Our message in Claude's format. With images, the text becomes a list of blocks, read in order.
 * A "tools" message becomes two: Claude's own earlier reply (unchanged, so its thinking blocks
 * come along) and one user message holding every tool_result at once.
 * An "opened" message becomes a system message in the middle, which adds tools from that point on:
 * https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages
 */
function toAnthropic(message: ChatMessage): Anthropic.Beta.BetaMessageParam[] {
  if (message.role === "tools") {
    return [
      { role: "assistant", content: message.asked.replay as Anthropic.Beta.BetaContentBlockParam[] },
      {
        role: "user",
        content: message.results.map(({ id, text }) => ({
          type: "tool_result" as const,
          tool_use_id: id,
          content: text,
        })),
      },
    ];
  }
  if (message.role === "opened") {
    return [
      {
        role: "system",
        content: message.tools.map((tool) => ({
          type: "tool_addition" as const,
          tool: { type: "tool_definition" as const, definition: toClaudeTool(tool) },
        })),
      },
    ];
  }
  const { role, content, images } = message;
  if (role === "assistant" || !images?.length) return [{ role, content }];
  return [
    {
      role,
      content: [
        ...images.flatMap(({ jpeg, caption }) => [
          { type: "text" as const, text: caption },
          {
            type: "image" as const,
            source: { type: "base64" as const, media_type: "image/jpeg" as const, data: jpeg },
          },
        ]),
        { type: "text", text: content },
      ],
    },
  ];
}

/** A tool in Claude's format. */
function toClaudeTool({ name, description, parameters }: Tool): Anthropic.Beta.BetaTool {
  return { name, description, input_schema: parameters as Anthropic.Beta.BetaTool.InputSchema };
}

/** Every tool_use block of a finished reply, plus the whole content list to send back later. */
function toToolCalls(content: Anthropic.Beta.BetaContentBlock[]): ToolCalls | undefined {
  const calls = content.flatMap((block) =>
    block.type === "tool_use" ? [{ id: block.id, name: block.name, input: readInput(block) }] : [],
  );
  return calls.length ? { calls, replay: content } : undefined;
}

/** The SDK parses a call's arguments lazily; if they are broken, give undefined, not an error. */
function readInput(block: Anthropic.Beta.BetaToolUseBlock): unknown {
  try {
    return block.input;
  } catch {
    return undefined;
  }
}

export function createAnthropicModel(
  model: string,
  key: string | undefined,
  options: {
    fetch?: typeof fetch;
    /** Anthropic's fast mode: the same model writes sooner, at twice the price. Not every model has it. */
    fast?: boolean;
  } = {},
): ChatModel {
  return {
    async *stream({ system, messages, tools, toolsOff, effort, signal, onActivity, onTokens }) {
      // An empty or whitespace-only key counts as missing. No client is built, so no request is made.
      if (!key || !key.trim()) throw new ServiceError("Anthropic", "missing_key");
      if (signal.aborted) return;

      // The key is always passed explicitly, so the SDK never reads ANTHROPIC_API_KEY itself.
      // No automatic retries: after a rate limit, the SDK could wait silently for a minute first.
      const client = new Anthropic({
        apiKey: key.trim(),
        maxRetries: 0,
        ...(options.fetch ? { fetch: options.fetch } : {}),
      });

      try {
        const stream = client.beta.messages.stream(
          {
            model,
            max_tokens: 16000,
            // Left out at normal speed: a model without a fast mode may refuse the setting.
            ...(options.fast ? { speed: "fast" as const } : {}),
            // Medium effort: careful enough for tool calls, layouts and 3D, quick enough for speech.
            output_config: { effort: effort ?? "medium" },
            // If a safety classifier declines, the API re-runs the request on its recommended
            // fallback model instead of returning an empty refusal (same setup as the showcase).
            // The second one is only sent when it is needed: it lets a message add tools.
            betas: [
              "server-side-fallback-2026-07-01",
              ...(messages.some(({ role }) => role === "opened") ? ["inline-tools-2026-09-15"] : []),
            ],
            fallbacks: "default",
            // The system prompt and tools are the same on every turn and every tool round, so
            // they are cached: later calls read them back faster and at a tenth of the price.
            // The top-level marker also caches the conversation so far, for the next tool round.
            system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
            cache_control: { type: "ephemeral" },
            messages: messages.flatMap(toAnthropic),
            // Claude's API wants `tools` present whenever earlier messages hold tool calls, so the
            // caller always passes them; toolsOff keeps them listed but forbids using them.
            ...(tools?.length
              ? {
                  tools: tools.map(toClaudeTool),
                  ...(toolsOff ? { tool_choice: { type: "none" as const } } : {}),
                }
              : {}),
          },
          { signal },
        );
        let askedForTools = false;
        let [read, saved, written] = [0, 0, 0];
        for await (const event of stream) {
          onActivity?.();
          if (event.type === "message_start") {
            // What came from the cache, or was put into it, isn't part of input_tokens here.
            const { input_tokens, cache_read_input_tokens, cache_creation_input_tokens } = event.message.usage;
            saved = cache_read_input_tokens ?? 0;
            read = input_tokens + saved + (cache_creation_input_tokens ?? 0);
          } else if (event.type === "message_delta") written = event.usage.output_tokens; // the total so far
          if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
            askedForTools = true;
          } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            yield event.delta.text;
          } else if (event.type === "message_delta" && event.delta.stop_reason === "refusal") {
            // Say something short instead of going silent.
            yield "I can't help with that one.";
          }
        }
        onTokens?.({ read, saved, written });
        if (askedForTools) {
          // The finished message holds every block exactly as Claude wrote it, thinking included.
          const calls = toToolCalls((await stream.finalMessage()).content);
          if (calls) yield calls; // Always the last thing yielded.
        }
      } catch (error) {
        if (signal.aborted) return; // The user interrupted: end quietly, not as an error.
        throw toServiceError(error);
      }
    },
  };
}
