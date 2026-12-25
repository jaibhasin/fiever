// Everything Fiever can ever count about how it is used. This file is the whole list of counts. The two
// things shared as words, the email and the chats, are apart from it (UsageEntry in UsageCount.swift).
//
//   what happens ──▶ UsageCounter ──▶ UsageCount ──▶ UsageReport ──▶ PostHog
//                    (what to count)  (only what     (only after the user said yes)
//                                      this list allows)
//
// A detail can hold only a word written here, yes or no, or a number rounded down to a step written
// here. UsageCount drops anything else. So words, names, files and keys can't get into a count by mistake.
//
// The same list is what the user reads under "See exactly what's shared", and the table in
// docs/privacy.md. UsageTests checks that they agree.
//
// To count something new: add it here, and the test prints the new table for docs/privacy.md. Then send
// it from UsageCounter, or with count() in AppController. Watching along and playing in 3D go here too:
// their tools in usageFeature(ofTool:), and anything else of theirs as a `feature` or a `reaction`.
//
// Keep words few and steps wide. Many small details together can point to one person.

import Foundation

public enum UsageEvent: String, CaseIterable, Sendable {
  case setUp = "finished setup"
  case opened = "opened"
  case day = "new day"
  case question = "asked something"
  case feature = "used a feature"
  case reaction = "used an answer"
  case task = "long task ended"
  case rating = "rated an answer"
  case failed = "a service failed"
  case broke = "something stopped"

  public var details: [UsageDetail] {
    switch self {
    case .setUp: [.company, .refusedKey, .sittings, .setupMinutes, .keysMinutes, .permissionsMinutes, .seesScreen]
    case .opened: []
    case .day:
      [
        .weeks, .slips, .model, .fast, .voice, .seesScreen, .learns, .webSearch, .chip, .memory, .displays,
      ]
    case .question:
      [
        .asked, .held, .sinceLast, .lastEnded, .ended, .kind, .moves, .parts, .heardAfter, .wordAfter, .drawingAfter,
        .doneAfter, .length, .model, .fast, .language, .lookups, .pictures, .read, .saved, .written,
      ]
    case .feature: [.feature, .went, .took]
    case .reaction: [.reaction, .kind]
    case .task: [.task, .taskEnded, .taskMinutes, .steps]
    case .rating: [.rating, .kind]
    case .failed: [.service, .problem]
    case .broke: [.broken]
    }
  }
}

/// What a detail may hold.
public enum UsageChoices: Equatable, Sendable {
  case words([String])
  case yesNo
  /// A number, rounded down to the nearest of these. The last one also stands for everything above it.
  case steps([Int])
}

/// One detail of a count, by its name in PostHog.
public enum UsageDetail: String, CaseIterable, Sendable {
  // finishing setup
  case company = "ai"
  case refusedKey = "refused_key"
  case sittings
  case setupMinutes = "setup_minutes"
  case keysMinutes = "keys_minutes"
  case permissionsMinutes = "permissions_minutes"
  // once a day
  case weeks
  case slips
  case voice
  case seesScreen = "sees_screen"
  case learns
  case webSearch = "web_search_key"
  case chip
  case memory = "memory_gb"
  case displays
  // a question and its answer
  case asked
  case held = "held_seconds"
  case sinceLast = "seconds_since_last"
  case lastEnded = "last_ended"
  case ended
  case kind
  case moves
  case parts
  case heardAfter = "heard_after"
  case wordAfter = "first_word_after"
  case drawingAfter = "first_drawing_after"
  case doneAfter = "done_after"
  case length = "spoken_seconds"
  case model
  case fast
  case language
  case lookups
  case pictures
  case read = "tokens_read"
  case saved = "tokens_read_from_cache"
  case written = "tokens_written"
  // the rest
  case feature
  case went
  case took = "took_seconds"
  case reaction = "did"
  case task
  case taskEnded = "task_ended"
  case taskMinutes = "task_minutes"
  case steps
  case rating
  case service
  case problem
  case broken = "what"

  private static let seconds = UsageChoices.steps([0, 1, 2, 3, 4, 6, 8, 12, 20, 30, 60])
  private static let minutes = UsageChoices.steps([0, 1, 2, 3, 5, 10, 20, 40])
  private static let tokens = UsageChoices.steps([0, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000])
  static let endings = ["answered", "cut off", "stopped before the first word", "nothing heard", "failed"]

  public var holds: UsageChoices { about.1 }

