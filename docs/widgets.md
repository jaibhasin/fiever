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

The guide (`helper/src/widgets/guide.ts`) is not in the system prompt. It comes with a question that needs it,
like the other tool groups. The AI answers with a sentence and a block:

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

## How we know it works

An AI that writes a game can get the game wrong. Three nets, in this order:

1. **It must run.** The helper runs the program without a page and presses every button once. Unknown names,
   a sum that fails, a timer nobody put on the page, a random start that stays empty: all of that has an exact
   message, and the AI gets it back.
2. **It must pass its own checks.** The AI writes two to five with the widget: a starting state, what is
   tapped, and what must be true then. They are saved too, and run again whenever the widget changes.
3. **You.** "That's not how a knight moves" goes to the AI together with the program and the state. It changes
   the rule and leaves the game as it stands.

What this can't catch: a rule that the AI has misunderstood in the same way in the widget and in its check.

## Using one

**Touch.** Everything happens in the page, at once and for free. No AI is asked. An opponent's move is a rule
in the program too. Where the AI has something to add, a button uses `@ToAssistant("...")`.

**Typing.** Fiever's windows never take the keyboard, so that your app keeps it. A text field needs it. So a
widget's window takes the keys when you click into a field, and only then. Escape, or a click anywhere else,
gives them back. The app you were in stays the active one all the time.

**Voice.** Hold the keys and say it, or press the microphone on the widget. The AI answers with an action in
the program's own words:

    ```do To-do
    @Set($todos, @Concat($todos, {text: "Buy milk", done: false}))
    ```

The helper runs it on the saved state, so it also works while the widget is hidden. It can do what a button of
that widget could do, and nothing else: change its `$variables`.

**Hiding.** ✕ or "hide it" closes the window. The program and the state stay. "Show me my to-do list" opens it
again, and so does a click on its name in the notch's home. "Delete it" removes it for good.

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
| `helper/src/widgets/program.ts` | runs a program without a page: merging changes, checks, actions |
| `helper/src/widgets/keeper.ts` | puts it together for one answer: write, show, check, act |
| `helper/src/widgets/guide.ts` | what the AI is told |
| `helper/dev/widgets/` | eight answers written by hand, to test with. The app never sees them |
| `helper/vendor/widget-language.mjs` | the renderer's language without its drawing code |
| `panel/src/widget/page.ts`, `panel/widget.css` | the one page that runs any widget, and its look |
| `panel/src/touch.ts` | taps on 3D parts |
| `app/Sources/Fiever/KeptWidgets.swift` | one window for each widget |

Try it with real answers: `cd helper && node dev/try-widgets.ts`.
