// Cuts the sound of a video into stretches that can be turned into text one by one.
//
//   sound ──▶ hear() ──▶ silence: thrown away
//                   ──▶ a pause after a few seconds of sound: that stretch is done
//                   ──▶ no pause at all (music under the voices): cut at the quietest moment near 15 seconds
//   a question ──▶ cut(): whatever was heard until now, so the last words aren't missing
//
// Only loudness counts here. Whether anybody talks in a stretch is for WatchEar to find out.

import Foundation

public struct WatchCutter: Sendable {
  public struct Piece: Equatable, Sendable {
    public var time: WatchTime
    /// 16 kHz, one channel.
    public var samples: [Int16]
  }

  public static let rate = 16_000
  static let longest = 15.0
  static let enough = 4.0
  static let pause = 0.6
  /// After this much silence even one short word is a stretch of its own.
  static let longPause = 1.5
  /// Kept in front of the first sound, because words begin softly.
  static let runUp = 0.3
  static let shortest = 0.4
  /// About -50 dB. Below it nobody could follow the words either.
  static let quiet: Float = 0.003

  private static let step = rate / 10
  private static let stepSeconds = 0.1

  private var samples: [Int16] = []
  /// The loudness of every full step in `samples`.
  private var loudness: [Float] = []
  private var start = 0.0

  public init() {}

  private var length: Double { Double(samples.count) / Double(Self.rate) }

  /// `time`: when the first of these samples was played, in seconds since watching began.
  public mutating func hear(_ new: [Int16], at time: Double) -> [Piece] {
    var pieces: [Piece] = []
    // The sound stopped coming for a while, so what follows doesn't belong to what came before.
    if !samples.isEmpty, abs(time - (start + length)) > 1 {
      pieces += [cut()].compactMap(\.self)
      samples = []  // the end of an unfinished step, which would keep the old time
    }
    if samples.isEmpty { start = time }
    samples += new
    while (loudness.count + 1) * Self.step <= samples.count {
      let from = loudness.count * Self.step
      loudness.append(Self.loudness(of: samples[from..<from + Self.step]))
      if let piece = pieceIfDone() { pieces.append(piece) }
    }
    return pieces
  }

  /// Everything heard until now, or nil when it was silence.
  public mutating func cut() -> Piece? { take(loudness.count) }

  private mutating func pieceIfDone() -> Piece? {
    guard let first = loudness.firstIndex(where: { $0 > Self.quiet }) else {
      drop(loudness.count - Int(Self.runUp / Self.stepSeconds))
      return nil
    }
    let silence = Double(loudness.reversed().prefix { $0 <= Self.quiet }.count) * Self.stepSeconds
    let heard = Double(loudness.count - first) * Self.stepSeconds
    if silence >= Self.longPause || (silence >= Self.pause && heard >= Self.enough) { return take(loudness.count) }
    guard heard >= Self.longest else { return nil }
    let late = loudness.count - Int(5 / Self.stepSeconds)
    let quietest = loudness.indices[late...].min { loudness[$0] < loudness[$1] } ?? loudness.count - 1
    return take(quietest + 1)
  }

  private mutating func take(_ steps: Int) -> Piece? {
    let heard = loudness.prefix(steps)
    defer { drop(steps) }
    guard let first = heard.firstIndex(where: { $0 > Self.quiet }), let last = heard.lastIndex(where: { $0 > Self.quiet }),
      Double(last + 1 - first) * Self.stepSeconds >= Self.shortest
    else { return nil }
    let from = max(0, first - Int(Self.runUp / Self.stepSeconds))
    let to = min(steps, last + 1 + Int(Self.runUp / Self.stepSeconds))
    return Piece(
      time: WatchTime(from: start + Double(from) * Self.stepSeconds, to: start + Double(to) * Self.stepSeconds),
      samples: Array(samples[from * Self.step..<to * Self.step]))
  }

  private mutating func drop(_ steps: Int) {
    guard steps > 0 else { return }
    samples.removeFirst(steps * Self.step)
    loudness.removeFirst(steps)
    start += Double(steps) * Self.stepSeconds
  }

  private static func loudness(of samples: ArraySlice<Int16>) -> Float {
    (samples.reduce(Float(0)) { $0 + pow(Float($1) / 32_768, 2) } / Float(samples.count)).squareRoot()
  }
}
