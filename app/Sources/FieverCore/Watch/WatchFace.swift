// What the notch shows while Fiever watches along: the logo's eyes on the left, the Mac's sound on the right.
//
//        ╭────────▐█ notch █▌────────╮
//        │  (••)                ▍▌▍▎ │     looking and hearing
//        │  (••)                     │     looking, but not hearing: no bars at all
//        │  (––)                .... │     paused, such as at a password field: neither looking nor hearing
//        │  (––)                ▍▌▍▎ │     the screen can't be captured, but the sound still can
//        ╰───────────────────────────╯
//
// It has to be true at every moment, because this is how the user knows what Fiever takes in. Anything else the
// notch has to say comes first (isShown). The drawing is in Fiever/Watch/WatchingEyes.swift.

import Foundation

public struct WatchFace: Equatable, Sendable {
  public enum Bars: Equatable, Sendable { case moving, resting }

  public var eyesAreOpen: Bool
  /// Nil: Fiever doesn't hear anything, so nothing may suggest that it does.
  public var bars: Bars?

  public init(eyesAreOpen: Bool, bars: Bars?) {
    self.eyesAreOpen = eyesAreOpen
    self.bars = bars
  }

  /// `looks`: false while the screen can't be captured. `hears`: false when the user switched that off or when it
  /// fails.
  public static func pick(looks: Bool, hears: Bool) -> WatchFace {
    WatchFace(eyesAreOpen: looks, bars: hears ? .moving : nil)
  }

  /// Nothing is looked at or heard. `hears`: it will hear again afterwards.
  public static func paused(hears: Bool) -> WatchFace {
    WatchFace(eyesAreOpen: false, bars: hears ? .resting : nil)
  }

  /// On the pill with the Stop.
  public var label: String {
    if bars == .moving { return eyesAreOpen ? "Watching & listening" : "Only listening" }
    return eyesAreOpen ? "Watching" : "Paused"
  }

  /// For VoiceOver.
  public var spoken: String {
    if bars == .moving { return eyesAreOpen ? "Fiever is watching and listening" : "Fiever is listening, but can't see the screen" }
    return eyesAreOpen ? "Fiever is watching" : "Fiever has paused watching"
  }

  /// The eyes give way to everything else in the notch, and to a card that hangs from it.
  public static func isShown(
    state: AgentState, hasMessage: Bool, robotWaits: Bool, robotsWork: Bool, stage: NotchStage
  ) -> Bool {
    state == .idle && !hasMessage && !robotWaits && !robotsWork && stage == .hidden
  }
}

/// How loud the Mac's sound is, 0 to 1, for the bars. Only this number leaves the listener, a few times a second.
public struct WatchLevel: Sendable {
  static let perSecond = 15
  private var sum = 0.0
  private var count = 0
  private var last = 0.0

  public init() {}

  /// Nil: it isn't time for a new number, or it is still silent.
  public mutating func hear(_ samples: [Int16]) -> Double? {
    for sample in samples { sum += pow(Double(sample) / 32_768, 2) }
    count += samples.count
    guard count >= WatchCutter.rate / Self.perSecond else { return nil }
    let loudness = (sum / Double(count)).squareRoot()
    (sum, count) = (0, 0)
    // From -50 dB, which is as good as silent, to -12 dB, which is a loud voice.
    let level = loudness > Double(WatchCutter.quiet) ? min(1, max(0, (20 * log10(loudness) + 50) / 38)) : 0
    defer { last = level }
    return level == 0 && last == 0 ? nil : level
  }
}
