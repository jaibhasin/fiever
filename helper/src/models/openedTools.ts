/**
 * Opening tools in the middle of a conversation, also for a model that refuses it.
 *
 * Where it fits: catalog.ts wraps every model in this. Tools that are opened go behind the question
 * (see "opened" in types.ts), so the start of the request can come from the AI company's cache. That
 * is a new kind of message, and not every model may take it. Without this file, each answer that
 * needs mail or the calendar would then fail:
 *
 *   with the opened tools behind the question ──▶ refused ──▶ the same request, with them in `tools`
 *
 * The second way always works, but costs the cached start. So it is only used after a refusal, and
 * remembered for that model until the helper restarts.
 */
import { ServiceError } from "../errors.ts";
import type { ChatModel } from "./types.ts";

type Request = Parameters<ChatModel["stream"]>[0];

/** Models that refused opened tools, and answered once the tools were at the start. */
const refusedBy = new Set<string>();

/** The same request, with every opened tool in the ordinary list. */
function atTheStart(request: Request): Request {
  const opened = request.messages.flatMap((message) => (message.role === "opened" ? message.tools : []));
  return {
    ...request,
    messages: request.messages.filter(({ role }) => role !== "opened"),
    tools: [...(request.tools ?? []), ...opened],
  };
}

/** `id` names the model in the memory above. onRefused: called when a model turns out not to take them. */
export function withOpenedTools(id: string, model: ChatModel, onRefused?: () => void): ChatModel {
  return {
    async *stream(request) {
      if (!request.messages.some(({ role }) => role === "opened")) return yield* model.stream(request);
      if (refusedBy.has(id)) return yield* model.stream(atTheStart(request));
      let started = false;
      try {
        for await (const piece of model.stream(request)) {
          started = true;
          yield piece;
        }
        return;
      } catch (error) {
        // Only a refused request is worth another try: not a wrong key, a limit or a dead line.
        if (started || !(error instanceof ServiceError) || error.problem !== "refused") throw error;
      }
      for await (const piece of model.stream(atTheStart(request))) {
        // It answers this way, so the opened tools were the reason.
        if (!refusedBy.has(id)) {
          refusedBy.add(id);
          onRefused?.();
        }
        yield piece;
      }
    },
  };
}