  /// The one place for each detail: what the user reads about it, and every value it can hold.
  private var about: (String, UsageChoices) {
    switch self {
    case .company: ("whose AI answers", .words(["OpenAI", "Anthropic"]))
    case .refusedKey: ("whether a key was refused, and which", .words(["none", "Sarvam", "OpenAI", "Anthropic", "several"]))
    case .sittings: ("how often the setup window was opened", .steps([1, 2, 3, 5]))
    case .setupMinutes: ("minutes for the whole setup", Self.minutes)
    case .keysMinutes: ("minutes on the page for keys", Self.minutes)
    case .permissionsMinutes: ("minutes on the page for permissions", Self.minutes)

    case .weeks: ("weeks since you began sharing", .steps([0, 1, 2, 4, 8, 13, 26, 52]))
    case .slips: ("taps of ⌃⌥ too short to be a question, on the day before", .steps([0, 1, 3, 10, 30]))
    case .voice:
      ("which kind of voice", .words(["Ishita", "Ishita in English and Hindi", "another Sarvam voice", "Fish Audio"]))
    case .seesScreen: ("whether Fiever may see the screen", .yesNo)
    case .learns: ("whether Fiever may remember things", .yesNo)
    case .webSearch: ("whether there is a key for web search", .yesNo)
    case .chip: ("the kind of Mac chip", .words(["M1", "M2", "M3", "M4", "M5", "other"]))
    case .memory: ("the Mac's memory in GB", .steps([8, 16, 24, 32, 64]))
    case .displays: ("the number of displays", .steps([1, 2]))

    case .asked: ("how it was asked", .words(["spoken", "typed or clicked"]))
    case .held: ("seconds the keys were held", .steps([0, 2, 5, 10, 20, 40]))
    case .sinceLast: ("seconds since the answer before it", .steps([0, 5, 15, 60, 300, 1800, 7200]))
    case .lastEnded: ("how the one before it ended", .words(["none"] + Self.endings))
    case .ended: ("how this one ended", .words(Self.endings))
    case .kind: ("the kind of answer", .words(["spoken", "marks on the screen", "cards or a sketch", "3D"]))
    case .moves: ("whether a 3D answer had moving parts", .yesNo)
    case .parts: ("the number of pieces in a drawing", .steps([1, 5, 10, 20, 40]))
    case .heardAfter: ("seconds until the words were understood", Self.seconds)
    case .wordAfter: ("seconds until the first spoken word", Self.seconds)
    case .drawingAfter: ("seconds until the first piece of a drawing", Self.seconds)
    case .doneAfter: ("seconds until it was over", .steps([0, 5, 10, 20, 40, 60, 120]))
    case .length: ("seconds it was listened to", .steps([0, 5, 10, 20, 40, 60, 120]))
    case .model: ("the AI model", .words(["gpt-6-luna", "gpt-6.2-sol", "gpt-6.3-astra", "claude-sonnet-5-5", "claude-opus-5-5", "claude-fable-5-2", "other"]))
    case .fast: ("whether it was set to Fast", .yesNo)
    case .language: ("the language", .words(["English", "Hindi", "Hindi and English", "other"]))
    case .lookups: ("how many things were looked up or done", .steps([0, 1, 2, 4]))
    case .pictures: ("how many pictures of the screen the AI got (never the pictures)", .steps([0, 1, 2, 4]))
    case .read: ("the AI's own measure of how much it read", Self.tokens)
    case .saved: ("how much of that it still knew, which costs less", Self.tokens)
    case .written: ("the same measure for what it wrote", Self.tokens)

    case .feature:
      (
        "the kind of feature",
        .words([
          "web search", "places and maps", "weather", "videos", "mail", "GitHub", "typing for you", "controlling apps",
          "scripts and commands", "reminders, calendar and notes", "guided steps", "subagents", "memory", "moving widgets",
          "the list in the notch", "a fresh start", "other",
        ])
      )
    case .went: ("how it went", .words(["worked", "found nothing", "not done", "failed"]))
    case .took: ("seconds it took", .steps([0, 1, 2, 4, 8]))
    case .reaction: ("what was done", .words(["opened a card", "turned the 3D", "saved a clip", "closed it within 5 seconds"]))
    case .task: ("the kind of task", .words(["guided steps", "coding", "research", "files"]))
    case .taskEnded: ("how the task ended", .words(["finished", "stopped", "failed"]))
    case .taskMinutes: ("minutes it took", Self.minutes)
    case .steps: ("how many guided steps", .steps([1, 3, 6, 10, 20]))
    case .rating: ("the button you picked", .words(["Bad", "Fine", "Good"]))
    // The same names as Service and Problem in helper/src/errors.ts.
    case .service: ("which service", .words(["Sarvam", "Fish Audio", "OpenAI", "Anthropic", "Brave", "Open-Meteo"]))
    case .problem: ("the kind of problem", .words(["missing_key", "bad_key", "limit", "refused", "flagged", "unavailable"]))
    case .broken: ("which part", .words(["Fiever", "its helper", "the microphone", "the speaker", "an answer that took too long"]))
    }
  }

