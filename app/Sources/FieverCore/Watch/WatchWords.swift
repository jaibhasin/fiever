// What was said while Fiever watches along, with the time of each stretch. Like the pictures in
// WatchAlbum: in memory only, never logged, and gone the moment watching stops.

import Foundation

public struct WatchedWords: Codable, Equatable, Sendable {
  public var from: Double
  public var to: Double
  public var text: String

  public init(from: Double, to: Double, text: String) {
    self.from = from
    self.to = to
    self.text = text
  }
}

public struct WatchWords: Sendable {
  /// How far back the words go that come with every question.
  static let recent = 120.0
  /// The most letters that go to the AI at once: about an hour of talking.
  static let mostLetters = 60_000

  /// Oldest first, also when the text of a later stretch came back sooner.
  public private(set) var all: [WatchedWords] = []

  /// When the last stretch ended that nobody could turn into text.
  private var lastMissing: Double?

  public init() {}

  public mutating func add(_ text: String, at time: WatchTime) {
    let place = all.firstIndex { $0.from > time.from } ?? all.count
    all.insert(WatchedWords(from: time.from, to: time.to, text: text), at: place)
  }

  /// The words of this stretch will never come: it couldn't be heard, or not be turned into text.
  public mutating func miss(_ time: WatchTime) { lastMissing = max(lastMissing ?? 0, time.to) }

  /// Whether words are missing among those that come with a question now.
  public func areMissing(at now: Double) -> Bool { lastMissing.map { $0 >= now - Self.recent } ?? false }

  public func latest(at now: Double) -> [WatchedWords] { all.filter { $0.to >= now - Self.recent } }

  /// What was said between these times. When that is too much, the first part of it: the AI sees where it
  /// ends, and can ask for the rest.
  public func between(_ from: Double, _ to: Double) -> [WatchedWords] {
    var letters = 0
    return all.filter { $0.to >= from && $0.from <= to }.prefix {
      letters += $0.text.count
      return letters <= Self.mostLetters
    }.map(\.self)
  }
}
