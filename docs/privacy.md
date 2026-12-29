# Privacy

What Fiever sees, what it sends and to whom, and what it keeps on your Mac.

## What it sees

- Fiever takes a snapshot as you finish each mark, and one when you let go of the keys.
  During a guided walkthrough it also looks once after each step. To place the circle, your Mac
  itself reads the screen for the button's words. That picture is never sent or saved.
  While you watch something together it looks once a second, see below. At no other time.
- Your question goes to OpenAI or Anthropic with at most five snapshots. They are never saved on your Mac.
- Fiever's own windows are left out too, except its widgets: drawings, your own widgets, the video and build cards. So you can ask
  about them. A short list of the open ones (a video's title, a repository's name, where they are) goes with each
  spoken question, also when snapshots are off, because Fiever opened them itself.
- Widgets that Fiever wrote for you are files on your Mac, with what you put in them, in `~/Library/Application
  Support/Fiever/widgets/`. Using one sends nothing. With a spoken question, OpenAI or Anthropic gets the names of
  your widgets, and everything in those that are open or that you name, so that "add milk" can work. So don't keep
  a password in one. A deleted widget's file is removed after 7 days.
- A press on **Ask about** in a drawing, or on a button in a widget that asks Fiever, goes to OpenAI or Anthropic
  with the drawing or the widget, as words and with no snapshot. It is never saved.
- Apps under **Never show these apps** in Settings are left out of every snapshot. Password managers
  are on that list from the start.
- The menu bar is never in a snapshot, because it names the app in front. While an app on that list
  is running, the Dock and notifications are left out too.
- To stop all snapshots, switch off **Let Fiever see my screen** in Settings > Screen.

## While it watches along

- It starts only when you ask, such as "watch this with me". A pill under the notch says **Watching & listening · Stop**
  all the time, or what else is true: **Watching**, **Only listening** or **Paused**. While the home is open, it is in there.
- It then takes a screenshot of one display about once a second. Your Mac itself decides which few are worth keeping
  ([watching.md](watching.md)) and throws the rest away. The kept ones, at most 200, stay in memory: never on your disk
  and never in a log.
- No picture is sent until you ask something. Then the screen as it is now and at most three kept pictures go to OpenAI or
  Anthropic with your question, together with what was said in the last two minutes. If the question is about something earlier, the AI can ask for more: one picture, or a
  sheet of up to 12 small ones, and what was said then.
- Everything on that display can be in those pictures, not only the video. The apps under **Never show these apps**,
  Fiever's own windows and the menu bar are left out here too. Only a video that Fiever itself plays is left in.
- It also hears what your Mac plays. **This does leave your Mac while you watch**: every stretch with a voice in it goes to
  Sarvam, which turns it into text. Silence and music without words are dropped on your Mac. The text stays in memory.
- That is everything your Mac plays, not only the video. In a call it includes the other people, so ask them first, or
  switch it off. Your microphone, Fiever's own voice and the apps under **Never show these apps** are not heard.
- While you hold the keys to ask something, your Mac's sound is off, so your microphone hears you and not the video.
  Fiever writes down what the volume was before it changes it, so even a crash can't leave your Mac silent for longer than
  until Fiever starts again.
- The bars in the notch follow how loud your Mac is. That is one number, used at once and never kept or sent.
- To watch without sound, switch off **Also hear what my Mac plays** in Settings > Screen.
- It doesn't look or listen while you type in a password field, or while your Mac is locked or asleep.
- It stops when you click Stop or say so, when nothing has moved and nobody has talked for 10 minutes, after 5 hours, when you switch off **Let Fiever
  see my screen**, and when Fiever quits. All pictures and words are gone at that moment.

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
