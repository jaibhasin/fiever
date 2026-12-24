// Everything Fiever can ever count about how it is used. This file is the whole list.
//
//   the user says "Sure" ──▶ UsageEvent ──▶ UsageReport.body ──▶ PostHog
//   "No thanks", or nothing ──▶ nothing is made and nothing is sent
//
// An event can hold only the fixed choices below, and yes or no. There is no place in it for text, so
// words, names, files or keys can't get in, even by mistake. UsageTests goes through every event there
// is and checks each value that would be sent.
//
// To count something new: add it here, add it to `explained`, which the user reads, and to
// docs/privacy.md.

import Foundation

public enum UsageEvent: Equatable, Sendable {
  /// Fiever was opened.
  case opened
  /// The first run is over. `ai`: whose key was added.
  case setUp(ai: UsageCompany, seesScreen: Bool)
  /// Fiever answered a question. `wait`: from letting go of the keys to the first word.
  case answered(UsageAnswer, wait: UsageWait, model: UsageModel)
  /// Something other than talking was used. Counted once for each question.
  case used(UsageFeature)
  /// A service failed.
  case failed(UsageService, UsageProblem)
}

public enum UsageCompany: String, CaseIterable, Sendable { case openai, anthropic }

/// How an answer came: only spoken, with cards or a sketch, or in 3D.
public enum UsageAnswer: String, CaseIterable, Sendable {
  case spoken, cards
  case threeD = "3d"
}

public enum UsageWait: String, CaseIterable, Sendable {
  case under2 = "under 2 seconds"
  case under4 = "2 to 4 seconds"
  case under8 = "4 to 8 seconds"
  case longer = "over 8 seconds"

  public init(seconds: Double) { self = seconds < 2 ? .under2 : seconds < 4 ? .under4 : seconds < 8 ? .under8 : .longer }
}

/// The models offered in Settings (ModelChoice in SettingsStore.swift).
public enum UsageModel: String, CaseIterable, Sendable {
  case luna = "gpt-6-luna"
  case sol = "gpt-6.2-sol"
  case astra = "gpt-6.3-astra"
  case sonnet = "claude-sonnet-5-5"
  case opus = "claude-opus-5-5"
  case fable = "claude-fable-5-2"
  case other

  public init(id: String) { self = Self(rawValue: id) ?? .other }
}

/// Features, in the words the user reads them in.
public enum UsageFeature: String, CaseIterable, Sendable {
  case search = "web search"
  case places = "places and maps"
  case weather
  case video = "videos"
  case mail
  case github = "GitHub"
  case typing = "typing for you"
  case apps = "controlling apps"
  case scripts = "scripts and commands"
  case planner = "reminders, calendar and notes"
  case walkthrough = "guided steps"
  case subagents
  case memory
  case widgets = "moving widgets"
  case clips = "saving a clip"

  /// The feature behind one of the AI's tools (helper/src/abilities). Nil for one we don't count.
  public init?(tool: String) {
    switch tool {
    case "search_web": self = .search
    case "find_places": self = .places
    case "get_weather": self = .weather
    case "find_videos", "play_video": self = .video
    case "search_mail", "read_mail", "draft_mail": self = .mail
    case "github_list", "github_read", "watch_builds": self = .github
    case "type_text": self = .typing
    case "control_app", "browser_tabs": self = .apps
    case "run_script", "run_command": self = .scripts
    case "add_reminder", "add_event", "add_note", "read_calendar", "read_reminders": self = .planner
    case "walkthrough_step": self = .walkthrough
    case "start_job": self = .subagents
    case "remember": self = .memory
    case "control_widgets": self = .widgets
    default: return nil
    }
  }
}

/// The same names as Service in helper/src/errors.ts.
public enum UsageService: String, CaseIterable, Sendable {
  case sarvam = "Sarvam"
  case fish = "Fish Audio"
  case openai = "OpenAI"
  case anthropic = "Anthropic"
  case brave = "Brave"
  case openMeteo = "Open-Meteo"
}

/// The same names as Problem in helper/src/errors.ts.
public enum UsageProblem: String, CaseIterable, Sendable {
  case missingKey = "missing_key"
  case badKey = "bad_key"
  case limit, refused, flagged, unavailable
}

extension UsageEvent {
  public var name: String {
    switch self {
    case .opened: "opened"
    case .setUp: "set up"
    case .answered: "answered"
    case .used: "used a feature"
    case .failed: "a service failed"
    }
  }

