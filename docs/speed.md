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

Looking something up, measured once each on 19 December 2026 with GPT-6 Luna:

| Question | First words | First words about what it found |
|---|---|---|
| Weather | 1.6 s | 4.0 s |
| News | 2.1 s | 5.0 s |
| A four-day trip | 2.1 s | 6.7 s |

The snapshots were ready-made pictures, so the time the app needs to capture the screen isn't included.

GPT-6 Luna is the default model, and spoken answers use OpenAI's fast mode, which costs twice as much
(background robots and learning use the normal speed). GPT-6.2 Sol uses fast mode for spoken answers too. On 20 December 2026, the first words of an answer
with a drawing came about a fifth sooner with it. Plain answers took about the same time.
