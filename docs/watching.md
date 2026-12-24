# Watching along

Say "watch this with me" and Fiever looks at your screen while a video plays, so you can ask about it at any
moment. This page explains how it decides which screenshots to keep, and what was measured to get there.
It only sees for now. Hearing comes next (see [Room for the sound](#room-for-the-sound)).

```
 you: "watch this with me"
          │
          ▼
 once a second: a screenshot ──▶ shrunk to a tiny copy ──▶ "is this worth keeping?" ──no──▶ thrown away
 (free, stays on your Mac)                                          │
                                                                   yes
                                                                    ▼
                                                    an album in memory, at most 200 pictures
                                                                    │
 you: "why is that step there?" ──▶ the screen now + the last 3 kept pictures ──▶ the AI answers
 you: "what was the first slide?" ─▶ the AI looks back in the album ──────────────▶ and answers
```

Looking costs nothing, because your Mac does it. Only a question costs money. No small AI model is needed to
compare pictures: plain arithmetic takes under a thousandth of a second per look.

## Why one simple comparison isn't enough

The obvious rule is "keep a screenshot when it differs enough from the last one". Videos break it in opposite ways:

- **A new bullet on a slide changes less than 1% of the screen**, and it is the one thing you will ask about.
- **A talking face changes more than that every second**, and none of it matters.

So no single number works for both. What does work is asking first *what kind of thing* each part of the screen is:

| | A page | A film |
|---|---|---|
| **What it is** | Something that holds still: a slide, code, a whiteboard | Something that never does: a film, a game, a face |
| **How Fiever tells** | That spot hasn't changed for a while | That spot keeps changing, look after look |
| **What it keeps** | The **last** look before the page goes, so a slide is kept once, with all its bullets | One look per shot, when the **colours** become different |
| **What it ignores** | A blinking cursor, the pointer, a face in the corner, captions | Movement inside the same shot |

It decides this for each small square of the screen and not for the whole. That is how a lecture with the speaker
in a corner is a page with a bit of film on it, and a small player on a web page is a film with a page around it.

## What happens in each kind of video

*Kept* is the share of moments worth asking about that ended up in the album, such as every bullet or
every shot that lasts. *First plan* is the simple rule: 5% of the screen differs from the last one kept, and at
most one picture in 5 seconds.

| Kind | How the screen changes | What goes wrong with the simple rule | First plan | **Now** | Pictures |
|---|---|---|---|---|---|
| Slides | A bullet at a time, then all at once | Keeps the half-empty slide, misses the bullets | 46% | **100%** | 9 in 7 min |
| Slides with the speaker in a corner | The same, plus a face that never stops | The face sets it off, the bullets don't | 78% | **100%** | 9 in 7 min |
| The same with captions | Two lines of text change all the time | Captions look like news | 80% | **100%** | 9 in 7 min |
| Whiteboard | Grows slowly, with a hand in the way | Many half-written boards | 88% | **100%** | 4 in 7 min |
| Coding | One letter at a time, then a jump to another file | Typing is too small to notice, scrolling too big | 88% | **100%** | 14 in 8 min |
| Terminal | Pours out lines, then stops | Keeps the pouring, misses the result | 50% | **100%** | 5 in 5 min |
| App tutorial | Pointer, menus, zooms | Misses small menus | 63% | **100%** | 21 in 5 min |
| Animated maths | Shapes melt into each other, then hold | Keeps the melting | 62% | **94%** | 33 in 6 min |
| Pause, skip, double speed, an advert, another app | Jumps, and comes back to the same page | The same page again and again | 56% | **100%** | 19 in 6 min |
| Film | A new shot every few seconds, never still | Movement and a new shot look the same | 81% | **92%** | 144 in 8 min |
| Trailer or music video | Several shots a second | Too fast for any rule | 77% | **85%** | 73 in 4 min |
| A real trailer (Big Buck Bunny) | Fades, titles, dark shots | Keeps half-faded pictures | 86% | **100%** | 16 in 1 min |
| Dark film | Nearly black on black | Changes are too faint | 94% | **100%** | 39 in 4 min |
| Small player next to a live chat | The chat changes more than the video | The chat sets it off | 83% | **90%** | 91 in 6 min |
| Floating player over a page you read | A film and a scrolling page at once | Works, with twice the pictures | 100% | **100%** | 27 in 5 min |
| Sport or a game | Never still, always the same colours | Keeps a picture every 5 seconds | 100% | **86%** | 19 in 5 min |
| A page left open | Not at all | Nothing | 100% | **100%** | 1 in 5 min |

Here is what that looks like. Green was kept, faded was thrown away:

![Kept and dropped screenshots for six kinds of video](images/watching/kept.jpg)

## How the ways compare

![Moments kept against pictures in an hour, for seven ways of choosing](images/watching/methods.png)

| Way of choosing | Moments kept | Pictures in 96 min | Of those, not needed |
|---|---|---|---|
| **What Fiever does** | **97%** | **533** | **76** |
| 1% differs from the look before (as a walkthrough does) | 96% | 3,078 | 1,954 |
| A picture every 5 seconds | 95% | 1,151 | 712 |
| 1% differs from the last one kept | 94% | 823 | 401 |
| Picture fingerprint (dHash) | 81% | 910 | 542 |
| First plan: 5% differs from the last one kept | 78% | 555 | 179 |
| Only the colours differ | 27% | 221 | 8 |

- **On screens it had never seen**, the same kinds made again with other slides, shots and timing, it kept 97% too.
- **Looking twice a second made it worse** (90%): the rule for what is moving is made for one look a second.
- **Looking every two seconds** kept 95%, so it can slow down to save the battery. It does so when nothing moves for
  half a minute.

## When something else happens

| When | What Fiever does |
|---|---|
| Netflix, Apple TV and others black out their picture for every screenshot | Says it can't see the video. There is no way around it, and it doesn't look for one |
| An app under **Never show these apps** is open | Leaves it out of every look, also when it was opened a second ago |
| You type in a password field, lock the Mac or it sleeps | Doesn't look |
| You have two displays | Watches the one your cursor was on when you started |
| You play the video inside Fiever | Watches that window. Its other windows are left out |
| You ask while a film runs | The moment you press the keys is saved first, so "what's that?" means what you saw |
| You go back to an earlier slide | Recognises it, and keeps no second picture |
| Nothing moves for 10 minutes | Stops, and says so |
| It runs for hours | Film moments that are close together are thinned out first. Slides stay longest |

You can always see that it is on: a pill under the notch says **Watching · Stop**. Click it, or say "stop watching".
Every picture is gone at that moment. They are never on your disk ([privacy.md](privacy.md)).

## What a question costs

OpenAI counts a picture by its size. By its published prices for GPT-6 Luna:

| What is sent | Tokens | Cost |
|---|---|---|
| One watched picture, 1024 px wide | about 770 | $0.00008 |
| The screen now, in full size | about 3,000 | $0.0003 |
| **A question: the screen now + 3 watched pictures** | **about 5,300** | **about $0.0005 (5 paise)** |
| Watching for an hour without asking | 0 | nothing |

This is arithmetic, not a bill: no real question has been sent yet. It leaves out the answer itself and what every
question costs anyway. More pictures also make the first word a little slower ([speed.md](speed.md)).

## Room for the sound

Every picture has a time: seconds since watching began. Words that are heard can use that same clock, so they fit
in next to the pictures without changing how these are chosen. `noteAboutWatching()` in `helper/src/watch/appWatch.ts`
is the place. Until then Fiever says it can't hear, and doesn't guess what was said.

## How it was measured

- **The screens:** 17, 96 minutes in all, made for this. Pages, code and boards are drawn by a program, because then it
  is known to the second when each one was finished. The films are cut from
  [Big Buck Bunny](https://peach.blender.org) (© Blender Foundation, CC BY 3.0).
- **A moment worth keeping:** anything that stays on for 3 seconds or more, such as a bullet, a finished board or a shot.
- **The rules:** the app's own Swift code ran on them, on Linux, not a copy of it.
- **On a real Mac:** GitHub's Mac watched a pretend lecture and film for a minute with real screenshots. It kept the four
  finished slides once each and all five shots, and knew the first slide again when it came back. A screenshot took
  21 to 34 ms, and watching took 6 to 7% of one processor core, in a build that isn't optimised, on a small screen.
- **Not measured:** real lectures and films over hours, battery on a MacBook, and answers from a real AI. The numbers
  above come from screens that were made for testing, so expect real videos to do somewhat worse.

## Where the code is

| File | What it does |
|---|---|
| `app/Sources/FieverCore/Watch/WatchLook.swift` | The tiny copy, and comparing two of them |
| `app/Sources/FieverCore/Watch/WatchJudge.swift` | Decides what is a page, what is film, and what to keep |
| `app/Sources/FieverCore/Watch/WatchAlbum.swift` | The kept pictures and their times |
| `app/Sources/Fiever/Watch/WatchTogether.swift` | Takes the screenshots, starts and stops |
| `helper/src/watch/appWatch.ts` | What the AI is told about it |
| `helper/src/abilities/watch.ts` | The two tools: `watch_along` and `look_back` |
