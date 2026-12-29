# Fiever: design document

## 1. What this is and why

Fiever is a voice agent for the Mac. You hold **Ctrl+Option**, talk, and it gets things done while you
keep working. It sees your screen, answers aloud, draws live 3D explanations, works in your apps, and
hands longer tasks to background robots.

It is inspired by HeyClicky, but built from scratch. It is first of all a tool for its maker's own daily use.

### What you should be able to say

| You say | What happens |
|---|---|
| "Clean up my desktop" | A subagent sorts files into folders. It never deletes, and it can undo. |
| "Did that person reply to my email?" | It checks Gmail and tells you. |
| "Explain this" (paused YouTube video) | It sees the frame and your marks, then talks while building a 3D scene. |
| "Play this song" | It sends a command to the Spotify app. |
| "Fix this bug in my repo" | A subagent runs Claude Code or Codex on a separate copy and shows you the changes. |
| "Write a reply here" | It types into the text box you are in. |

### Goals

1. Hold, speak, release, and hear a useful answer quickly.
2. Speech and 3D drawing stay in sync, sentence by sentence.
3. Long tasks never block you, and their results never get lost.
4. It looks and feels like a well-made part of macOS.
5. GPT and Claude can be swapped in settings.

### Not in the first version

- Windows, Linux or iPhone
- User accounts, payments or a cloud server
- A Spotify plugin (macOS Automation covers it)
- Always listening, or a wake word

### What would make it a failure, even if it works

- Several agents talking to you. **Only the main agent ever speaks.**
- The voice describing one part while another is being drawn.
- It takes over your mouse.
- It sends, deletes, buys or pushes something without your click.
- The notch panel feels cluttered or technical.

---

## 2. How you talk to it

1. **Hold Ctrl+Option.** The notch glows silver and the microphone opens.
2. **Speak**, and optionally draw on the screen (section 4).
3. **Release.** The notch turns orange while it thinks.
4. **It answers.** The notch turns green while it speaks.

Details:

- Holding for under 0.3 seconds does nothing, so accidental presses are ignored.
- Holding the keys while it is speaking stops the voice and starts listening.
- Esc stops whatever the main agent is doing. Background subagents keep running.
- If you release without saying anything, it quietly returns to idle.

### Services

| Job | Service |
|---|---|
| Speech to text | Sarvam |
| Thinking | GPT by default, Claude as a setting |
| Text to speech | Sarvam, streaming (Fish Audio until 20 December 2026, now a second voice in Settings). The Mac's own voice takes over when it doesn't answer |
| Web search | Brave Search API |

Each kind of work has its own model setting: **main agent**, **background jobs** and **coding jobs**.
The main agent also writes the 3D scenes, so there is no separate 3D model.

---

## 3. The notch

### Glow colours

The glow is a soft, silvery wind that circles the notch.

| State | Colour | Motion |
|---|---|---|
| Listening | Grey silver | Circling wind |
| Thinking | Light orange silver | Circling wind |
| Speaking | Light green silver | Circling wind |
| A job finished | Pale blue silver | Slow pulse, one-line result for about 5 seconds |
| A subagent needs you | Lilac silver | Slow pulse, plus a trackpad tap |

