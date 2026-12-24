// Tests for the few facts about an answer that the app may count: src/measure.ts.
import { describe, expect, it } from "vitest";
import { languageOf, outcomeOf } from "../src/measure.ts";

describe("languageOf", () => {
  it.each([
    ["What is an engine?", "English"],
    ["यह कैसे काम करता है?", "Hindi"],
    ["मुझे rocket engine दिखाओ", "Hindi and English"],
    ["இது என்ன", "other"],
    ["27", undefined],
  ])("%s", (words, language) => expect(languageOf(words)).toBe(language));
});

describe("outcomeOf", () => {
  it.each([
    ["1. Big story", "worked"],
    ["Nothing was found.", "found nothing"],
    ["No mail matches.", "found nothing"],
    ["Not done: say which app.", "not done"],
    ["Not done yet: a Google sign-in page just opened in the browser.", "not done"],
    ["It failed: Gmail didn't answer.", "failed"],
  ])("%s", (answer, outcome) => expect(outcomeOf(answer)).toBe(outcome));
});
