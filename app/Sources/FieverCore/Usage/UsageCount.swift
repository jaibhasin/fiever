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

/// A count waiting to be sent.
public struct UsageEntry: Sendable {
  let count: UsageCount
  /// The hour, and no closer: which minute someone asked something is nobody's business.
  let hour: Date
  /// So a count that is sent twice, after a bad connection, can be told from two counts.
  let id = UUID()

  public init(_ count: UsageCount, at time: Date) {
    self.count = count
    hour = Date(timeIntervalSince1970: (time.timeIntervalSince1970 / 3600).rounded(.down) * 3600)
  }
}

/// Counts as PostHog wants them (posthog.com/docs/api/capture).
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

  public var address: URL { host.appending(path: "batch/", directoryHint: .isDirectory) }

  /// `id`: the random number made on this Mac.
  public func body(_ entries: [UsageEntry], id: UUID) -> Data {
    let batch = entries.map { entry in
      var properties: [String: Any] = [:]
      for (detail, fact) in entry.count.facts {
        switch fact {
        case .word(let word): properties[detail.rawValue] = word
        case .step(let step): properties[detail.rawValue] = step
        }
      }
      properties["version"] = version
      properties["macos"] = system
      // No profile of a person, and no guess from the internet address where the Mac is.
      properties["$process_person_profile"] = false
      properties["$geoip_disable"] = true
      return [
        "event": entry.count.event.rawValue, "distinct_id": id.uuidString, "uuid": entry.id.uuidString,
        "timestamp": entry.hour.formatted(.iso8601), "properties": properties,
      ] as [String: Any]
    }
    return try! JSONSerialization.data(withJSONObject: ["api_key": key, "batch": batch], options: .sortedKeys)
  }
}
