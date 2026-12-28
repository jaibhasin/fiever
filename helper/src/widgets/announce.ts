/**
 * What Fiever says while it does something in a widget: "Ticking off sunglasses."
 *
 * Where it fits: a change comes before the words about it, or they could be untrue (docs/widgets.md). That is a wait of
 * three or four seconds. So turn.ts asks twice at the same moment, as for a 3D drawing (opening.ts):
 *
 *   the question ──┬──▶ quick, small request ──▶ "Ticking off sunglasses."
 *                  └──▶ the full answer      ──▶ use_widget ──▶ the change lights up in the widget
 *
 * The phrase never says that it is done, only that it is being done. It is a promise: turn.ts sees to it that the change
 * is made, or that the user hears why not. If the full answer is quicker, the phrase is dropped.
 */
import type { ChatMessage, ChatModel } from "../models/types.ts";
import { cleanOpening } from "../opening.ts";

const ANNOUNCE_PROMPT = `You say the first words of a voice assistant that keeps small widgets for the user: lists, trackers, games. The assistant itself does the work a moment later. Your words only let the user know right away that they were understood, and what is happening now.

Write one spoken phrase of 2 to 8 words, or only the word SKIP.

Write SKIP unless you are sure that something in one of the widgets below is about to be changed: the user wants it changed, or tells you something that makes what is in it out of date. Also write SKIP when:
- they ask something, think aloud, or want ideas or advice
- it isn't clear which thing they mean
- it is like that in the widget already, or the widget has nothing to do with it
- they want a new widget, or one to look or work differently, or to be shown, hidden or deleted.
If they want such a change and something else too, your phrase is only about the change.

Your phrase:
- says what is being done to what, as something that is happening at this moment: in English, it begins with a verb in -ing
- never says or sounds as if it is done already
- says how it is done only if the user said how. If they only told you some news, the assistant decides that, so say that you are noting the news
- is in the language the user speaks, plain and friendly
- has no greeting, no question, no reason, no dash and no quotation marks.`;

export interface AnnounceAsk {
  question: string;
  /** The last question and answer, so "and the hat too" makes sense. */
  past: ChatMessage[];
  /** The widgets the AI can act in, and what is in them now. */
  widgets: string;
}

/** Ask the model for the phrase. Gives undefined when there is none, and never throws. */
export async function writeAnnouncement(model: ChatModel, { question, past, widgets }: AnnounceAsk, signal: AbortSignal): Promise<string | undefined> {
  let text = "";
  try {
    const pieces = model.stream({
      system: ANNOUNCE_PROMPT,
      messages: [...past, { role: "user", content: `[${widgets}]\n\nThe user said: ${question}` }],
      effort: "low",
      signal,
    });
    for await (const piece of pieces) if (typeof piece === "string") text += piece;
  } catch {
    return undefined; // The full answer meets the same problem, and reports it.
  }
  return signal.aborted ? undefined : cleanOpening(text, 2);
}
