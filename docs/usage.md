# Reading what people share

What to build in [PostHog](https://eu.posthog.com) once people share, and which question each picture answers. What is shared, and what
never is, is in [privacy.md](privacy.md#what-you-share-with-the-developer). The key goes into the app as
[download.md](download.md#what-people-share) says.

Three words PostHog uses: an **event** is one count, such as `asked something`. A **property** is one of its details, such as `kind`. An
**insight** is one chart. Several insights on a page are a **dashboard**: make one for each heading below, with **New dashboard**, then
**Add insight**.

## Reading chats

- **All of them:** Activity, event `chatted`. Add the columns `question`, `answer` and `model`.
- **One person's:** People, then their email. Their chats and counts are on one page. Someone who switched sharing on in Settings gave no
  email, so they have no page, only the random number in `distinct_id`.
- **Someone asks to be deleted:** open them under People and delete the person **with their events**.
- Private conversations never arrive, so `chatted` is always lower than `asked something`.

## 1. Do people stay?

| Question | Insight |
|---|---|
| How many people use Fiever each day and week? | Trends, `asked something`, **Unique users**, by day and by week |
| Who comes back after a week or a month? | Retention, `asked something` for both events, **First time**, by week |
| On how many days a week do they use it? | Stickiness, `asked something`, by day |
| How many questions a day does one person ask? | Trends, `asked something`, **Count per user**, median |
| Are they still here after months? | Trends, `new day`, unique users, broken down by `weeks` |

If people leave after the first day, look at dashboards 2 and 3 before building anything new.

## 2. Does setup work?

| Question | Insight |
|---|---|
| How long does it take? | Trends, `finished setup`, median of `setup_minutes`, `keys_minutes` and `permissions_minutes` |
| Whose keys get refused? | Trends, `finished setup`, broken down by `refused_key` |
| How many skip the screen permission? | Trends, `finished setup`, broken down by `sees_screen` |

These are only people who finished and gave an email. Nobody who gave up is in here, because nothing is sent before that. To
see how many gave up or said no, compare the number of `finished setup` with the number of downloads on the website.

## 3. Are the answers good?

| Question | Insight |
|---|---|
| What do people think of them? | Trends, `rated an answer`, broken down by `rating`, then by `kind` |
| How many are cut off, fail or hear nothing? | Trends, `asked something`, broken down by `ended`, as percentages |
| Do people ask again at once? | `asked something` where `last_ended` is `cut off` and `seconds_since_last` is 15 or less |
| Is a drawing in the way? | `used an answer` where `did` is `closed it within 5 seconds`, broken down by `kind` |
| Do people play with the 3D? | `used an answer`, broken down by `did` |
| Are the keys easy to press by accident? | `new day`, average of `slips` |

## 4. Is it quick?

All of these are Trends on `asked something`, with the **median** and the **90th percentile** (the slow tenth), in seconds.

| Part of the wait | Property |
|---|---|
| Understanding the words | `heard_after` |
| The first spoken word | `first_word_after` |
| The first piece of a drawing | `first_drawing_after` |

Break them down by `kind`, `model`, `fast` or `lookups` to see where the time goes, and by `version` to see whether a change helped.
Numbers are rounded down, so 2 means "2 to 3 seconds".

## 5. What should I build next?

| Question | Insight |
|---|---|
| Which features get used, and by how many people? | Trends, `used a feature`, unique users, broken down by `feature` |
| Which ones don't work? | `used a feature`, broken down by `went`, one line for each `feature` |
| Do subagents and guided steps get finished? | `long task ended`, broken down by `task`, then by `task_ended` |
| Which languages matter? | `asked something`, unique users, broken down by `language` |
| Which Macs and voices? | `new day`, unique users, broken down by `chip`, `memory_gb` or `voice` |

A feature that few people use may only be hard to find. Look at how many people used it once and never again before removing it.

## 6. What breaks, and what does it cost?

| Question | Insight |
|---|---|
| Which service fails, and why? | `a service failed`, broken down by `service`, then by `problem` |
| Does Fiever crash? | `something stopped`, broken down by `what`, then by `version` |
| What does one answer cost? | `asked something`, median of `tokens_read`, `tokens_read_from_cache` and `tokens_written`, broken down by `kind` |

`tokens_*` times the prices in [speed.md](speed.md) is what a plan without own keys would have to pay. Set an **alert** on `something
stopped`, so a bad version doesn't go unnoticed.

## Good to know

- **It is free for a long time.** PostHog's free plan has 1 million events a month, keeps them for a year and allows one project (read on
  posthog.com on December 24, 2026). One very active person makes about 1,000 events a month: 20 questions a day, each with one count for
  the question and one for about every second question's feature. Each shared chat is one more. So that is about 600 very active people.
- **Fewer requests, not fewer counts.** The app waits half a minute and sends what it has in one request. PostHog bills by event.
- **Small numbers mislead.** Under about 30 people, one of them can turn a chart around.
- **These are the people who said yes.** They may like Fiever more than the others do.
- **Only people with an email have a profile.** PostHog can't put the others in cohorts, and its Lifecycle insight leaves them out.
- **Watching along and playing in 3D** count here too once they are in: their tools show as `other` until they get a name in
  `usageFeature(ofTool:)`.
