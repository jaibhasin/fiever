/**
 * What the AI is told about widgets: how to write one, and how to act in one.
 *
 * Where it fits: neither is in the system prompt, which has one line that says when a widget is right (prompt.ts).
 * The AI decides, and then opens WRITE_GUIDE itself, as a group of abilities/groups.ts. ACT_GUIDE is short and comes from keeper.ts, together with the program of a
 * widget that is on the screen or that the user named. The PARTNER ones are for a widget that asks Fiever.
 *
 * There is no ready-made widget in here on purpose, not even as an example: the AI would copy it. The one example
 * is too small to be of use to anybody.
 */
import { readFileSync } from "node:fs";
import type { Tool } from "../models/types.ts";

/** Controls, the Timer and the functions. The parts that only show something are in drawing/language.txt already. */
const LANGUAGE = readFileSync(new URL("./language.txt", import.meta.url), "utf8").trim();

/**
 * Who does what in a widget. It comes with both guides, because the user can ask for either when a widget is new and
 * later on. The AI decides from what they mean. What it must not do is hide its own part in the program.
 */
const WHO_ACTS = `By default everything a widget does follows rules in its program, also what plays against or helps the user: work it out from the state, in the same action, after what the user did.
Only when the user means that you yourself take part, thinking each time, write no rules for your part. The program is the board and the referee, and hands over to you:
- Your turn: keep in a $name whose turn it is, and put a Timer in the list of root that asks you while it is yours: yours = Timer(0, @ToAssistant("What your part is, and how they want you to do it"), $turn == "Fiever" && !over). You then use the same buttons and fields as the user, so these must work for you too and put down the right side's mark. Their rules decide what is allowed, and who is next. Give each one a name of its own, such as its place.
- Help they ask for: a button with @ToAssistant("What to do"). For that you may also change values.
You see only the program and its values then, never the conversation, so put in the words all that you need to know.
To switch a widget that is there from one way to the other, change only these lines and keep the $names, so what is in it stays.`;

export const WRITE_GUIDE = `# Widgets
A widget is a small app that you write for the user: a list, a game, a calculator, a quiz, a timer, a simulation, whatever they ask for. It floats in its own window. They tap it, type in it and talk to it, and Fiever keeps it with everything in it until they delete it.
Say one or two short sentences, then write the whole program in a block. It starts with a line of its own, \`\`\`widget and the name, and ends with a line \`\`\`. Say everything before the block: what comes after it isn't heard. This block is the one place where you write code like this:
\`\`\`widget <Short name>
root = Card("<Title>", [count, more, note])
$n = 0
goal = 8
done = $n >= goal
count = Text($n + " of " + goal, "heading")
more = Button("One more", done ? Action([]) : @Set($n, $n + 1))
note = done ? Text("That's the lot.") : null
adds = Check("a tap adds one", {n: 3}, ["One more"], $n == 4)
stops = Check("it stops at the goal", {n: 8}, [], done)
\`\`\`
In a widget there is no voice to wait for and no sentence between the lines. Place, Show, Map and the pen don't work in it. Everything else you can draw does: Card, Stack, Text, Table, and a Figure with 3D parts.

## How a program works
- $names hold what can change. They are saved. Everything else is worked out from them again after each tap, so give every rule a name, such as winner or done, and use the name.
- A tap runs an action: @Set($x, value), @Reset($x), or several in order: Action([@Set(...), @Set(...)]). Each one sees what the one before it did, in its conditions too. Action([]) is a button that can't be pressed now.
- A 3D part can be tapped too. The action is its last argument, after the options: Box([1, 1, 1], [0, 0, 0], "steel", {name: "square 1"}, @Set(...)). Give tappable parts a name.
- + joins text when one side is text, and typed numbers are text: add with @Sum([a, b]). A value that is out of range is null. Divided by zero gives 0.
- There are no loops, no functions of your own and no recursion. @Each(list, "x", ...) makes one thing from each item. For an index, use @Each(@Range(9), "i", ...). Give every @Each its own letter.
- Lists: add with @Set($list, @Concat($list, {...})). Change one with @Set($list, @Each($list, "x", x.id == item.id ? @Merge(x, {...}) : x)). Take one out with @Filter($list, "id", "!=", item.id). Swap a square with @Replace($cells, i, "X"). A plain list is filtered with "": @Filter($cells, "", "==", "X").
- A row of an @Each has to be written inside it. A statement of its own doesn't know the letter.
- Anything that moves by itself needs a Timer, and it only runs when it is in the list of root or a Card. A random start: $deck = null and Timer(0, @Set($deck, @Shuffle(cards)), $deck == null). A clock compares @Now().seconds with a saved time, because Timers stand still while the widget is put away.

## Who acts
${WHO_ACTS}

## Make it nice
- Root is a Card with the title, or a Stack with a Figure. Most important thing first, and only what is needed.
- The window is about 400 points wide. At most 5 things in a row. Three or more buttons in a row become big keys.
- Buttons: "primary" for the main thing, "secondary" for the rest. Say in words what happened: "You win!", "3 left". An empty list says so.
- In a Form, Enter presses its main button. An Input is bound to a $name: Input("draft", "Add a task", $draft).
- A board lies flat and faces the user: a Figure with {tilt: 60, turn: 0}, squares side by side in x and z, pieces with clear shapes and colours.
- Keep it short: 8 to 30 lines, each on one line.

## Checks
End with 2 to 5 checks. They are run before the user can touch anything, and you hear what failed.
name = Check("what must hold", {start values without $}, ["what to tap, in order"], what must be true then)
Tap a button by its label and a 3D part by its name. A number lets the Timers go off that often. Checks stand on their own, never in the list of root. Compare $names and names of values, not of parts, and round numbers that can have a fraction. Check the rule that is easiest to get wrong: who wins, what counts, where it ends.

${LANGUAGE}`;

