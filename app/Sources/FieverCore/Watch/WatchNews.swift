// What goes to the helper about watching along, with each question while it is on (turn.screen's `watch`).
//
// The TypeScript twin is `watch` in helper/src/protocol.ts.

import Foundation

/// One of the last things that were on, small.
public struct WatchedPicture: Codable, Equatable, Sendable {
  public var jpeg: Data
  /// When it was on, in seconds since watching began. The last few times, if it came back.
  public var times: [WatchTime]

  public init(jpeg: Data, times: [WatchTime]) {
    self.jpeg = jpeg
    self.times = times
  }
}

/// Whether the words come with it: `off` is the user's choice in Settings. `failed`: some of the last two
/// minutes couldn't be heard or turned into text, so words are missing.
public enum WatchHearing: String, Codable, Sendable {
  case on, off, failed
}

public struct WatchNews: Codable, Equatable, Sendable {
  /// How many pictures go with a question, besides the screen as it is now.
  public static let most = 3

  /// How long Fiever has been watching. "Now" on the clock that all the times are on.
  public var seconds: Double
  /// How many pictures can be looked back at.
  public var kept: Int
  /// Most of the screen has been pure black for a while: a player that hides its picture from
  /// screenshots, such as Netflix. Nil when it isn't.
  public var black: Bool?
  public var hears: WatchHearing
  /// Oldest first.
  public var recent: [WatchedPicture]
  /// What was said in the last two minutes, oldest first.
  public var said: [WatchedWords]

  public init(seconds: Double, kept: Int, black: Bool? = nil, hears: WatchHearing, recent: [WatchedPicture] = [], said: [WatchedWords] = []) {
    self.seconds = seconds
    self.kept = kept
    self.black = black
    self.hears = hears
    self.recent = recent
    self.said = said
  }
}