  /// One line for the user. The words it can hold are listed; for numbers it says what they measure.
  public var plain: String {
    let (text, holds) = about
    if case .words(let words) = holds { return "\(text): \(words.joined(separator: ", "))" }
    return text
  }

  /// The same with every step of a number, for docs/privacy.md.
  public var exact: String {
    guard case .steps(let steps) = holds else { return plain }
    return "\(plain): \(steps.map(String.init).joined(separator: ", "))"
  }
}

/// What the user reads under "See exactly what's shared", one group for each part of using Fiever.
public struct UsageGroup: Identifiable, Sendable {
  public let title: String
  /// The whole group in one or two plain sentences.
  public let text: String
  /// An SF Symbol.
  public let symbol: String
  public let events: [UsageEvent]
  public var id: String { title }

  /// Every detail once, in order.
  public var details: [UsageDetail] {
    events.flatMap(\.details).reduce(into: []) { if !$0.contains($1) { $0.append($1) } }
  }

  public static let all = [
    UsageGroup(
      title: "Getting started", text: "How long setup took, and whether a key was refused.",
      symbol: "flag", events: [.setUp]),
    UsageGroup(
      title: "Days and settings", text: "The days Fiever is used, the main settings, and the kind of Mac.",
      symbol: "calendar", events: [.opened, .day]),
    UsageGroup(
      title: "Answers", text: "The kind of answer, how quickly it came, how it ended and how much work it was for the AI.",
      symbol: "bubble.left", events: [.question, .reaction]),
    UsageGroup(
      title: "Features", text: "Which kinds of features get used, and whether they worked.",
      symbol: "square.grid.2x2", events: [.feature, .task]),
    UsageGroup(
      title: "Ratings", text: "Now and then Fiever asks “How was that?”. Only the button and the kind of answer are shared.",
      symbol: "hand.thumbsup", events: [.rating]),
    UsageGroup(
      title: "Problems", text: "When a service or a part of Fiever stops working.",
      symbol: "wrench.adjustable", events: [.failed, .broke]),
  ]

  public static let chats =
    "What you ask and what Fiever answers. An answer can describe what was on your screen. Once Fiever opens your mail, calendar, reminders, GitHub or browser tabs, or runs a command, the rest of that conversation is left out. So is a sentence that looks like a password or a card number, though a filter can miss one."
  public static let email =
    "Only if you typed it in. It is kept with what you share, so the developer can see whose it is and write to you."
  public static let never = "Pictures of your screen, the sound of your voice, your files and your keys."
  public static let roughly =
    "Besides chats, Fiever shares only counts. Their numbers are rounded down to a few wide steps, and anything rare is called “other”."
  public static let always =
    "To PostHog, a service in the EU, where Fiever's developer reads it. Each part has Fiever's version, your macOS version, the time, and a random number made on this Mac so that the days add up. Switching this off stops it at once. What was already shared stays there until the developer deletes it."

  /// The same list for docs/privacy.md.
  public static var table: String {
    let rows = all.flatMap { group in
      group.events.flatMap { event in
        ["| **\(event.rawValue)** | \(event.details.isEmpty ? "nothing more" : "") |"]
          + event.details.map { "| `\($0.rawValue)` | \($0.exact) |" }
      }
    }
    return (["| Count and its details | What it holds |", "|---|---|"] + rows).joined(separator: "\n")
  }
}

/// The feature behind one of the AI's tools (helper/src/abilities). A tool nobody has added here yet
/// counts as "other", and those that only look after subagents aren't counted.
public func usageFeature(ofTool tool: String) -> String? {
  switch tool {
  case "search_web": "web search"
  case "find_places": "places and maps"
  case "get_weather": "weather"
  case "find_videos", "play_video": "videos"
  case "search_mail", "read_mail", "draft_mail": "mail"
  case "github_list", "github_read", "watch_builds": "GitHub"
  case "type_text": "typing for you"
  case "control_app", "browser_tabs": "controlling apps"
  case "run_script", "run_command": "scripts and commands"
  case "add_reminder", "add_event", "add_note", "read_calendar", "read_reminders": "reminders, calendar and notes"
  case "walkthrough_step": "guided steps"
  case "start_job": "subagents"
  case "remember": "memory"
  case "control_widgets": "moving widgets"
  case "check_jobs", "stop_job", "answer_subagent", "walkthrough_end": nil
  default: "other"
  }
}

/// "M4" from "Apple M4 Pro". Pro and Max are left out, because few people have each.
public func usageChip(_ name: String) -> String {
  name.split(separator: " ").first { $0.first == "M" && $0.dropFirst().allSatisfy(\.isNumber) && $0.count > 1 }.map(String.init) ?? "other"
}