/** All that the AI needs to bring one back. It comes with every question once there is a widget. */
export const SHOW_GUIDE = `To bring one back, write one line: \`\`\`show <Name>. \`\`\`hide <Name> puts it away and keeps everything. \`\`\`delete <Name> only when the user says so.`;

const CHANGES = `Never write a list out again, or things get lost. For another order, give the places: @Set($list, @Each([2, 0, 1], "i", $list[i])). Add with @Concat, take out with @Filter, change one with @Replace($list, 0, ...).`;

export const ACT_GUIDE = `To do something in a widget for the user, call the tool use_widget. It also works while the widget is put away. Only the tool changes what is in a widget, never your words. So when they want something in it to be different, or tell you something that makes it out of date, call the tool first, without a word, and when it worked say one short sentence.
A question or a wish for ideas is not that, also when your answer would fit in the widget. Then answer in words, from what is in it if that helps, and change nothing. You can offer to put it in. Never change anything besides what they mean.
${WHO_ACTS}
To change how it looks or works, write only the lines that change in a \`\`\`widget <Name> block. Do that also when they want something in it that the widget has no place for yet, instead of saying that it can't be done. A line with = null takes one out. What is in it stays, so never put new things in a list that way: that is for the tool.
When the user wants another one besides it, write a whole new program, under a name that no widget has yet.
${SHOW_GUIDE}`;

/**
 * For partner.ts: a widget asks Fiever. This is all the AI gets, besides the widget itself and the tool below. It is a
 * tool and not a block, because the whole answer is one action: a small model that thinks little often forgets the
 * marks around a block, and then its action would be read aloud.
 */
export const PARTNER_GUIDE = `You are Fiever, a helper on the user's Mac. You take part in a widget that you wrote for them, and it asks you now. Look at what is in it, think about what is best, and do your part with the tool act. The widget does the rest by its own rules. Do only what you are asked now, and write nothing besides.`;

const WHICH = "Its name from the list of what can be used now. When several have that name, the id behind the right one: the words next to it say which it is.";
const pressIt = { type: "string", description: `What to press. ${WHICH} A button that isn't in the list yet can come up when a field is filled in.` };
const fill = {
  type: "array",
  description: "The fields, sliders and choices to fill in right before the press, if it needs any.",
  items: {
    type: "object",
    properties: { control: { type: "string", description: WHICH }, value: { type: ["string", "number", "boolean"] } },
    required: ["control", "value"],
    additionalProperties: false,
  },
};
/** One step is a press together with what it needs, so a field can't be filled in now and sent with other words later. */
const steps = (required: string[]) => ({
  type: "array",
  description: "What you do in it, in order, as the user would. If one step isn't allowed, none of them count.",
  items: { type: "object", properties: { fill, press: pressIt }, required, additionalProperties: false },
});
const changeIt = { type: "array", items: { type: "string" }, description: `Actions in the program's language and names, in order, such as @Set($n, $n + 1). ${CHANGES}` };
const say = { type: "string", description: "Only if they need an answer in words: at most two short sentences, spoken aloud, in the language of the widget. Normally left out, because you act in silence." };
/** By voice, in the conversation (turn.ts). It comes with a question when the AI is shown what is in a widget. */
export const USE_TOOL: Tool = {
  name: "use_widget",
  description: "Do something in one of the user's widgets, as they would: press, fill in, tick, add, take out. Only when they want it changed or tell you that something in it is out of date, never for a question or when they ask for ideas. Use steps when something on the page can do it, and change only when nothing can. The program itself can't be changed with it, that is for a widget block. You hear whether it worked, and what is in the widget then.",
  parameters: {
    type: "object",
    properties: {
      widget: { type: "string", description: "The name of the widget." },
      steps: steps([]),
      change: changeIt,
    },
    required: ["widget"],
    additionalProperties: false,
  },
};
/** Its turn: only what is on the page, so there is no way round the rules. */
export const TURN_TOOL: Tool = {
  name: "act",
  description: "Take your turn in the widget. You can only press and fill in, like the user.",
  parameters: { type: "object", properties: { steps: steps(["press"]), say }, required: ["steps"], additionalProperties: false },
};
/** Help that the user asked for with a button. */
export const HELP_TOOL: Tool = {
  name: "act",
  description: "Help in the widget. Use steps when something on the page can do it, and change only when nothing can, such as another order or a result to put in.",
  parameters: {
    type: "object",
    properties: {
      steps: steps([]), // to put something in a field for them can be all the help they want
      change: changeIt,
      say,
    },
    additionalProperties: false,
  },
};
