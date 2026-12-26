<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-white.svg">
  <img src="docs/images/logo-black.svg" alt="Fiever logo" width="112">
</picture>

# Fiever

> A voice assistant that lives in my Mac's notch and draws while it talks.

[![macOS](https://img.shields.io/badge/macOS-26%2B-000000?logo=apple&logoColor=white)](#try-it)
[![Apple silicon](https://img.shields.io/badge/Apple_silicon-M1%2B-555555)](#try-it)
[![Swift](https://img.shields.io/badge/Swift-6-F05138?logo=swift&logoColor=white)](app)
[![Built with OpenUI](https://img.shields.io/badge/built_with-OpenUI-6E56CF)](https://www.openui.com)
[![Renderer](https://img.shields.io/npm/v/openui-threejs?label=openui-threejs&color=2B8A3E)](https://www.npmjs.com/package/openui-threejs)
[![Burn the Chat](https://img.shields.io/badge/Burn_the_Chat-Application_track-E8590C)](https://www.openui.com)
[![Checks](https://github.com/jaibhasin/fiever/actions/workflows/checks.yml/badge.svg)](https://github.com/jaibhasin/fiever/actions/workflows/checks.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-1F6FEB)](LICENSE)
[![Demo](https://img.shields.io/badge/demo-YouTube-FF0000?logo=youtube&logoColor=white)](https://youtu.be/C1jlng919O8)

[![Watch the Fiever demo](https://img.youtube.com/vi/C1jlng919O8/hqdefault.jpg)](https://youtu.be/C1jlng919O8)

I wanted my Mac to answer the way a friend sitting next to me would: talk it through and grab a pen. Not a
chat box with a wall of text. You hold Control + Option, ask, let go, and it talks back while a 3D model, a
map or a few cards build up on the screen, one piece per sentence.

I built it in a few days for Burn the Chat, OpenUI's buildathon. HeyClicky got me started on the idea, but
Fiever is my own take, written from scratch, and it's the thing I use on my own Mac.

## A few things it does

![A 3D Starship booster built beside a YouTube video](docs/images/explain.jpg)

I paused a SpaceX video and asked how the booster catch works. It built the tower and the booster next to the
video and labelled the catch points as it got to them.

![A four-day Tokyo plan with a map and photo cards](docs/images/trip.jpg)

"Plan four days in Tokyo" gives a map and a card for each day, with photos from Wikipedia.

![Fiever circling the Merge button on GitHub](docs/images/walkthrough.jpg)

It never clicks for you. When I asked it to help me merge a pull request, it circled each button in turn and
waited for me to press it.

![A subagent in the notch building a landing page](docs/images/robot.jpg)

Longer jobs go to subagents. Here Mochi is building a landing page with Claude Code while I keep working.

It can also see what you scribble on the screen while you talk ("what's this?"), type a reply where your
cursor is, set reminders, play a song, and read your Gmail and GitHub.

## Where OpenUI comes in

Everything on the screen is OpenUI Lang. The model writes one stream: a sentence to say, then the few lines of
OpenUI Lang that go with it, then the next sentence. Fiever splits them as they arrive. The words go to the
voice, the code goes to the panel, and each part shows up right when the voice reaches it.

```
A rocket engine burns propellants inside a chamber connected to a widening nozzle.
root = Stack([engine])
engine = Figure("Rocket engine", [shell, shellLabel, fuelLine, flame])
shell = Lathe([[0.46, -1.15], [0.2, -0.25], [0.2, 0.3], [0.38, 0.65]], [0, 0, 0], "paint:#6689A8")
shellLabel = Label(shell, "Combustion chamber and nozzle", {side: "left", tone: "sky"})
Propellant lines feed fuel and oxidizer into the chamber, where ignition starts combustion.
fuelLine = Tube([[-0.9, 0.45, 0], [-0.48, 0.45, 0], [-0.25, 0.3, 0]], 0.07, [0, 0, 0], "paint:#45A7D4")
```

The 3D part is [openui-threejs](https://www.npmjs.com/package/openui-threejs), my other entry, in the
Renderer track ([site](https://openui-threejs-site.vercel.app/)). It turns OpenUI Lang into three.js with
`@openuidev/lang-core`. Fiever adds its own components on top: cards for news, videos, places, maps, weather
and trip days, plus a hand-drawn pen for circles, arrows and sticky notes
([`panel/src/library.ts`](panel/src/library.ts)). Since half-written programs still render, a model grows
while it streams, and "make the nozzle red" only repaints the nozzle.

## What's still rough

- It only runs on Apple silicon Macs with macOS 26.
- You bring your own keys: Sarvam for hearing and speaking, and OpenAI or Anthropic for thinking.
- Gmail needs your own Google app for now ([setup](docs/gmail-setup.md)).
- Some answers take a few seconds longer than I'd like, and I'm still tuning how the cards look.

## Try it

You need Xcode and Node 24 or newer.

```bash
cp .env.example .env          # add your keys, or type them in Settings later
(cd helper && npm ci)
scripts/make-app.sh
open build/Fiever.app
```

Allow Microphone, Accessibility and Screen Recording when macOS asks, then reopen the app. It also asks once for your email. You can
close that window instead. With an email it shares your chats and usage:
[here is what exactly](docs/privacy.md#what-you-share-with-the-developer).

That app runs only on the Mac that built it. `packaging/make-dmg.sh` makes `build/Fiever.dmg` for any Mac with Apple silicon
and macOS 26, with nothing else to install ([how it works](docs/download.md)).

No Mac or no keys? You can replay saved answers in a browser:

```bash
(cd panel && npm ci && node dev/serve.mjs)
```

Then open <http://127.0.0.1:5211/?reply=rocket>. Also try `heart`, `lock`, `cards-weather` and `cards-places`.

## How it fits together

```
 Fiever.app (Swift)                              helper (TypeScript, Node)
 ┌─────────────────────────────┐   JSON lines   ┌────────────────────────────────┐
 │ hotkey, mic, speaker,       │ ─── stdin ───▶ │ Sarvam: hearing                │
 │ screen, notch, Settings     │                │  ▶ GPT or Claude: thinking     │
 │  ┌ drawing panel ────────┐  │ ◀── stdout ─── │  ▶ Sarvam: speaking            │
 │  │ OpenUI Lang ▶ three.js│  │                │  ▶ OpenUI Lang, line by line   │
 │  └───────────────────────┘  │                │  ▶ abilities and subagents     │
 └─────────────────────────────┘                └────────────────────────────────┘
```

Anything risky, like quitting an app, merging code, moving files or running a script, waits for your click.
It only looks at your screen when you ask something, and memory is plain files on your Mac
([privacy](docs/privacy.md)).

More: [things to try](docs/things-to-try.md) · [design notes](docs/design.md) · [speed](docs/speed.md) ·
run the tests with `scripts/check.sh`

MIT licensed.
