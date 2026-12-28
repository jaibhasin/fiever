/** A turn runner for tests of whole answers: its AI answers from a list, and time passes only when asked. */
import { z } from "zod";
import type { Ability } from "../src/abilities/types.ts";
import type { ChatMessage, ChatModel, ToolCalls } from "../src/models/types.ts";
import type { HelperMessage } from "../src/protocol.ts";
import { TurnRunner } from "../src/turn.ts";
import type { TurnDeps } from "../src/turn.ts";
import type { WidgetKeeper } from "../src/widgets/keeper.ts";

export type Answer = string | (string | ToolCalls)[] | AsyncIterable<string | ToolCalls>;

export function setupTurns(widgets?: (send: (message: HelperMessage) => void) => WidgetKeeper, more: Partial<TurnDeps> = {}) {
  const sent: HelperMessage[] = [];
  const calls: { user: string; messages: ChatMessage[]; off: boolean; tools: string[]; effort: string | undefined; system: string }[] = [];
  const saved: string[] = [];
  const learned: string[] = [];
  let answers: Answer[] = [];
  let words = "";
  const model: ChatModel = {
    async *stream({ messages, tools, toolsOff, effort, system }) {
      const user = messages.filter((m) => m.role === "user").at(-1) as { content: string };
      calls.push({ user: user.content, messages: [...messages], off: toolsOff === true, tools: (tools ?? []).map(({ name }) => name), effort, system });
      const answer = answers.shift() ?? "Done.";
      yield* typeof answer === "string" ? [answer] : answer;
    },
  };
  const send = (message: HelperMessage) => void sent.push(message);
  const keeper = widgets?.(send);
  // One ability in a group, as in the real app, so there is something to open.
  const mail: Ability<any> = { name: "search_mail", description: "Mail", rules: "", group: "mail", input: z.object({}), run: async () => "none" };
  const runner = new TurnRunner({
    stt: () => ({ open: () => ({ write() {}, finish: async () => words }) }),
    tts: () => ({ service: "Sarvam", async *speak() { yield new Uint8Array([1, 2]); } }),
    model: () => model,
    modelService: () => "OpenAI",
    abilities: [mail],
    photo: async () => undefined,
    sightPhoto: async () => undefined,
    noteAboutNow: () => "[Today is Friday.]",
    memory: () => "[What you remember: likes tea.]\n\n",
    heard: ({ question }) => void learned.push(question),
    said: ({ question }) => void saved.push(question),
    ...(keeper ? { widgets: keeper } : {}),
    send,
    log: () => {},
    ...more,
  });
  let turns = 0;
  /** The user says this, and the AI answers with these, one for each time it is asked. */
  const say = async (question: string, ...replies: Answer[]) => {
    [words, answers] = [question, replies];
    const id = `turn-${++turns}`;
    runner.start(id);
    runner.screen(id, { status: "off", images: [] });
    await runner.end(id);
    return calls.at(-1)!;
  };
  /** Words that are ready, as after a widget.say. */
  const tell = async (did: string, text: string) => {
    await runner.say(`turn-${++turns}`, did, text);
  };
  const tap = async (did: string, ...replies: Answer[]) => {
    answers = replies;
    await runner.played(`turn-${++turns}`, did);
    return calls.at(-1)!;
  };
  const spoken = () => sent.flatMap((m) => (m.type === "turn.speechEnd" ? [m.text] : []));
  return { runner, keeper: keeper!, say, tap, tell, sent, calls, saved, learned, spoken };
}