  var properties: [String: String] {
    switch self {
    case .opened: [:]
    case .setUp(let ai, let seesScreen): ["ai": ai.rawValue, "sees_screen": seesScreen ? "yes" : "no"]
    case .answered(let how, let wait, let model): ["answer": how.rawValue, "wait": wait.rawValue, "model": model.rawValue]
    case .used(let feature): ["feature": feature.rawValue]
    case .failed(let service, let problem): ["service": service.rawValue, "problem": problem.rawValue]
    }
  }

  /// What the user reads under "See exactly what's shared", one line for each kind of event above.
  public static let explained: [(title: String, text: String)] = [
    ("When you open Fiever", "That it was opened."),
    ("When you finish setting up", "Whether OpenAI or Anthropic answers, and whether Fiever may see your screen."),
    ("When it answers", "Whether the answer was spoken, had cards or was in 3D, about how long it took to start, and which AI model you chose."),
    ("When it does more than talk", "Which kind of feature: \(UsageFeature.allCases.map(\.rawValue).joined(separator: ", "))."),
    ("When a service fails", "Which one, and the kind of problem, such as “out of credit” or “can't be reached”."),
  ]
  public static let explainedAlways =
    "Each count carries Fiever's version, your macOS version and a random number made on this Mac, so one busy person isn't mistaken for many. The number says nothing about you, and it is deleted when you switch this off."
  public static let explainedNever =
    "Your words, the answers, your screen, names of files, apps, people or places, your keys, your email or your name."
}

/// One event as PostHog wants it (posthog.com/docs/api/capture).
public struct UsageReport: Sendable {
  /// The project's key and address, put in when the download is built. A build from the code has none.
  public let key: String
  public let host: URL
  public let version: String
  public let system: String

  public init?(info: [String: Any], version: String, system: String) {
    guard let key = info["FieverUsageKey"] as? String, key.hasPrefix("phc_") else { return nil }
    self.key = key
    host = URL(string: info["FieverUsageHost"] as? String ?? "").flatMap { $0.scheme == "https" ? $0 : nil }
      ?? URL(string: "https://eu.i.posthog.com")!
    self.version = version
    self.system = system
  }

  public var address: URL { host.appending(path: "i/v0/e/", directoryHint: .isDirectory) }

  public func body(_ event: UsageEvent, id: UUID, at time: Date = .now) -> Data {
    var properties: [String: Any] = event.properties
    properties["version"] = version
    properties["macos"] = system
    // No profile of a person, and no guess from the internet address where the Mac is.
    properties["$process_person_profile"] = false
    properties["$geoip_disable"] = true
    let all: [String: Any] = [
      "api_key": key, "event": event.name, "distinct_id": id.uuidString, "timestamp": time.formatted(.iso8601),
      "properties": properties,
    ]
    return try! JSONSerialization.data(withJSONObject: all, options: .sortedKeys)
  }
}

/// Turns what happens during a question into events, each feature once.
public struct UsageCounter: Sendable {
  private var asked: Date?
  private var answer = UsageAnswer.spoken
  private var counted: Set<UsageFeature> = []

  public init() {}

  /// The user let go of the keys, or typed or clicked an answer.
  public mutating func asked(at time: Date = .now) {
    asked = time
    answer = .spoken
    counted = []
  }

  /// Something the helper said, while an answer is on its way.
  public mutating func hear(_ message: HelperMessage) -> UsageEvent? {
    switch message {
    case .turnDrawing(_, _, let code):
      // Only which of our own components it is, never what it shows.
      if code.contains("= Figure(") { answer = .threeD } else if answer == .spoken { answer = .cards }
      return nil
    case .usage(let tool?, _, _):
      guard let feature = UsageFeature(tool: tool), counted.insert(feature).inserted else { return nil }
      return .used(feature)
    case .usage(nil, let service?, let problem?):
      guard let service = UsageService(rawValue: service), let problem = UsageProblem(rawValue: problem) else { return nil }
      return .failed(service, problem)
    default: return nil
    }
  }

  private var firstWord: Date?
  /// The first word is heard.
  public mutating func spoke(at time: Date = .now) { if firstWord == nil { firstWord = time } }

  /// The answer is over. Nil if there was none, such as after a slip of the keys.
  public mutating func finished(model: String) -> UsageEvent? {
    defer { (asked, firstWord) = (nil, nil) }
    guard let asked, let firstWord else { return nil }
    return .answered(answer, wait: UsageWait(seconds: firstWord.timeIntervalSince(asked)), model: UsageModel(id: model))
  }
}
