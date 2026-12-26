// The little that has to be remembered between counts. It stays on this Mac, and is deleted when the
// user closes the email page without giving one.

import Foundation

/// How setup went. It is over before the email page comes, so this waits on the Mac until then:
/// an email sends it once, closing the page deletes it.
public struct UsageSetup: Codable, Equatable, Sendable {
  private var seconds: [Int: Double] = [:]
  private var refusals: Set<String> = []
  private var sittings = 0
  private var page: Int?
  private var since: Date?

  public init() {}

  /// This page is on the screen now. Also the first page of a new sitting.
  public mutating func opened(_ page: SetupPage, at now: Date = .now) {
    if self.page == nil { sittings += 1 }
    left(at: now)
    (self.page, since) = (page.rawValue, now)
  }

  /// The window closed, or Fiever quits.
  public mutating func left(at now: Date = .now) {
    if let page, let since { seconds[page, default: 0] += max(0, now.timeIntervalSince(since)) }
    (page, since) = (nil, nil)
  }

  public mutating func keyRefused(_ service: KeyService) { refusals.insert(service.usageName) }

  public func count(service: KeyService, seesScreen: Bool) -> UsageCount {
    func minutes(_ page: SetupPage) -> UsageValue { .number((seconds[page.rawValue] ?? 0) / 60) }
    return UsageCount(
      .setUp,
      [
        .company: .word(service.usageName), .seesScreen: .yes(seesScreen), .sittings: .number(Double(sittings)),
        .refusedKey: .word(refusals.count > 1 ? "several" : refusals.first ?? "none"),
        .setupMinutes: .number(seconds.values.reduce(0, +) / 60), .keysMinutes: minutes(.keys),
        .permissionsMinutes: minutes(.permissions),
      ])
  }
}

extension KeyService {
  /// The names the list uses for services.
  var usageName: String {
    switch self {
    case .sarvam: "Sarvam"
    case .openai: "OpenAI"
    case .anthropic: "Anthropic"
    case .brave: "Brave"
    case .fish: "Fish Audio"
    }
  }
}

/// Days and rhythms, once the user gave their email. Days are plain numbers, counted in the Mac's own time zone.
public struct UsageBook: Codable, Equatable, Sendable {
  private let firstDay: Int
  private var day: Int?
  private var slips = 0
  private var today: Set<String> = []
  private var answers = 0
  /// Fiever is running. Still true at the next launch if it didn't quit properly.
  public var isRunning = false

  private var ratingDay: Int?
  private var ratingKind: String?

  /// Between two "How was that?".
  static let daysBetweenRatings = 3
  /// Answers before the first one, which also never comes on the first day.
  static let answersBeforeRating = 8

  public init(day: Int) { firstDay = day }

  public static func day(_ time: Date = .now, in zone: TimeZone = .current) -> Int {
    Int(((time.timeIntervalSince1970 + Double(zone.secondsFromGMT(for: time))) / 86_400).rounded(.down))
  }

  /// Nil until the first count of a new day. Then how long it has been, and yesterday's slips.
  public mutating func newDay(_ now: Int) -> [UsageDetail: UsageValue]? {
    guard now != day else { return nil }
    defer { (day, slips, today) = (now, 0, []) }
    return [.weeks: .number(Double(max(0, now - firstDay) / 7)), .slips: .number(Double(slips))]
  }

  public mutating func slipped(_ times: Int) { slips += times }

  /// For things that would be counted all day long, such as opening the list in the notch.
  public mutating func isFirstToday(_ what: String) -> Bool { today.insert(what).inserted }

  public mutating func answered() { answers += 1 }

  /// Whether "How was that?" may come now: rarely, never on the first day, and never twice in a row for
  /// the same kind of answer. One that was ignored counts too, so it doesn't come back.
  public func mayAskRating(kind: String, day: Int) -> Bool {
    guard day > firstDay, answers >= Self.answersBeforeRating, kind != ratingKind else { return false }
    return ratingDay.map { day - $0 >= Self.daysBetweenRatings } ?? true
  }

  public mutating func askedRating(kind: String, day: Int) { (ratingKind, ratingDay) = (kind, day) }
}
