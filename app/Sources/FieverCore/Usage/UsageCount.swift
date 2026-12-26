// One count, and how it is sent.
//
//   UsageCount(.feature, [.feature: "web search", .took: 3.4])
//     ──▶ {"event": "used a feature", "properties": {"feature": "web search", "took_seconds": 2, …}}

import Foundation

/// What the app knows, before the list has looked at it.
public enum UsageValue: Equatable, Sendable, ExpressibleByStringLiteral, ExpressibleByBooleanLiteral, ExpressibleByFloatLiteral,
  ExpressibleByIntegerLiteral
{
  case word(String)
  case yes(Bool)
  case number(Double)

  public init(stringLiteral value: String) { self = .word(value) }
  public init(booleanLiteral value: Bool) { self = .yes(value) }
  public init(floatLiteral value: Double) { self = .number(value) }
  public init(integerLiteral value: Int) { self = .number(Double(value)) }
}

/// What is left of it: a word or a step from the list.
public enum UsageFact: Equatable, Hashable, Sendable {
  case word(String)
  case step(Int)
}

extension UsageChoices {
  /// The value as the list allows it. Nil for anything the list doesn't know.
  func allowed(_ value: UsageValue) -> UsageFact? {
    switch (self, value) {
    case (.words(let words), .word(let word)):
      words.contains(word) ? .word(word) : words.contains("other") ? .word("other") : nil
    case (.yesNo, .yes(let yes)): .word(yes ? "yes" : "no")
    case (.steps(let steps), .number(let number)): steps.last { Double($0) <= number }.map { .step($0) }
    default: nil
    }
  }
}

public struct UsageCount: Equatable, Sendable {
  public let event: UsageEvent
  public private(set) var facts: [UsageDetail: UsageFact] = [:]

  /// Details that don't belong to this event, and values that aren't in the list, are left out.
  public init(_ event: UsageEvent, _ values: [UsageDetail: UsageValue] = [:]) {
    self.event = event
    for (detail, value) in values where event.details.contains(detail) {
      facts[detail] = detail.holds.allowed(value)
    }
  }

  /// The kind of answer, if this was a question that was answered to its end.
  public var answeredKind: String? {
    guard event == .question, facts[.ended] == .word("answered"), case .word(let kind)? = facts[.kind] else { return nil }
    return kind
  }
}

/// One question and its answer, as words. The helper has already left out private ones (turn.ts, `share`).
public struct UsageChat: Equatable, Sendable {
  public let question: String
  public let reply: String
  public let model: String

  public init(question: String, reply: String, model: String) {
    (self.question, self.reply, self.model) = (question, reply, model)
  }
}

/// The email as typed, without spaces around it. Nil if it can't be one, such as "jai@" or "none".
public func cleanEmail(_ typed: String) -> String? {
  let email = typed.trimmingCharacters(in: .whitespacesAndNewlines)
  let looksRight = email.wholeMatch(of: /[^@\s]+@[^@\s.]+(\.[^@\s.]+)+/) != nil
  return looksRight && email.count <= 254 ? email : nil
}

/// Something waiting to be sent. There are three kinds:
///
///   count   "used a feature", with words and steps from the list only
///   chat    "chatted", with the question and the answer
///   email   "$set", PostHog's own name for "remember this about the person"
public struct UsageEntry: Sendable {
  enum What: Sendable {
    case count(UsageCount)
    case chat(UsageChat)
    case email(String)
  }
  let what: What
  let time: Date
  /// So one that is sent twice, after a bad connection, can be told from two.
  let id = UUID()

  /// Only the hour of a count is told. Which minute it was adds nothing.
  public init(_ count: UsageCount, at time: Date) {
    what = .count(count)
    self.time = Date(timeIntervalSince1970: (time.timeIntervalSince1970 / 3600).rounded(.down) * 3600)
  }

  /// A chat keeps its real time, or the questions of one hour couldn't be put in order.
  public init(_ chat: UsageChat, at time: Date) { (what, self.time) = (.chat(chat), time) }

  public init(email: String, at time: Date) { (what, self.time) = (.email(email), time) }

  public var isChat: Bool { if case .chat = what { true } else { false } }
  public var isEmail: Bool { if case .email = what { true } else { false } }

  var name: String {
    switch what {
    case .count(let count): count.event.rawValue
    case .chat: "chatted"
    case .email: "$set"
    }
  }

  var properties: [String: Any] {
    switch what {
    case .count(let count):
      Dictionary(
        uniqueKeysWithValues: count.facts.map { detail, fact in
          switch fact {
          case .word(let word): (detail.rawValue, word as Any)
          case .step(let step): (detail.rawValue, step as Any)
          }
        })
    case .chat(let chat): ["question": chat.question, "answer": chat.reply, "model": chat.model]
    case .email(let email): ["$set": ["email": email]]
    }
  }
}

/// Counts as PostHog wants them (posthog.com/docs/api/capture).
public struct UsageReport: Sendable {
  /// The project's key and address, put in when the download is built. See packaging/usage-key.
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

  public var address: URL { host.appending(path: "batch/", directoryHint: .isDirectory) }

  /// `id`: the random number made on this Mac. `isKnown`: the user gave an email, so PostHog may keep one
  /// page about them, where everything they shared comes together.
  public func body(_ entries: [UsageEntry], id: UUID, isKnown: Bool = false) -> Data {
    let batch = entries.map { entry in
      var properties = entry.properties
      properties["version"] = version
      properties["macos"] = system
      // Without an email, no page about the person. And never a guess from the internet address where the Mac is.
      properties["$process_person_profile"] = isKnown
      properties["$geoip_disable"] = true
      return [
        "event": entry.name, "distinct_id": id.uuidString, "uuid": entry.id.uuidString,
        "timestamp": entry.time.formatted(.iso8601), "properties": properties,
      ] as [String: Any]
    }
    return try! JSONSerialization.data(withJSONObject: ["api_key": key, "batch": batch], options: .sortedKeys)
  }
}
