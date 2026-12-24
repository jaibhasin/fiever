# Playable 3D

You touch a 3D answer, it reacts at once, and Fiever answers by changing the same scene.

| You say | You do | Fiever does |
|---|---|---|
| "Let's play noughts and crosses" | Tap a square | Plays back on the same board |
| "Quiz me on the heart" | Tap the part it asks for | Lights it up, says why, asks the next one |
| "Let me control a jet engine" | Slide the throttle | Changes it too, when you ask |
| "How does a heart work?" | Tap any part, then the **Ask** button | Explains that part |

![Noughts and crosses, a quiz on the heart, asking about a part, a jet engine's throttle and a circuit](images/playable-3d.jpg)

Talking still works everywhere. "Put mine in the middle" is the same as a tap on the middle square.

## The four picks

There are many uses below, but four kinds of touch cover most of them. So Fiever learned these four, and the AI
makes new scenes out of them.

| Pick | What you do | Why this one |
|---|---|---|
| **Board games** | Take turns on a board | The first idea, and the clearest proof that you and Fiever share one scene. The rules are checked on your Mac, so Fiever can't cheat or lose track |
| **Find the part** | Tap what it asks for, or tap things in order | Looking for something yourself is how things stick. It turns any 3D answer into a quiz |
| **Live controls** | Slide, press, tap a switch | "What if?" is answered while you move it, as often as you like, with no wait and no cost |
| **Ask about this part** | Tap a part | It needs nothing from the AI beforehand, so it works on every 3D model. You don't need to know the part's name |

## Where it could go

**Tested** means a scene like it is played in a real browser by `panel/dev/play.mjs`, with lines written by hand.
**Can ask now** means the four picks can make it, but nobody has tried it with the AI yet. **Later** needs
something new.

### Play together

| Idea | What you do in the 3D | What Fiever does back | Why it beats talking | |
|---|---|---|---|---|
| Noughts and crosses | Tap a square | Plays its piece, marks the winning line | "Top left, no, the other one" is slow | Tested |
| Connect four | Tap a column, your disc falls | Drops its own | You see the threat building | Tested |
| Five in a row | Tap on a 9 by 9 board | Plays back | Nobody can call out 81 squares | Can ask now |
| Pairs | Turn two cards over | Keeps score, picks the pictures from what you're learning | Memory needs places | Later: hidden cards |
| Tower of Hanoi | Tap a disc, tap a peg | Says how many moves are left, or hints | The rule is felt, not told | Later: moving pieces |
| Escape room | Tap things in a small room to find the code | Tells the story, opens the door | The hint is something you find | Can ask now, small ones |
| Chess puzzle | Move one piece | Shows what the other side answers | One move on a board says it all | Later: chess rules |

### Learn by doing

| Idea | What you do in the 3D | What Fiever does back | Why it beats talking | |
|---|---|---|---|---|
| Find the part (heart, engine, cell) | Tap the part it asks for | Says right or not and why, asks the next | You recall, not just nod | Tested |
| Put it in order (four strokes, planets, bills to law) | Tap the steps in order | Explains the first one out of place | Order is easy to say and hard to know | Can ask now |
| Explain it back to me | Tap each part and tell what it does | Fixes only what was wrong | The best check that you got it | Can ask now |
| Exam practice (diagrams) | Tap the unlabelled part | Picks harder ones where you missed | Like the real paper, but it answers | Can ask now |
| Learn a language in a room | Tap "la ventana" | Says it, then asks another | Words stick to things | Can ask now |
| Sorting, step by step | Tap the two bars to swap | Shows what the algorithm would do next | Your mistake is the lesson | Later: moving pieces |

### What if?

| Idea | What you do in the 3D | What Fiever does back | Why it beats talking | |
|---|---|---|---|---|
| Jet engine | Slide the throttle | The fan, the fire and the thrust follow | You feel how one thing drives the rest | Tested |
| Electric circuit | Tap the switch, add a battery | The bulb lights, and it says why | Safe to get wrong | Tested |
| Gears | Slide the size of a wheel | Speed and force change | Ratios make sense when they turn | Can ask now |
| Seasons | Slide the month | The Earth moves, daylight follows | The tilt is the whole answer | Can ask now |
| Rocket to orbit | Set fuel and angle, press Launch | Says what went wrong | Failing three times teaches it | Can ask now |
| Loan or savings | Slide the rate and the years | A stack of coins grows | A number you moved is one you believe | Can ask now |
| Will it tip over? | Add weight to one side | Shows the balance point | You guess first | Can ask now |

### Point at it

| Idea | What you do in the 3D | What Fiever does back | Why it beats talking | |
|---|---|---|---|---|
| Ask about a part | Tap it | Explains that part in the scene | You can't ask for a name you don't know | Tested |
| Go deeper | Tap a cell in a leaf, then what's in it | Draws the inside | One question leads to the next | Can ask now |
| Find the fault | Tap what looks broken in a pump | Says if that explains the noise | How a mechanic thinks | Can ask now |
| My bike, my router, my sink | Show a photo, then tap the 3D copy | Points at the step on the copy | Your hands learn where before you open it | Can ask now |

### Decide and design

| Idea | What you do in the 3D | What Fiever does back | Why it beats talking | |
|---|---|---|---|---|
| Room layout | Tap a wall, pick the sofa | Tells you if the door still opens | You see it before you lift it | Can ask now, simple rooms |
| Product colours | Tap a part, tap a colour | Suggests what goes with it | Taste is seeing | Can ask now |
| Compare three laptops | Slide what matters to you | The bars reorder as you do | You find out what you care about | Can ask now |
| Seat or stand picker | Tap a seat | Shows the view from there | One look settles it | Later: moving the camera |
| Build a molecule | Tap to add an atom | Says what you made, or what is missing | Rules you can break safely | Later: adding parts by tap |

### At work and with others

| Idea | What you do in the 3D | What Fiever does back | Why it beats talking | |
|---|---|---|---|---|
| Explain a system design | Tap a server to take it down | Shows where the traffic goes | Everyone sees the weak spot | Can ask now |
| Safety drill | Tap what you would do first | Says what happens next | Practice without the danger | Can ask now |
| Teach a child | Tap the planets, count the apples | Cheers, and makes it a bit harder | Hands first, words later | Can ask now |
| Interview practice | Tap the structure you would use | Asks why | It asks back like a person | Can ask now |
| Share a game | Send a clip of how you won | | The part worth sharing | Later |

## How it works

```
 you tap ──► the page answers at once ──► is it worth an answer? ── no ──► nothing is sent
             (piece, light, slider)                 │ yes
                                                    ▼
             the page checks and shows  ◄──  Fiever: "I'll take the corner." + Move("a1")
```

- **Your Mac answers first.** The page draws your move, checks the rules and shows whose turn it is. It doesn't wait
  for the AI.
- **The page knows the truth, not the AI.** It keeps the board and the values. The AI gets them in words with the
  next question, so it needs no screenshot. A move that breaks the rules isn't played: the page plays a good one
  instead.
- **Only taps that matter go to the AI.** A move, a tap on the wrong part or the Ask button do. Sliding,
  switching and turning the model don't.
- **It never gets stuck.** If the AI can't be reached or forgets its move, the page makes the move.
- **Quick taps are answered together.** A tap while Fiever talks about the last one cuts it short. A tap while it
  answers your own question waits its turn. While you talk, a tap doesn't start an answer.
- **Undo** takes back your last move and Fiever's answer to it. **Play again** starts over.
- **Closing it** keeps the game. "Let's finish our game" brings it back as it was, until you quit Fiever.

### The code

| Part | Where |
|---|---|
| Rules of board games, and the backup player | `panel/src/play/board.ts` |
| Finding parts, right or wrong | `panel/src/play/find.ts` |
| What a tap does and what is told to Fiever | `panel/src/play/play.ts` |
| Which part is under the pointer, and how it lights up | `panel/src/play/touch.ts` |
| Whose turn, Undo, Ask, and the buttons for VoiceOver | `panel/src/play/bar.ts` |
| What the AI is taught, only when a request is about playing | `helper/src/drawing/play.ts` |

A game with other rules is one more file beside `board.ts`.

## What a scene can never do

A scene is written by an AI, so a tap in it only ever does three things: change this drawing, tell Fiever in at most
300 letters what you did, or show whose turn it is. It can't press buttons in your apps, open links, run
commands, spend anything or send a message. While Fiever answers a tap, its tools are off, so a scene can't talk it into
using one.

## Time and cost

| | What happens | Cost |
|---|---|---|
| Your own move, a slider, a switch | On your Mac, at once | Nothing |
| Fiever's move | One short request with no tools and no screenshot | About $0.0004, so 25 moves for a cent |
| Fiever's voice | A sentence, as in any answer | As in any answer |

The cost is worked out, not measured: about 8,000 tokens of the prompt read back from the cache, 1,500 new ones and
up to 400 written, at GPT-6 Luna's prices of 24 December 2026 ($0.10 for a million tokens in, $0.01 from the cache, $0.50 out). The
wait hasn't been measured either. A spoken question gets its first words after 1.1 to 1.2 s ([speed](speed.md)), and a tap
has no speech to turn into text first. This plays for real and prints both (it needs the key in `.env` and costs about a
cent):

```
cd helper && node dev/try-play.ts
```

## Known limits

- **You can't type into the 3D.** Fiever never takes the keyboard from the app you are working in. Say it, or tap it.
- **With the keyboard only**, use VoiceOver: every square is a button with a name.
- **Clips** show the scene as it was first drawn, not the game you played.