- The main agent's state wins. Job pulses wait until it is idle.
- The trackpad tap is only felt with a finger on the trackpad, so the glow must be enough on its own.
- On a screen without a notch, a small black pill at the top centre plays the same role.
- **While it watches along** (since 28 December 2026), Fiever's logo sits left of the camera with eyes that look around, and
  four light blue bars on the right follow the Mac's sound. The island is narrower than while listening and its halo a
  quarter as strong, because it may stay for a whole film. Everything else the notch has to say comes first. What each
  part means: [watching.md](watching.md#how-you-see-that-it-is-on).

### Closed notch

Up to three tiny robot heads sit beside the notch, then "+2" for the rest. A subagent that needs you peeks out.

### Cards that hang from the notch (added 20 December 2026)

One black card grows out of the notch. `NotchStage` in FieverCore decides which one, in this order:

| Card | When | How long |
|---|---|---|
| Home | You point at the notch for a third of a second, or click it | Until the pointer leaves, or a click outside if you clicked |
| Subagent arrives | A subagent starts. It flies up, docks in a ring of light, says its name, job and place, then moves up into the notch | About 5 seconds. A click opens its row in the home |
| Subagent finished | A subagent finishes or hits a problem, once Fiever is quiet | 9 seconds, longer while the pointer is on it |
| Question | Fiever's answer ended with a question, or a subagent asks | **Until you reply** or press ✕ |

- A question goes only when a reply was really heard, clicked or typed. Pressing the keys by accident keeps it.
- With a subagent's question in the card, holding the keys answers that subagent. ✕ leaves only "Nova needs you".
- The home shows a greeting, the open question, the subagents, and the latest conversations: what you said and the words
  Fiever really spoke.
- While you talk, every card steps aside for the listening island.

### Saving a 3D answer as a clip (added 22 December 2026)

Nothing about sharing shows on the screen or on the 3D panel. It waits in the home:

- The first time you open the home after a new 3D answer, the trackpad taps once.
- That answer has a small picture of the model in **Recent**, with a download button beside it. One click saves the
  clip in Downloads. The answer opened, it shows the clip playing, with **Copy** and **Share**, and it can be dragged
  straight into a post.
- The clip is a square mp4 (1080 x 1080, 30 pictures a second). It opens on the finished model, then builds it up again
  as it did live, with Fiever's voice and with captions, because most people watch without sound.
- It is not a recording of the screen. The answer is played again on a hidden page with a pretend clock
  (`panel/src/clip`), so it takes seconds, drops no picture, and can't show anything private.

### The subagent list in the home

```
        ▐███████ notch ███████▌
   ┌──────────────────────────────────┐
   │ (o o)  Fix login bug           ˅ │
   │        Has a question            │
   │        Two bugs match. Which one │
   │        first?                    │
   │        [Login crash] [Slow load] │
   │        Type, or hold ⌃⌥ to speak │
   │ (x x)  Update README           › │
   │        Ran into an error         │
   │ (^ ^)  Check email             › │
   │        Finished                  │
   │ (• •)  Clean up desktop        › │
   │        Running, 18 of 54 files   │
   └──────────────────────────────────┘
```

- Each subagent looks like a cute robot. **Colour identifies the job. Face and text show its status.**
- The robot is an original design, not based on another company's mascot.
- Order: needs an answer, error, finished, running.
- Only one row is open at a time. You choose which.
- An open row has one or two short sentences and up to three choices. Longer results open in a larger panel.
- Job names are plain ("Fix login bug"), never "Subagent 3". Logs are not shown here.
- Opening it never takes over your typing.
- It is built natively in SwiftUI with Mac-style spring motion.
- It follows the system's Reduce Motion setting.

### The Settings window (redesigned 23 December 2026)

A sidebar with five panes: General, Voice, Screen, Memory and Accounts. It opens from the menu bar icon or the gear in
the notch's home, and by itself on the first run.

- **Nothing to save.** Every change counts at once.
- **One next step.** The card at the top says "Fiever is ready", or else the first thing in the way: a key, the microphone
  or Accessibility. `SetupStep` in FieverCore decides which.
- **Keys say whether they work.** A pasted key is checked with its service first, and a refused one never replaces a good
  one. The check is free (`helper/src/settings/keyCheck.ts`).
- **Voices are picked by ear.** Each has a play button.
- A choice that can't work yet, such as a Claude model without an Anthropic key, says so where it is made.

---

## 4. Seeing your screen and the red marker

- While you hold Ctrl+Option, **press and drag on the trackpad** to draw in glowing red.
- The trail fades after 2 to 3 seconds.
- **A snapshot is taken as you finish each mark**, so the AI still sees marks that have faded for you.
- One more snapshot is taken when you release the keys.
- While the keys are held, clicks only draw. The app underneath does not receive them, because macOS would
  treat Ctrl+click as a right-click.
- Only the display the cursor is on is captured.
- At most five snapshots are sent per message. If there are more marks, the latest are kept.
- It also notes the app in front and the active text box when you start speaking.
- Apps on a block list, such as a password manager, are left out of captures.
- "Watch this with me" makes it look once a second until you stop it. Which looks it keeps, and why: [watching.md](watching.md).

---

## 5. Speaking and drawing together

**One agent writes both the words and the drawing in a single reply.** This is a firm requirement.

```
Say("Fuel and oxygen meet in this chamber")
  chamber, injector       <- appear during this line
Say("The hot gas squeezes through the throat")
  nozzle, flow arrows     <- held until this line starts
```

### How it stays in sync

1. The model's reply streams in. Each `Say` owns the parts written after it, up to the next `Say`.
2. Each finished line goes to Fish Audio.
3. A **pacer** holds back a line's parts until that line's audio starts playing.
4. The parts appear spread across the length of that line.
5. The blue cursor glides to the newest part and points at it.
6. The model keeps writing later lines meanwhile, like a video buffering.
7. If the model falls behind, the voice pauses between sentences, never in the middle of one.
8. While a 3D model is still being planned, a short opening line is spoken first (`helper/src/opening.ts`). It is
   line 0, and no parts belong to it.

Sync is per sentence, so lines should be short: about 10 to 15 words, or 4 to 5 seconds.

### How a widget builds up (added 25 December 2026)

A widget comes in part by part, and nothing people are looking at may jump, get cut off or change shape by itself.

1. **Room first, then motion.** A widget's window is see-through, so its size can't be seen. It takes a new size at
   once, with its top left corner in place. Only then do things move, on the page (`panel/src/motion.ts`).
2. **A new part fades in and rises a little. What it pushes away slides along.** Nothing waits for a movement: a part
   is on the page the moment its sentence starts.
3. **Every card has its final width from the start.** The places of cards still to come are kept free
   (`panel/src/soon.ts`), and a window knows how many others will share the screen before it opens. A place whose card never
   came is given up when the answer ends.
4. **The old answer stays until the new one has something to show.** Then it fades out where it stood, as a picture
   (`OldDrawing.swift`), and the new one comes in where it belongs. It never travels across the screen.
   When the old answer had several widgets, the others fade away as soon as a new drawing is on its way.
5. **A window opens unseen** and shows itself once its page has drawn something, so there is never an empty one.
6. With Reduce Motion on, parts only fade.

To check it: `node dev/serve.mjs` in `panel`, then `node dev/buildup.mjs`. It plays saved answers on a pretend Mac
screen, looks at every part in every frame, and lists whatever jumped, popped up or was cut off.

### The renderer

It is the npm package `openui-threejs`, at the exact version in `panel/package.json`.
`scripts/update-renderer.sh` builds Fiever's copies from it: one for the panel, one without drawing code for the
helper, and the two lists of parts for the AI. To update it, change the version, run `npm install` in `panel`,
and run the script. It already accepts partly written scenes and fills in missing parts as they arrive. What has
to be added:

- a `Say` statement
- the pacer, which decides how much of the scene the renderer has been given so far
- the position on screen of each part, so the cursor can point at it
- a **new prompt** for this project (the existing one was written for a demo and is not a guide here)

### Asking about a part, and widgets to use (added 26 December 2026)

A tap on a part of a 3D answer lights it up and offers **Ask about the turbine**.

Things to use, such as a to-do list, a game or a calculator, are widgets of their own. The AI writes each one when it
is asked for, and Fiever keeps it with what is in it. How that works, and its limits, are in [widgets](widgets.md).

### What it shows, and when

OpenUI is the agent's **visual language for everything it shows**, not only 3D. It speaks the short version and shows
the rest.

| Moment | What appears | Components |
|---|---|---|
| Asking you something with several choices | A small form you can click, or answer by voice | Form, Select, Toggle, Slider, Input, Button |
| "How are my jobs going?" | A status board with one row per job | Card, Tag, Metric, Table |
| A job's full result | Summary, key numbers and a link to the changes | Card, Metric, Table, Button |
| News or web research | A few cards: headline, source, one line, Open button | Card, Text, Tag, Photo, Button |
| Comparing things | A table, or tabs | Table, Tabs |
| Planning a trip | One card per day, and a map with numbered stops | Card, Place, Map |
| Finding a place nearby | Walking and driving minutes, and a map | Place, Map |
| Playing a video | YouTube's player in its own floating panel | Video |
| Watching a build | A small live window that updates itself and costs no AI tokens | Live widget |
| How a physical thing works | A live 3D scene with labels and motion | Figure, shapes, Label, Flow, Arrow3D |
| How a process works | A hand-drawn sketch | Paper, Node, Arrow, Sketch |

Rules:

- A one-line answer is only spoken. A simple yes or no is asked aloud.
- It never reads a whole card aloud. It says what matters and lets you look.
- One panel at a time. A new one replaces the last, unless you pin it. Videos and live widgets have their own
  windows, so an answer never replaces them.
- Panels float above your work, can be moved, resized and closed by voice, and never take over your typing.
- 3D is used when it explains something, not as decoration.
- Cards get a Mac look: system font, soft translucent background, light and dark mode. The renderer's colours and fonts
  can be changed without rewriting it. The hand-drawn style stays for sketches.

**The notch list stays native.** The subagent list and its quick question cards are SwiftUI (section 3). When a subagent's result
or question is too big for the notch, "Show more" opens it as an OpenUI panel. Ready-made layouts filled in by code are
used there, so it costs no extra AI tokens.

---

## 6. Working in your apps

The main agent asks for a result. Our code tries the most reliable method first:

1. **macOS Automation:** commands the app offers, such as Spotify's "play"
2. **Plugin or API:** Gmail, GitHub
3. **Terminal command:** `gh`, `git`
4. **Pressing buttons** through Accessibility
5. **Showing you where to click** with a glowing ring

It never borrows your real mouse. Apps are simply opened, with no cursor show.

### Pressing buttons (main agent only)

- `look_at_app` lists the buttons and text boxes an app reports.
- `press` and `type_into` act on one item from that list.
- If the item cannot be found, it does not guess. It shows the ring, your click passes through to the real
  button, and it continues from there.
- Background subagents cannot use these tools.

### The blue cursor

A glowing blue cursor always means "the agent is here". It is deeper and brighter than the pale blue of the notch.

| Moment | Look |
|---|---|
| Moving | Steady glow with a faint trail |
| Pressing | Quick ripple |
| Waiting for your OK | Stops beside the button, slow pulse |
| Needs you to click | Becomes a glowing ring around the button |

### Typing text

| Situation | What happens |
|---|---|
| Cursor is in a text box | Writes there, with no preview |
| Text is selected | Replaces the selection |
| No text box, or you switched apps | Shows a card with a Copy button |

It never types into password fields, and never presses Enter or Send without approval.

---

## 7. Background subagents

### The job manager

Subagents never write into the main agent's conversation. They report to a **job manager**, which is ordinary
code, not AI.

```
You <-> Main agent <-> Job manager <-> Subagents
 ^                         |
 └──── notch panel ────────┘    saved on disk: status, messages, result, full log
```

**Starting a job:** the main agent sends a short brief with the goal, the relevant files or snapshot, what not to
touch, and what "done" means. It does not send the whole conversation.

**Reporting back:** only four message types exist.

| Message | Where it goes |
|---|---|
| Progress | Notch panel only |
| Question | Notch panel. Your answer goes straight back to that robot. |
| Done | Notch pulse and panel, then a one-line note to the main agent |
| Failed | Same as Done, with what went wrong |

### Rules that keep it reliable

- **No context explosion:** a result is at most about 150 words. Full logs stay on disk and are opened only when asked for.
- **Nothing dropped:** a message is saved before it is delivered, and stays unread until handled, even after a crash.
- **No silent failures:** a job that stops or goes quiet for too long is marked failed or stuck.
- **No mix-ups:** every job has an ID, and two jobs cannot change the same folder at once.
- **No false "done":** coding jobs must attach evidence such as test results, or say "finished, but not tested".
- **Limit:** three jobs run at once and the rest wait in line.

### Answering a subagent

- The question card is filled in by code from the subagent's question and options, so it uses no extra AI tokens.
- While a question is open in the panel, holding Ctrl+Option and speaking answers **that subagent**. Close it to talk to the
  main agent again.
- After you answer, the main agent gets a one-line note so it stays aware.
- If you are away, the subagent guesses when the choice is easy to undo and tells you what it assumed.
  It waits for anything risky.

### Types of job

- **Coding:** runs Claude Code or Codex on a separate copy of the repo. It never works on your open files directly.
- **Files:** moves files and keeps a list of every move so it can be undone. It never deletes. "Clean my desktop" leaves
  code repos alone unless you name them.
- **Research and services:** uses plugins and terminal commands.

---

## 8. Plugins

- Plugins use **MCP**, the common standard for connecting AI to services.
- First two: **Gmail** (search, read, draft) and **GitHub** (Actions, pull requests, issues).
- Spotify and other Mac apps use macOS Automation, not a plugin.
- If this is released publicly, Google must review any app that reads Gmail. For personal use that can wait.

### Abilities

Each thing the agent can look up or start is one **ability**: a small file that says what it does, when to use it, and how
to run it. Adding one does not change the rest. The first ones, in stage 3, are web search, nearby places (Apple's maps,
so no key), YouTube videos and watching GitHub Actions. They only read. Anything that sends, buys or changes something
waits for the approvals in section 10.

### Keeping the main agent light

With every question it sees the tools that are used most:

| Always there | What it does |
|---|---|
| `search_web`, `find_places` | Quick lookups that people wait for |
| Mac: `type_text`, `control_app`, `browser_tabs`, `run_script`, `run_command` | Typing, apps, websites, Spotify, volume, windows, browser tabs, scripts and commands |
| Walkthrough: `walkthrough_step`, `walkthrough_end` | Guiding you through a how-to on the screen |
| Subagents: `start_job`, `check_jobs`, `stop_job`, `answer_subagent` | Start, check, stop and answer background subagents |
| `open_tools` | Opens the groups below |

`open_tools` lists nine **groups** with one line each, and the agent opens the ones a request needs, with their tools
and rules (`helper/src/abilities/groups.ts`, since 23 December 2026):

| Group | What is in it |
|---|---|
| `weather` | The weather now and for the next 7 days |
| `planner` | Reminders, calendar and notes |
| `mail` | Search, read and draft in Gmail |
| `github` | Builds, pull requests and issues |
| `video` | Find and play YouTube videos |
| `widgets` | Close, move and resize Fiever's own drawings, video and build cards, and pause the video |
| `memory` | Remember something when you ask |
| `watch` | Watch the screen along with you, and look back at what was on ([watching.md](watching.md)) |
| `make_widget` | How to write a widget that can be used and kept. A guide, with no tools |

```
"did Priya reply?" ──▶ open_tools(["mail"]) ──▶ search_mail("from:priya") ──▶ the answer
```

Opening costs one more call to the AI, which the first spoken sentence can cover. A group comes with the question, with
no extra call, when something of it is going on (a watched build, an open widget), when the last answer used it, or when
the question is clearly about the weather.

A tool that is always there also says which group is better for a job, because the agent can't see the tools in it. So
"play Levels" goes to YouTube and not to Spotify, and "is my build passing?" opens `github` instead of running a command.

If an AI model refuses tools that are added behind the question, the request is sent again with them at the start
(`helper/src/models/openedTools.ts`). That answer works, but is not read from the cache.

The 3D guide is not in a group: a drawn answer already has the longest wait before its first word.

`search_web` is there for news and current facts. Every result it shows names its source.
It uses the **Brave Search API**, so search works the same whether GPT or Claude is the main agent. It sits behind one
small interface, so the provider can be swapped. It fetches few results and short extracts, because page text can cost
more in AI tokens than the search itself.

The drawing itself is written in the main reply, between the spoken lines, so speech and drawing still come from one
agent in one stream.

---

## 9. Memory

Plain files that you can read and edit:

```
USER.md     who you are, how you like things done
MEMORY.md   projects and facts: "main repo is readflow"
SOUL.md     the agent's personality and way of speaking
jobs/       what each subagent did, one file per job
```

- The first three are read every time, so they stay short. `jobs/` is searched only when needed.
- New facts are saved automatically. The notch shows "Remembered: ..." with Undo.
- Recent messages are kept in full, and older ones are shortened to a summary.
- They live in `~/Library/Application Support/Fiever/`, with a button in settings to open the folder.

---

## 10. Safety and privacy

**Always needs your click:** sending, deleting, buying, changing settings, pushing or merging code, and re-running
GitHub Actions. A spoken "yes" is not enough, because it can be misheard. These checks are in code, not only in the
AI's instructions.

**Allowed without asking:** reading, and anything that can be undone.

- Emails, web pages and screen contents are treated as information, never as instructions.
- Voice recordings and snapshots are deleted from the Mac after each reply. A snapshot given to a subagent is kept until that
  job ends.
- **Conversations are saved** on this Mac only: the last 1,000 questions and the lines really spoken, in one file only
  your Mac account can read. They never go to an AI from there, and logs still hold no words.
- Audio goes to Sarvam (your voice, and what the Mac plays while watching along), snapshots and text go to OpenAI or Anthropic, spoken lines go to Fish Audio,
  and search queries go to Brave.
- API keys are typed in Settings, checked with their service, and kept in the macOS Keychain. During development they can also come from the project's
  `.env` file, which Git ignores.
- Terminal commands that only read run freely. If it is unclear whether a command can be undone, it needs your click.

**macOS permissions:** Microphone, Screen Recording, Accessibility, and Automation for each app. Each is asked for when
first needed, with a plain explanation.

---

## 11. How it is built

### Approaches considered

| | Where the brain runs | Trade-off |
|---|---|---|
| A. All Swift | In the app | One program, but more to write, and no shared code with the renderer |
| **B. Swift app + local helper (chosen)** | A TypeScript program on the Mac | Good support for GPT, Claude and MCP, but two programs to keep in sync |
| C. Swift app + cloud server | Our server | Keys stay off users' Macs, but adds cost, accounts and another place data passes through |

**B was chosen.** It is the quickest route to something usable every day, and the brain can move to a server later.
Electron was dropped because the notch, marker and app control need native code anyway.

### The parts

```
┌─ Mac app (Swift) ──────────────┐        ┌─ Helper (TypeScript) ──────────┐
│ hotkey, microphone, playback   │        │ main agent loop                │
│ notch glow and subagent panel  │  JSON  │ GPT / Claude switch            │
│ marker, snapshots, blue cursor │ <────> │ Sarvam and Fish Audio          │
│ typing, pressing, Automation   │messages│ tools, guides, MCP plugins     │
│ approval checks, Keychain      │        │ job manager and subagents      │
│ ┌─ web view ────────────────┐  │        │ memory files                   │
│ │ three.js renderer + pacer │  │        └────────────────────────────────┘
│ └───────────────────────────┘  │
└────────────────────────────────┘
```

- The app starts the helper and restarts it if it crashes.
- They talk over a private pipe, not a network port, so other programs cannot connect.
- The message types are defined in one place and checked on both sides.
- The helper asks for risky actions, and **the app shows the approval**, so the AI side cannot skip it.
- The app passes Keychain keys to the helper at start. During development the helper can also read `.env`. Keys are never
  logged.
- It targets macOS 26 on Apple silicon, which is the Mac it is being built on.

### Code style

Code is commented for a beginner. Each file starts with what it does and where it fits, and tricky blocks explain the
idea behind them.

---

## 12. Build order

Each stage ends with something you can use.

| Stage | What you can do at the end |
|---|---|
| 0. Sync test | Watch a hand-written rocket engine script speak and draw in sync, using the Mac's built-in voice. Throwaway. |
| 1. Voice and notch | Hold, talk and get a spoken answer, with all three glow colours. Switch between GPT and Claude. |
| 2. Screen and marker | Circle something and ask about it. |
| 3. Speaking and drawing | Ask how something works and get a live 3D explanation. Cards and news panels also work. |
| 4. Simple actions | Type text, open and control apps through Automation, with approvals. |
| 5. Background subagents | Clean the desktop or fix a bug while you work. Subagent list in the notch. Clickable forms. |
| 6. Plugins and memory | Gmail, GitHub, and the memory files. |
| 7. Pressing buttons | The blue cursor presses buttons, with the ring as a fallback. |

Stage 7 is last because it is the least predictable, and nothing else depends on it.

**Decided on 19 December 2026:**

- Coding subagents use Claude Code with the maker's own plan. Codex can be added later.
- When a coding subagent is done, its main button merges into the current branch on the Mac. Nothing is pushed.
- Besides built-in actions, the AI may write a small Mac script. It is shown and needs a click every time.
- Built in from the start: Spotify, volume, opening things, Reminders, Notes, Calendar, browser tabs and windows.

### What will be tested

- **Automatically:** the pacer, job manager, approval rules, file undo and message format.
- **By hand, on this Mac:** glow, marker, voice, sync, and button pressing in the apps used most.

---

## 13. Risks and unknowns

| Risk | How we find out |
|---|---|
| GPT may write scenes too slowly. Past recordings took 13 to 35 seconds for a whole scene. | Measure time to first spoken line in stage 3, for both GPT and Claude. |
| Speech and drawing in one reply is untested with this renderer. | Stage 0, then stage 3. |
| Sarvam's speed has not been measured. Its docs list English and 22 Indian languages, with auto-detection. | Measure in stage 1. |
| Fish Audio's Hindi and Hinglish quality is unconfirmed. | Listen to it in stage 1. |
| The trackpad tap may not work while another app is in front. | Quick test in stage 5. The glow works without it. |
| Finding a Spotify song by name is untested. | Test in stage 4. Fallback: open Spotify's search. |
| Brave's speed, news photos and rules on storing results are unconfirmed. | Test and read its terms in stage 3, before building news cards. |
| The renderer has no chart component. | Use Metric and Table at first. Add a chart later if it is missed. |
| Some apps do not list their buttons. | Test real apps in stage 7. Fallback: the ring. |
| The AI can see a video frame but not hear the video. | Accepted for now. Transcripts could come later. |

## 14. Languages

English, Hindi and mixed Hindi-English, detected automatically. It replies in the language you used.
