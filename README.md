# Fiever

A voice agent that lives around your Mac's notch. Hold **Control + Option**, ask something, let go, and it
answers out loud.

[![Watch the Fiever demo](https://img.youtube.com/vi/C1jlng919O8/hqdefault.jpg)](https://youtu.be/C1jlng919O8)

[Watch the demo on YouTube](https://youtu.be/C1jlng919O8)

- **Shows while it talks:** 3D models, sketches and cards appear as it explains.
- **Sees what you mean:** draw on the screen while you talk to point at "this".
- **Works on your Mac:** it types, opens apps, sets reminders and guides you step by step.
- **Sends robots:** they build, research and tidy up in the background.

Made for Burn the Chat, the [OpenUI](https://www.openui.com) buildathon. The AI writes OpenUI Lang while it
talks, and [openui-threejs](https://www.npmjs.com/package/openui-threejs)
([site](https://openui-threejs-site.vercel.app/)) draws it.

## Run it

You need an Apple silicon Mac with macOS 26, Xcode, and Node 24 or newer.

1. Copy `.env.example` to `.env` and fill in your keys, or type them in the app's Settings.

   | Key | Used for |
   |---|---|
   | `SARVAM_API_KEY` | Hearing you, and its voice. **Always needed** |
   | `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` | The AI. **One is needed**; GPT is the default |
   | `BRAVE_API_KEY` | Web, news and video search. Optional |
   | `FISH_API_KEY` | Another voice, Ethan. Optional |
   | `GITHUB_TOKEN` | Builds, pull requests and issues. Optional if `gh` is signed in |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Gmail. Optional, see [Gmail setup](docs/gmail-setup.md) |

2. Build and open the app:

   ```bash
   (cd helper && npm ci)
   scripts/make-app.sh
   open build/Fiever.app
   ```

3. Allow **Microphone**, **Accessibility** and **Screen Recording** when macOS asks, then reopen the app.

Quit HeyClicky first if you use it, because it listens for the same keys.

### See the drawings without a Mac app or keys

The drawing panel can replay saved AI replies in any browser, with a timer standing in for the voice:

```bash
(cd panel && npm ci && node dev/serve.mjs)
```

Then open <http://127.0.0.1:5211/?reply=rocket>. Other replies: `heart`, `lock`, `car-engine-hinglish`,
`cards-news`, `cards-weather`, `cards-places` and `cards-videos`.

## Use it

| Do this | What happens | Notch |
|---|---|---|
| Hold Control + Option and talk | It listens | Silver |
| Also press and drag on the trackpad | A red mark shows what you mean | Silver |
| Let go | It thinks, then answers | Gold, then orange |
| Press Esc | It stops | Fades out |
| Point at the notch, or click it | Your robots and past conversations | |

Choose the model and voice in Settings, from the waveform icon in the menu bar.

### Things to try

| Say | What you get |
|---|---|
| "How does a rocket engine work?" | A 3D model, built while it explains. Then try "make the nozzle red" |
| "Plan four days in Kyoto" | A map of the sights, and photos for each day |
| "What's the latest news about AI?" | The main points, with cards to open |
| "How do I download this page as a PDF?" | It circles each step, and you do the clicks |
| "Write a polite reply saying I'll be late" | The text, pasted where your cursor is. It never presses Send |
| "Remind me at 6 to call mum" | A reminder, with Undo |
| "Make a landing page for my coffee company on the Desktop" | A robot builds it in a new folder, using Claude Code on your own plan |
| "Research cars to buy in India and save a document on my Desktop" | A robot saves a Word document with its sources |
| "Clean up my desktop" | A robot shows its plan first. It never deletes, and has Undo |

## Safe by design

- **Risky actions need your click**, never just a spoken yes: quitting apps, closing tabs, merging code, moving
  files and running scripts.
- **It looks at your screen only when you ask something**, and after each step of a walkthrough. Snapshots are
  never saved on your Mac.
- **You can hide apps from it**, or switch snapshots off, in Settings. Password managers are hidden from the start.
- **Memory and conversations are files on your Mac.** To answer and to learn, it sends what you say to the AI service.

All the details: [what it sees, sends and remembers](docs/privacy.md).

## How it works

```
 Fiever.app (Swift)                               helper (TypeScript, run by Node)
 ┌──────────────────────────────┐   JSON lines   ┌─────────────────────────────────┐
 │ keys, microphone, speaker,   │ ─── stdin ───▶ │ Sarvam (hearing)                │
 │ screen, notch, Settings      │                │   ▶ GPT or Claude (thinking)    │
 │  ┌ drawing panel ─────────┐  │ ◀── stdout ─── │       ▶ Sarvam (speaking)       │
 │  │ web page with three.js │  │                │       ▶ drawing lines           │
 │  └────────────────────────┘  │                │       ▶ abilities and robots    │
 └──────────────────────────────┘                └─────────────────────────────────┘
```

The AI writes its words and its drawing in one reply. The helper separates them, and each part appears when the
voice reaches the sentence about it.

| Folder | What's in it | Start with |
|---|---|---|
| `app/Sources/Fiever` | Everything that touches the Mac | `AppController.swift` |
| `app/Sources/FieverCore` | The app's rules, with no hardware, so they can be tested | `TurnMachine.swift` |
| `helper/src` | Hearing, thinking, speaking, abilities and robots | `turn.ts` |
| `panel` | The page that draws | `src/pacer.ts` |
| `protocol` | Example messages and replies for the tests | `examples.json` |

More: [design](docs/design.md) · [things to try](docs/things-to-try.md) · [the pen](docs/canvas.md) ·
[speed](docs/speed.md)

## Work on it

```bash
scripts/check.sh
```

This runs every test.

- **Add a model:** `helper/src/models/catalog.ts`, and `ModelChoice` in `app/Sources/Fiever/SettingsView.swift`.
- **Add an ability:** start with `helper/src/abilities/index.ts`.
- **Update the 3D renderer:** build your checkout of openui-threejs, then run `scripts/update-renderer.sh <its folder>`. Don't edit
  `panel/vendor` by hand.
- **Something went wrong?** Look in `~/Library/Logs/Fiever/helper.log`. It never holds your keys, words or answers.
