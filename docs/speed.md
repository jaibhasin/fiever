# How fast it answers

The voice comes from Sarvam since 20 December 2026. Timed side by side that day with the same sentences,
its first sound came after about 0.2 s (0.3 s for Ishita, the default voice), against 0.5 to 1.2 s for the
free Fish Audio voice. With Amelia, three short
spoken questions to GPT-6 Luna were answered after 1.1 to 1.2 s, against 1.7 to 1.9 s with Fish Audio.

The times below are from before that change, so expect them to be about half a second shorter now.

Seconds from letting go of the keys to the first sound from Fish Audio. Middle value of 5 spoken
questions each, on 18 December 2026, with GPT-6 Luna and the free Fish Audio voice.

| Snapshots sent | First sound |
|---|---|
| None | 1.9 s |
| One | 2.4 s |
| Five (four marks) | 4.5 s |

An answer with a drawing takes longer, because the AI plans the model first. In three tries on
19 December 2026, the voice started after 4.0, 5.8 and 11.0 s, and then never paused between sentences.
The wait varies a lot, and most likely not because of Fiever: the same question about a snapshot took
12.0 s in one test and 2.6 s in the next.

## The opening line

Since 22 December 2026 a 3D answer starts with an opening line. While the AI plans the model, a second,
small request writes one sentence that sets the scene, such as "Picture a jet engine sliced open from front
to back." It is spoken first, and the answer follows. If the answer is ready sooner, the opening is dropped.
The planning itself takes as long as before, so after a slow start there can still be a pause between the
opening and the answer. The notch shows "Thinking" during that pause.

This hasn't been timed with the real AI yet, so there are no numbers here. To measure it, with and without
the opening on the same four questions (it needs the keys in `.env` and costs a cent or two):

```
cd helper && node dev/try-start.ts --save=/tmp/fiever-start
```

## Looking things up

Looking something up, measured once each on 19 December 2026 with GPT-6 Luna:

| Question | First words | First words about what it found |
|---|---|---|
| Weather | 1.6 s | 4.0 s |
| News | 2.1 s | 5.0 s |
| A four-day trip | 2.1 s | 6.7 s |

The snapshots were ready-made pictures, so the time the app needs to capture the screen isn't included.

## What is sent with every question

Counted on 23 December 2026 with OpenAI's public tokenizer (o200k), so the real numbers can differ a little.
Snapshots, memory and the conversation come on top, the same before and after.

| | All tools every time | Tools on demand |
|---|---|---|
| Tools with a plain question | 29 | 14 |
| Tokens for a plain or 3D question | 14,960 | 11,560 |
| Tokens for "open Notion", all calls together | 29,930 in 2 calls | 23,130 in 2 calls |
| Tokens for "do I need an umbrella?", all calls | 29,970 in 2 calls | 23,390 in 2 calls |
| Tokens for "is my build passing?", all calls | 29,970 in 2 calls | 35,860 in 3 calls |
| Tokens for a mail and a calendar event, all calls | 45,090 in 3 calls | 52,320 in 4 calls |

So a question that opens a group sends more than before, because it takes one more call. Most of it is the start of the
request again, which the AI company can read back from its cache for a tenth of the price.

About 490 of these tokens are Fiever's character, which is in the prompt because every answer needs it. How to use a
tool well is with the tool, so that detail costs nothing until the tool is opened.

- **Mail, calendar, GitHub, video, weather, widget and memory tools** are opened when a request needs them (`helper/src/abilities/groups.ts`). That is one more call to the AI.
- **The start of a request never changes:** the same tools and the same prompt every time. Tools that are opened go
  behind the question. So the AI companies can read the start back from their cache, sooner and for a tenth of the price.
- **GPT gets the prompt as its first message, with a mark at its end.** By OpenAI's description of its cache, the
  prompt was not reused from one question to the next before that, and GPT-6.2 and later charged it in full each time.

The wait for the first words, the share that comes from the cache and the choice of tools haven't been measured with a
real AI yet. To compare them with the version before (it needs the key in `.env` and costs a few cents):

```
cd helper && node dev/try-tools.ts
```

## Normal or fast

GPT-6 Luna at normal speed is the default. Settings > General > Speed switches spoken answers to the company's
fast mode: the same model, writing sooner, at twice the price. Background subagents and learning always run at
normal speed. Prices are in US dollars per million tokens (input / output), from OpenAI's and Anthropic's own
pages on 23 December 2026:

| Model | Normal | Fast |
|---|---|---|
| GPT-6 Luna | $0.10 / $0.50 | $0.20 / $1 |
| GPT-6.2 Sol | $2 / $10 | $4 / $20 |
| GPT-6.3 Astra | $8 / $40 | $16 / $80 |
| Claude Sonnet 5.5 | $2 / $10 | no fast mode |
| Claude Opus 5.5 | $4 / $20 | $8 / $40 |
| Claude Fable 5.2 | $8 / $40 | $16 / $80 |

OpenAI charges more for very long requests, at either speed. Claude's fast mode needs an Anthropic account that
is past the Evaluation tier. If a company refuses fast mode, that answer comes at normal speed instead.

What it gains, measured with GPT-6 Luna on 20 December 2026: the first words of an answer with a drawing came
about a fifth sooner, and plain answers took about the same time. For Claude, Anthropic says that fast mode
speeds up the writing, not the wait for the first word.
