// How the eyes of the logo move in the notch while Fiever watches along. Everything follows from the time alone:
//
//   0 s         0.5 s        2 to 5 s apart            4 to 7 s apart     now and then
//   the loop ─▶ the eyes  ─▶ a glance somewhere else   a blink            a little wider: a picture was kept
//   draws       open
//
// Between two of these nothing moves, and next(after:) says when to draw again. So it can stay on for a whole
// film: most of the time there is nothing to draw at all. The moments look random, but they come from `seed`,
// so tests and films show the same ones every time.

import Foundation

public struct EyesFace: Equatable, Sendable {
  /// How much of the loop has been drawn, 0 to 1.
  public var loop: Double
  /// 1 is open, 0 is closed.
  public var lids: Double
  /// Where the eyes look, -1 to 1. Down is positive, as on the screen.
  public var x: Double
  public var y: Double
  /// 0 to 1.
  public var wide: Double
}

public struct EyesMotion: Equatable, Sendable {
  /// Seconds on any clock. The loop starts to draw then.
  public private(set) var began: Double
  public private(set) var areOpen = true
  private var changed: Double
  private var widened: Double?
  private let seed: UInt64
  /// Reduce Motion: no glances, no blinks, and the lids don't move. The view fades instead.
  public var isStill = false

  static let drawing = 0.5
  static let opening = 0.26
  static let closing = 0.18
  static let glance = 0.6
  static let blink = 0.24
  static let widening = 0.5
  static let betweenWidenings = 10.0
  static let frame = 1.0 / 30

  public init(began: Double, seed: UInt64) {
    (self.began, changed, self.seed) = (began, began, seed)
  }

  public mutating func open(_ open: Bool, at now: Double) {
    guard open != areOpen else { return }
    areOpen = open
    changed = now
  }

  /// A new picture was kept.
  public mutating func widen(at now: Double) {
    guard areOpen, now - (widened ?? began) >= Self.betweenWidenings else { return }
    widened = now
  }

  public func face(at now: Double) -> EyesFace {
    if isStill { return EyesFace(loop: 1, lids: areOpen ? 1 : 0, x: 0, y: Self.home.y, wide: 0) }
    let lidsMove = Self.ease((now - lidsStart) / (areOpen ? Self.opening : Self.closing))
    var lids = areOpen ? lidsMove : 1 - lidsMove
    if areOpen {
      let blinking = now - blinkStart(blinkNumber(at: now))
      if blinking >= 0, blinking < Self.blink {
        let shut = Self.blink / 3
        lids *= blinking < shut ? 1 - Self.ease(blinking / shut) : Self.ease((blinking - shut) / (Self.blink - shut))
      }
    }
    let number = glanceNumber(at: now)
    let (from, to) = (spot(number - 1), spot(number))
    // A soft spring that never swings past the spot.
    let pull = 14 * max(0, now - glanceStart(number))
    let way = 1 - (1 + pull) * exp(-pull)
    let wide = widened.map { now >= $0 && now < $0 + Self.widening ? sin(.pi * (now - $0) / Self.widening) : 0 } ?? 0
    return EyesFace(
      loop: Self.ease((now - began) / Self.drawing), lids: lids, x: from.x + (to.x - from.x) * way,
      y: from.y + (to.y - from.y) * way, wide: wide)
  }

  /// When the face looks different again. Nil: never, until something changes.
  public func next(after now: Double) -> Double? {
    guard !isStill else { return nil }
    let glance = glanceNumber(at: now), blink = blinkNumber(at: now)
    var spans = [(began, Self.drawing), (lidsStart, areOpen ? Self.opening : Self.closing), (glanceStart(glance), Self.glance)]
    var starts = [began, lidsStart, glanceStart(glance + 1)]
    if areOpen {
      spans.append((blinkStart(blink), Self.blink))
      starts.append(blinkStart(blink + 1))
    }
    if let widened {
      spans.append((widened, Self.widening))
      starts.append(widened)
    }
    if spans.contains(where: { now >= $0.0 && now < $0.0 + $0.1 }) { return now + Self.frame }
    return starts.filter { $0 > now }.min()
  }

  // ---- when and where ----

  /// The eyes open once the loop is nearly there.
  private var lidsStart: Double { areOpen ? max(changed, began + Self.drawing * 0.9) : changed }

  /// One glance in every 3.5 seconds, somewhere in its first 1.5. So they are 2 to 5 seconds apart. The last
  /// one that has begun, or 0 for none.
  private func glanceNumber(at now: Double) -> Int {
    let slot = Int(((now - began + 1.5) / 3.5).rounded(.down))
    return max(0, now >= glanceStart(slot) ? slot : slot - 1)
  }
  func glanceStart(_ number: Int) -> Double {
    number < 1 ? began - 100 : began + 3.5 * Double(number) - 1.5 + 1.5 * chance(number, 1)
  }

  /// The same with one in every 5.5 seconds: 4 to 7 seconds apart.
  private func blinkNumber(at now: Double) -> Int {
    let slot = Int(((now - began) / 5.5).rounded(.down))
    return max(0, now >= blinkStart(slot) ? slot : slot - 1)
  }
  func blinkStart(_ number: Int) -> Double {
    number < 1 ? began - 100 : began + 5.5 * Double(number) + 1.5 * chance(number, 2)
  }

  private static let home = (x: 0.0, y: 0.3)
  /// Mostly downwards, because that is where the screen is.
  private static let spots = [(-0.8, 0.3), (0.7, 0.6), (0.0, 0.9), (0.9, 0.0), (-0.5, 0.9), (0.2, -0.3), (-0.9, 0.5)].map { (x: $0.0, y: $0.1) }

  /// Never the same spot twice in a row: the next one is 2 to 4 places further.
  private func spot(_ number: Int) -> (x: Double, y: Double) {
    number < 1 ? Self.home : Self.spots[(3 * number + (chance(number, 3) < 0.5 ? 0 : 1)) % Self.spots.count]
  }

  /// 0 to 1, always the same for the same number (SplitMix64).
  private func chance(_ number: Int, _ kind: UInt64) -> Double {
    var z = seed &+ (UInt64(number) &* 4 &+ kind) &* 0x9E37_79B9_7F4A_7C15
    z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
    z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
    return Double((z ^ (z >> 31)) >> 11) / Double(1 << 53)
  }

  private static func ease(_ x: Double) -> Double {
    let x = min(1, max(0, x))
    return x * x * (3 - 2 * x)
  }
}
