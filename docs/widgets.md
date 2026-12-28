# Widgets you ask for

"Make me a to-do list." "Let's play noughts and crosses." "Quiz me on the solar system." Fiever writes the
widget there and then. You use it by touch, by typing and by voice, hide it, and ask for it again with
everything still in it.

![Eight widgets: bouncing balls, a calculator, a coin toss, noughts and crosses, a sliding puzzle, a quiz, a timer and a to-do list](images/widgets.jpg)

**There is no widget in the app.** No board, no quiz, no list. (Eight written by hand are in `helper/dev`, only to
test with.) What it has is a language that is good
enough to write them in, a place to keep them, and a way to find out whether one works before you rely on it.

```
 "make me a to-do list"
        │
        ▼
 the AI writes a program ──▶ the page draws it while it is being written
        │
        ▼
 the helper runs it by itself, without a page: errors? do its own checks pass?
        │ no ──▶ the AI hears what failed and rewrites those lines (twice at most)
        ▼ yes
 saved: program + state      ~/Library/Application Support/Fiever/widgets/<id>.json
        ▲
        │ every change: a tap, a typed word, a spoken "add milk"
```

## What a widget is

Two things, and nothing else:

- **The program**, in OpenUI Lang. It holds the look and the rules. Only the AI writes it.
- **The state**, the program's `$variables`. It holds what you put in. The user, and the program's own
  buttons and timers, change it.

A calculator, a board and a list are the same to Fiever. That is what keeps this general: nothing in the
code asks what kind of widget it is.

Because the two are apart, the AI can change the look or a rule and your things stay. It writes only the lines
that change, and `$todos` is still `$todos`.

## How the AI writes one

The AI decides whether you need a widget, from what you mean, in any words or language. One line in the system prompt
says when: when you want to do something with it yourself, and not only hear an answer. There is no list of words.

It then opens the guide (`helper/src/widgets/guide.ts`), like the other tool groups. That is one more short request, and
from there on it thinks harder. It answers with a sentence and a block:

    Here's your list.
    ```widget To-do
    root = Card("To-do", [add, list, left])
    $todos = []
    $draft = ""
    add = Form("add", [Stack([Input("draft", "Add a task", $draft), Button("Add", ...)], "row")])
    ...
    works = Check("typing and Add puts it on the list", {draft: "Milk"}, ["Add"], @Count($todos) == 1)
    ```

The renderer was made to draw a reply that is still arriving, so the widget builds up in front of you. It
starts to work when it is complete.

A small model sometimes writes the block wrong. So `helper/src/reply.ts` finds it also in the middle of a line, without
its ``` or without its end, and never lets code through to the voice. "show To-do" without the ``` counts when there
is a widget with that name. "delete To-do" doesn't: the AI has to write that line again. If a program still got lost,
or the AI opened the guide and wrote no widget, it hears so and writes it again, without a word to you.

## How we know it works

An AI that writes a game can get the game wrong. Three nets, in this order:

1. **It must run.** The helper runs the program without a page and presses every button once. Unknown names,
   a `$name` that nothing sets, a sum that fails, a timer nobody put on the page, a random start that stays empty:
   all of that has an exact message, and the AI gets it back.
2. **It must pass its own checks.** The AI writes two to five with the widget: a starting state, what is
   tapped, and what must be true then. They are saved too, and run again whenever the widget changes.
3. **You.** "That's not how a knight moves" goes to the AI together with the program and the state. It changes
   the rule and leaves the game as it stands.

What this can't catch: a rule that the AI has misunderstood in the same way in the widget and in its check.

## Using one

**Touch.** Everything happens in the page, at once and for free. No AI is asked, unless the program hands over to
Fiever (below).

**Typing.** Fiever's windows never take the keyboard, so that your app keeps it. A text field needs it. So a
widget's window takes the keys when you click into a field, and only then. Escape, or a click anywhere else,
gives them back. The app you were in stays the active one all the time.

**Voice.** Hold the keys and say it. The AI uses the widget as you would, with the name of a button or a 3D part, or a
value for a field. It does that with a tool:

    use_widget({ widget: "To-do", steps: [{ fill: [{ control: "Add a task", value: "Buy milk" }], press: "Add" }] })

**First the change, then the words.** The tool answers with what is in the widget now, or why nothing has changed. While
the AI can use it, everything it writes in one step waits until that step is over. If the change worked, you hear it. If
it didn't, those words are dropped and the AI tells you so. The price is that the first word comes a little later when
something is changed.

A small model sometimes says "Added a hat" and doesn't use the tool at all. So when an answer changed nothing while the
tool was there, a very short second request sees only Fiever's own words: do they say that something was changed? If so,
the AI has to do it now, in silence, or say that it can't. Bringing a widget up is no change, so this is asked then, too.
Because nobody sees this second try, it can only add and tick. What would untick, remove or rename something is refused,
and if you did want that, you hear that it hasn't happened.

**What you hear and see meanwhile.** The same second, a small request writes a few words about what is being done, such as
"Adding a hat" (`helper/src/widgets/announce.ts`). It is asked with every question while the AI can use a widget, and
answers SKIP when nothing is to be changed. If the change is quicker, the words are dropped. They are a promise: if
nothing was done, the AI has to do it now, or say why it can't.

