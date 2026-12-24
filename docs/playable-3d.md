# Playable 3D

You touch a 3D answer, it reacts at once, and Fiever answers by changing the same scene.

| You say | You do | What you get out of it |
|---|---|---|
| "Let's play noughts and crosses" | Tap a square | A full game, at the level you ask for |
| "Help me learn the parts of the heart" | Tap the part it asks for | You can name every part at the end, and know which ones to look at again |
| "Compare a loan at 8.5 and 9.5 percent" | Slide the rates and the years | You see what one percent costs you |
| "How does a heart work?" | Tap any part, then **Ask about the valve** | You learn about a part whose name you don't know |

![A game, a quiz on the heart, a jet engine, a circuit, two loans and a cannon](images/playable-3d.jpg)

Talking still works everywhere. "Put mine in the middle" is the same as a tap on the middle square.

## The four picks

There are [many more ideas](playable-3d-ideas.md), but four kinds of touch cover most of them. So Fiever learned these
four, and the AI makes new scenes out of them.

**Board games.** Pieces in a row, on any board up to 9 by 9, with or without gravity. The page tells Fiever
which moves fit the level: *easy* misses things, *normal* can be beaten, and *hard* only offers moves that can't lose at
noughts and crosses. **Undo** takes back your last move and the answer to it. After
**Play again** the other side begins.

**Learn the parts.** Five to eight questions about what a part does, not only its name. A part that you find gets its
name on the drawing and a fact worth knowing. One that you miss comes back later. After two misses, or with **Show
me**, the part lights up. At the end you see how many you knew at the first try, and Fiever helps with the rest.

**What if?** Sliders and switches with real units, real formulas and the results beside them. Everything that depends on
a value moves with it. You can use them while Fiever is still talking.

**Ask about this part.** It needs nothing from the AI beforehand, so it works on every 3D model.

## How it works

```
 you tap ──► the page answers at once ──► is it worth an answer? ── no ──► nothing is sent
             (piece, light, slider)                 │ yes
                                                    ▼
             the page checks and shows  ◄──  Fiever: "I'll take the corner." + Move("a1")
```

- **Your Mac answers first.** The page draws your move, checks the rules and asks the next question of a quiz. It
  doesn't wait for the AI.
- **The page knows the truth, not the AI.** It keeps the board, the score and the values. The AI gets them in words with
  the next question, so it needs no screenshot. A move that breaks the rules isn't played: the page plays a good one
  instead.
- **Only what matters goes to the AI.** A move in a game, the end of a quiz, the Ask button and buttons like "Why?" do.
  Sliding, switching, quiz answers and turning the model don't.
- **It never gets stuck.** If the AI can't be reached or forgets its move, the page makes the move.
- **Quick taps are answered together.** A tap while Fiever talks about the last one cuts it short. A tap while it
  answers your own question waits its turn. While you talk, a tap doesn't start an answer.
- **Closing it** stops the answer that was on its way, so the drawing stays closed. "Let's finish our game" brings a
  game back as it was, until you quit Fiever.

### The code

| Part | Where |
|---|---|
| What a tap does and what is told to Fiever | `panel/src/play/play.ts` |
| The rules of board games | `panel/src/play/board.ts` |
| Choosing a good move at each level, for the hints to the AI and for the backup | `panel/src/play/player.ts` |
| Drawing the board | `panel/src/play/boardDrawing.ts` |
| Questions, misses and score | `panel/src/play/quiz.ts` |
| Powers, roots and units | `panel/src/play/numbers.ts` |
| Which part is under the pointer, and how it lights up | `panel/src/play/touch.ts` |
| The strip under the drawing, Ask, and the buttons for VoiceOver | `panel/src/play/bar.ts` |
| What the AI is taught, only when a request is about playing | `helper/src/drawing/play.ts` |

A game with other rules is one more file beside `board.ts`.

## Trying it with the real AI

```
cd helper && node dev/try-play.ts
```

It asks GPT-6 Luna for twelve things in the words people use: three games, three quizzes and six simulations. It plays
the games, then checks every drawing by itself:

- Is every part that is named also drawn? Is every part of a quiz in reach of a tap, and is no answer given away?
- Does each slider have a unit, sensible ends and at least two things that visibly change?
- Do the numbers stay numbers at both ends of every slider?

It prints what is wrong, the wait and the cost, and leaves pictures and a page with all the drawings, ready to play with,
in `helper/dev/play/album/`. It needs the key in `.env` and should cost a few cents. `--dry` runs all of it with saved
answers and no key.

`panel/dev/play.mjs` plays eight whole rounds of saved answers in a browser. GitHub runs both for every change.

## What a scene can never do

A scene is written by an AI, so a tap in it only ever does three things: change this drawing, tell Fiever in at most
300 letters what you did, or show whose turn it is. It can't press buttons in your apps, open links, run
commands, spend anything or send a message. While Fiever answers a tap, its tools are off, so a scene can't talk it into
using one.

## Time and cost

| | What happens | Cost |
|---|---|---|
| Your own move, a quiz question, a slider, a switch | On your Mac, at once | Nothing |
| Fiever's move | One short request with no tools and no screenshot | About $0.0005, so 20 moves for a cent |
| Fiever's voice | A sentence, as in any answer | As in any answer |

The cost is worked out, not measured: about 8,000 tokens of the prompt read back from the cache, 1,700 new ones and up
to 400 written, at GPT-6 Luna's prices of 24 December 2026 ($0.10 for a million tokens in, $0.01 from the cache, $0.50
out). The wait hasn't been measured either. A spoken question gets its first words after 1.1 to 1.2 s
([speed](speed.md)), and a tap has no speech to turn into text first. The script above measures both.

## Known limits

- **You can't type into the 3D.** Fiever never takes the keyboard from the app you are working in. Say it, or tap it.
- **With the keyboard only**, use VoiceOver: every square and every part is a button with a name.
- **Clips** show the scene as it was first drawn, not the game you played.
