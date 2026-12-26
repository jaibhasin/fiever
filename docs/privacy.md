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
  file, and it is never sent anywhere. If you [share chats](#what-you-share-with-the-developer), each one is sent as it
  happens, not from this file. **Clear** in the notch's home deletes it.
- Your last 100 answers in 3D are kept beside it, in `conversations/drawings`, so you can save them as clips: the
  drawing, the words and Fiever's own voice, about a quarter of a megabyte each. Your question, your voice, your
  screen and your red marks are not in there, and so never in a clip. **Clear** deletes these too.
- A clip is made on your Mac, with no upload. Fiever saves it to Downloads when you click, and never posts it.

## What you share with the developer

Fiever asks once for your email, when it is set up. **Continue** shares your email, your chats and how you use Fiever with its
developer, and the page says so. Closing the window instead shares nothing, and Fiever works the same. To stop sharing chats, switch
off **Share chats** in Settings > General. The counts go on, without your words, and have no switch. A build without a key in
`packaging/usage-key` has nowhere to send anything, so it never asks.

- **Your chats:** what you ask and what Fiever answers, with the AI model and the time. An answer can describe what was on your screen.
- **Your email:** only if you typed it in. It is kept with what you share, so the developer can see whose it is and write to you.
- **How you use it:** the counts in the table below.
- **Left out:** once Fiever opens your mail, calendar, reminders, GitHub or browser tabs, runs a command or a script, or reads what a
  subagent found, nothing more of that conversation is shared until a fresh start, which comes after 15 quiet minutes. They can hold
  other people's words. A sentence that looks like a password, a key or a card number is replaced before it is sent. That is a filter,
  and it can miss one.
- **Never:** pictures of your screen, the sound of your voice, your files and your keys.

| Counts | What is shared |
|---|---|
| Getting started | How long setup took, and whether a key was refused. |
| Days and settings | The days Fiever is used, the main settings, and the kind of Mac. |
| Answers | The kind of answer, how quickly it came, how it ended and how much work it was for the AI. |
| Features | Which kinds of features get used, and whether they worked. |
| Ratings | Now and then Fiever asks “How was that?”. Only the button and the kind of answer are shared. |
| Problems | When a service or a part of Fiever stops working. |

- **Setup comes before the email page,** so how long it took waits on your Mac. **Continue** sends it once. Closing the page deletes it.
- **"How was that?"** comes only if you gave your email: never on the first day, at most once every three days, and it goes away by itself.
- **Everything shared** has Fiever's version, your macOS version, and a random number made on your Mac, so the days add up. With an
  email, that number belongs to it. Counts tell only the hour.
- **The numbers in counts are rounded down** to a few wide steps, and anything rare is called "other".
- **It goes to** [PostHog](https://posthog.com) in the EU. As with any website, your internet address reaches PostHog with the request.
  Fiever asks it not to look up where that is, and the project is set not to keep it.
- **Switching off chats** works at once, also for a chat that is still waiting to be sent. What was already shared stays in PostHog until
  the developer deletes it. To ask for that, open an issue on GitHub, without your email in it.

The whole list, exactly as it is in `app/Sources/FieverCore/Usage/UsageList.swift`. No other count can be sent, and a test
checks that it is the same here:

<details>
<summary>Every count and every value</summary>

A number is rounded down to one of the steps in its line. The last step also stands for everything above it.

| Count and its details | What it holds |
|---|---|
| **finished setup** |  |
| `ai` | whose AI answers: OpenAI, Anthropic |
| `refused_key` | whether a key was refused, and which: none, Sarvam, OpenAI, Anthropic, several |
| `sittings` | how often the setup window was opened: 1, 2, 3, 5 |
| `setup_minutes` | minutes for the whole setup: 0, 1, 2, 3, 5, 10, 20, 40 |
| `keys_minutes` | minutes on the page for keys: 0, 1, 2, 3, 5, 10, 20, 40 |
| `permissions_minutes` | minutes on the page for permissions: 0, 1, 2, 3, 5, 10, 20, 40 |
| `sees_screen` | whether Fiever may see the screen |
| **opened** | nothing more |
| **new day** |  |
| `weeks` | weeks since you began sharing: 0, 1, 2, 4, 8, 13, 26, 52 |
| `slips` | taps of ⌃⌥ too short to be a question, on the day before: 0, 1, 3, 10, 30 |
| `model` | the AI model: gpt-6-luna, gpt-6.2-sol, gpt-6.3-astra, claude-sonnet-5-5, claude-opus-5-5, claude-fable-5-2, other |
| `fast` | whether it was set to Fast |
| `voice` | which kind of voice: Ishita, Ishita in English and Hindi, another Sarvam voice, Fish Audio |
| `sees_screen` | whether Fiever may see the screen |
| `learns` | whether Fiever may remember things |
| `web_search_key` | whether there is a key for web search |
| `chip` | the kind of Mac chip: M1, M2, M3, M4, M5, other |
| `memory_gb` | the Mac's memory in GB: 8, 16, 24, 32, 64 |
| `displays` | the number of displays: 1, 2 |
| **asked something** |  |
| `asked` | how it was asked: spoken, typed or clicked |
| `held_seconds` | seconds the keys were held: 0, 2, 5, 10, 20, 40 |
| `seconds_since_last` | seconds since the answer before it: 0, 5, 15, 60, 300, 1800, 7200 |
| `last_ended` | how the one before it ended: none, answered, cut off, stopped before the first word, nothing heard, failed |
| `ended` | how this one ended: answered, cut off, stopped before the first word, nothing heard, failed |
| `kind` | the kind of answer: spoken, marks on the screen, cards or a sketch, 3D |
| `moves` | whether a 3D answer had moving parts |
| `parts` | the number of pieces in a drawing: 1, 5, 10, 20, 40 |
| `heard_after` | seconds until the words were understood: 0, 1, 2, 3, 4, 6, 8, 12, 20, 30, 60 |
| `first_word_after` | seconds until the first spoken word: 0, 1, 2, 3, 4, 6, 8, 12, 20, 30, 60 |
| `first_drawing_after` | seconds until the first piece of a drawing: 0, 1, 2, 3, 4, 6, 8, 12, 20, 30, 60 |
| `done_after` | seconds until it was over: 0, 5, 10, 20, 40, 60, 120 |
| `spoken_seconds` | seconds it was listened to: 0, 5, 10, 20, 40, 60, 120 |
| `model` | the AI model: gpt-6-luna, gpt-6.2-sol, gpt-6.3-astra, claude-sonnet-5-5, claude-opus-5-5, claude-fable-5-2, other |
| `fast` | whether it was set to Fast |
| `language` | the language: English, Hindi, Hindi and English, other |
| `lookups` | how many things were looked up or done: 0, 1, 2, 4 |
| `pictures` | how many pictures of the screen the AI got (never the pictures): 0, 1, 2, 4 |
| `tokens_read` | the AI's own measure of how much it read: 0, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000 |
| `tokens_read_from_cache` | how much of that it still knew, which costs less: 0, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000 |
| `tokens_written` | the same measure for what it wrote: 0, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000 |
| **used an answer** |  |
| `did` | what was done: opened a card, turned the 3D, saved a clip, closed it within 5 seconds |
| `kind` | the kind of answer: spoken, marks on the screen, cards or a sketch, 3D |
| **used a feature** |  |
| `feature` | the kind of feature: web search, places and maps, weather, videos, mail, GitHub, typing for you, controlling apps, scripts and commands, reminders, calendar and notes, guided steps, subagents, memory, moving widgets, the list in the notch, a fresh start, other |
| `went` | how it went: worked, found nothing, not done, failed |
| `took_seconds` | seconds it took: 0, 1, 2, 4, 8 |
| **long task ended** |  |
| `task` | the kind of task: guided steps, coding, research, files |
| `task_ended` | how the task ended: finished, stopped, failed |
| `task_minutes` | minutes it took: 0, 1, 2, 3, 5, 10, 20, 40 |
| `steps` | how many guided steps: 1, 3, 6, 10, 20 |
| **rated an answer** |  |
| `rating` | the button you picked: Bad, Fine, Good |
| `kind` | the kind of answer: spoken, marks on the screen, cards or a sketch, 3D |
| **a service failed** |  |
| `service` | which service: Sarvam, Fish Audio, OpenAI, Anthropic, Brave, Open-Meteo |
| `problem` | the kind of problem: missing_key, bad_key, limit, refused, flagged, unavailable |
| **something stopped** |  |
| `what` | which part: Fiever, its helper, the microphone, the speaker, an answer that took too long |

</details>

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