When the change is there, its part of the widget glows for a moment, and something new slides in
(`panel/src/widget/changes.ts`). The page compares its parts before and after, so this works for a list and a board
alike. Only parts of the page can glow, not shapes inside a 3D figure, and when more than eight changed at once, none
does. After such words, and with the widget on the screen, Fiever doesn't say "done" as well: you saw it. It still speaks
when it failed, when the widget is hidden, or when you asked for something else too.

The renderer lists what can be used now, and the AI sees each one with the words next to it. When several have the
same name, it gets an id for each, and picks by those words:

    "✕" (button) next to "Milk": #list.1:1
    "✕" (button) next to "Eggs": #list.1:2

An id only means something in one running copy of the program. So the copy that the AI looked at stays open until its
answer is done (`Live` in `program.ts`). If you change the widget meanwhile, nothing is pressed: the AI looks again. Only
a running clock doesn't count as a change, but then the words on a control and next to it must still be the same.

When nothing on the page can do it, such as another order, it changes the values with an action in the
program's own words:

    use_widget({ widget: "To-do", change: ['@Set($todos, @Each([2, 0, 1], "i", $todos[i]))'] })

The helper runs both on what is saved, so they also work while the widget is hidden. A call counts as a whole
or not at all: its steps are one `use([...])` of the renderer, and when it refuses, the AI gets its words
as they are. When it is Fiever's turn, filling in a field and pressing belong in one go.

**Hiding.** ✕ or "hide it" closes the window. The program and the state stay. "Show me my to-do list" opens it
again, and so does a click on its name in the notch's home. "Delete it" removes it for good.

## When Fiever itself takes part

Normally everything a widget does follows rules in its own program, also what plays against you. That is quick and
free. But you can ask Fiever itself to take part, in any words: then the program has no rules for Fiever's side.
The widget is the board and the referee, and Fiever uses it like you do.

```
 the program hands over          its turn:  a Timer that asks Fiever is running    @ToAssistant("...")
        │                        help:      you pressed a button that asks
        ▼
 the page locks the renderer and says "Fiever is thinking"        saved with the widget as `waiting`
        │
        ▼
 the AI gets this one program, its values, and what can be used now     low effort, no conversation
        │
        ▼
 steps / change ──▶ the widget's own rules ──▶ allowed: the widget goes on, and it is yours again
                        └── not allowed: nothing has changed, and the AI hears why (twice at most)
```

- **Its turn and help are different.** In its turn Fiever can only press, so it can't get round the rules, and
  its presses stop counting when the turn is over. For help it may also change values, if no control can do it.
- **Lists stay whole.** After a `change`, the helper compares every list with how it was. If something would be gone or
  there twice, nothing is changed (`lists.ts`). Others in the same places, or under the same ids, are no edit: a thing's
  own words have to stay, unless the action changes just some of them. And when the AI writes a widget again with new
  things in a list that has some, or without that list, the old widget stays as it was, also if you never touched it.
  The AI hears it, and adds them or makes a separate widget.
- **It is quiet.** This is no turn of the conversation, so it can't cut off Fiever's voice or your question. Words
  only come when they were asked for, and wait until nobody is talking.
- **Nothing gets stuck.** Hide the widget and Fiever's move is in it when it comes back. After a restart, Fiever
  thinks again about what it hadn't finished. An error or 45 seconds without an answer opens the widget again and
  brings "Try again". You can also just go on without Fiever.
- **You can switch** a widget either way. Only the lines about who acts change, and what is in it stays.

The AI only sees the widget then. What you told it before, such as "go easy on me", it has to write into the words
with which the program asks.

## Limits

- The language has no recursion and can't keep a running total over a list. A sensible opponent for noughts
  and crosses or connect four fits. A chess engine doesn't.
- Timers stand still while a widget is hidden. Something that must be right after a pause, such as a
  countdown, compares `@Now().seconds` instead, and the guide says so.
- A widget has no internet and no files. It is a page with a state.

## Where things are

| | |
| --- | --- |
| `helper/src/widgets/store.ts` | the files on disk |
| `helper/src/widgets/program.ts` | runs a program without a page: merging changes, checks, actions, and the running copy that the AI uses |
| `helper/src/widgets/keeper.ts` | puts it together for one answer: write, show, check, act |
| `helper/src/widgets/partner.ts` | Fiever takes part: from the widget's question to a press |
| `helper/src/widgets/lists.ts` | notices when a list would lose or double something |
| `helper/src/widgets/words.ts` | how a widget is described to the AI, and what it does in one with a tool |
| `helper/src/widgets/guide.ts` | what the AI is told |
| `helper/dev/widgets/` | eight answers written by hand, to test with. The app never sees them |
| `helper/vendor/widget-language.mjs` | the renderer's language without its drawing code |
| `panel/src/widget/page.ts`, `panel/widget.css` | the one page that runs any widget, and its look |
| `panel/src/touch.ts` | taps on 3D parts |
| `app/Sources/Fiever/KeptWidgets.swift` | one window for each widget |

Try it with real answers: `cd helper && node dev/try-widgets.ts`, and with Fiever taking part:
`node dev/try-partner.ts`. To count how often a wish becomes a working widget at once, before and after a change:
`node dev/try-making.ts`. GitHub uses widgets in a real browser for every change, without an AI:
`panel/dev/widgets.mjs` and `panel/dev/partner.mjs`.
