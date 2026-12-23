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

## Normal or fast

GPT-6 Luna at normal speed is the default. Settings > General > Speed switches spoken answers to the company's
fast mode: the same model, writing sooner, at twice the price. Background robots and learning always run at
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
