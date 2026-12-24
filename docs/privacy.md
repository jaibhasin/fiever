# Privacy

What Fiever sees, what it sends and to whom, and what it keeps on your Mac.

## What it sees

- Fiever takes a snapshot as you finish each mark, and one when you let go of the keys.
  During a guided walkthrough it also looks once after each step. To place the circle, your Mac
  itself reads the screen for the button's words. That picture is never sent or saved. At no other time.
- Your question goes to OpenAI or Anthropic with at most five snapshots. They are never saved on your Mac.
- Fiever's own windows are left out too, except its widgets: drawings, the video and build cards. So you can ask
  about them. A short list of the open ones (a video's title, a repository's name, where they are) goes with each
  spoken question, also when snapshots are off, because Fiever opened them itself.
- Apps under **Never show these apps** in Settings are left out of every snapshot. Password managers
  are on that list from the start.
- The menu bar is never in a snapshot, because it names the app in front. While an app on that list
  is running, the Dock and notifications are left out too.
- To stop all snapshots, switch off **Let Fiever see my screen** in Settings > Screen.

## What it sends when it looks things up

- A web or news search sends the search words and your Mac's region, such as "IN", to Brave. Brave's
  results go to OpenAI or Anthropic with your question.
- A weather question sends the name of the place to [Open-Meteo](https://open-meteo.com), which needs no key.
- A question about places uses Apple Maps, inside the app. Your exact position goes only to Apple. The AI gets
  names, addresses, distances and minutes, which do show roughly where you are.
- Photos of sights come from Wikipedia, which gets only the sight's name.
- A video search goes to Brave. The video itself comes from YouTube, which then knows that it was played. Its
  cookies are gone when Fiever quits.
- Clicking a place opens Google Maps with the places you chose. Google then works out the way from where you are.
- Your city, if you saved one, the date and your region go to OpenAI or Anthropic with every question.
- The AI never sees the links. A page opens only when you click its card.
- Results are kept only in memory, and are gone when Fiever quits.

## Your keys

- Keys are kept in your Mac's Keychain. Each one goes only to its own service.
- Settings asks each service whether its key works, when you open Settings and when you add a key. Nothing
  else is sent, and it costs nothing.
- The first run checks a key the same way, before it saves it. A key that is refused is never saved.
- Pressing play beside a voice sends one ready-made sentence to Sarvam or Fish Audio, like a very short answer.

## What it remembers

- What Fiever learns about you and your work is kept in plain files on your Mac, in
  `~/Library/Application Support/Fiever/memory`, which you can read and correct. Settings > Memory shows the folder.
- To learn, it sends the conversation since it last learned to OpenAI (GPT-6 Luna) after 30 seconds of quiet,
  and writes down what it found. Switch off learning in Settings > Memory to stop that. "Remember …" and "forget …" still work.
- It leaves out anything that looks like a password, a code or a key.
- Your last 1,000 questions, with the words Fiever really spoke, are saved in
  `~/Library/Application Support/Fiever/conversations`, so the notch can show them. Only your Mac account can read that
  file, and it is never sent anywhere. **Clear** in the notch's home deletes it.
- Your last 100 answers in 3D are kept beside it, in `conversations/drawings`, so you can save them as clips: the
  drawing, the words and Fiever's own voice, about a quarter of a megabyte each. Your question, your voice, your
  screen and your red marks are not in there, and so never in a clip. **Clear** deletes these too.
- A clip is made on your Mac, with no upload. Fiever saves it to Downloads when you click, and never posts it.

## Counting how Fiever is used

Only if you say yes. A download asks once, when setup is over, and **Settings > General > Privacy** has the switch. Until you say yes,
nothing is counted or sent. When you switch it off, it stops at once. An app built from the code has nowhere to send counts, so it
never asks.

| When | What is sent |
|---|---|
| You open Fiever | That it was opened |
| You finish setting up | OpenAI or Anthropic, and whether Fiever may see your screen |
| It answers | Spoken, cards or 3D; about how long it took to start, in four steps; which AI model |
| It does more than talk | Which kind of feature, such as "web search" or "reminders, calendar and notes" |
| A service fails | Which one, and one of six kinds of problem, such as "limit" |

- Each count carries Fiever's version, your macOS version and a random number made on your Mac, so one busy person isn't mistaken
  for many. Switching it off deletes the number.
- **Never sent:** your words, the answers, your screen, names of files, apps, people or places, your keys, your email or your name.
- It goes to [PostHog](https://posthog.com) in the EU. As with any website, your internet address reaches PostHog with the request.
  Fiever asks it not to look up where that is, and the project is set not to keep it.
- The whole list is one file, `app/Sources/FieverCore/Usage.swift`. An event can hold only the choices written there, and a test goes
  through every one.

## When something goes wrong

- **Report a Problem…** in the menu opens a GitHub page with Fiever's version, the commit it was built from and your macOS
  version filled in, and shows you `helper.log`. Nothing is sent until you post it, and everyone can read what you post.
- That log holds times and error codes, never your words, your screen or a key.
- To remove everything Fiever keeps, see [Removing Fiever](download.md#removing-fiever).

## What subagents can do

- A coding subagent hands the task to [Claude Code](https://code.claude.com), signed in with your own plan. It works
  on a copy of your project, or in a new folder, never in the original.
- It may run terminal commands, use the network and install packages, as in a normal Claude Code session, so it can
  build and test. Its Bash sandbox is available but off, because it breaks ordinary tasks.
- Pushing, publishing, pull requests, `sudo`, `osascript` and reading key folders such as `~/.ssh` are blocked by a
  list of rules (`NEVER` in `helper/src/robots/coding.ts`). That list is a guard rail, not a wall: a command written
  in a roundabout way, such as through `bash -c`, can get past it. Give subagents only tasks you would give a helper
  sitting at your Mac.
- You merge a subagent's work yourself, from the dock. Nothing reaches your project until you do.

## How it keeps you in charge

- AppleScripts the AI writes are compiled and read back first. Scripts that run shell commands, press keys, click,
  run JavaScript or ask for a password are refused, and every other script waits for your click on a card.
- Terminal commands run by program name with their arguments, never as a shell line. A few read-only commands
  (`git status`, `df -h`, …) run at once; `sudo`, `rm` and shells never run; anything else waits for your click.
- The drawing panel can't load anything from the internet or navigate away from its own page.
- Gmail is read-only plus drafts. Fiever refuses any request that would send mail, even though Google's draft
  permission would allow it.
