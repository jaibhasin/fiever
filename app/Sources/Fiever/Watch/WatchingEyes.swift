// Fiever's logo in the notch while it watches along: a hand-drawn loop with two eyes that look around, and four
// small bars that follow the Mac's sound.
//
//   EyesMotion (FieverCore) ──▶ where the eyes are now ──▶ EyesMark, one drawing
//   WatchEar ──▶ one number, 15 times a second ──▶ WatchSound ──▶ WatchBars
//
// Both draw at most 30 times a second, and not at all while nothing moves, because they may be on for a whole
// film. The rest of the notch (GlowView) stands still meanwhile.

import FieverCore
import SwiftUI

/// The light blue of the bars and the halo. The other colours in the notch each mean something else.
let watchBlue = Color(red: 0.69, green: 0.85, blue: 0.98)

struct WatchingEyes: View {
  let motion: EyesMotion
  var size: CGFloat = 20

  var body: some View {
    TimelineView(EyesSchedule(motion: motion)) { timeline in
      EyesMark(face: motion.face(at: timeline.date.timeIntervalSinceReferenceDate), size: size)
    }
    // Only with Reduce Motion, where the lids change at once: a fade instead of a movement.
    .animation(motion.isStill ? .easeInOut(duration: 0.3) : nil, value: motion.areOpen)
  }
}

/// Draws when the eyes have moved, and sleeps in between.
private struct EyesSchedule: TimelineSchedule {
  let motion: EyesMotion

  func entries(from start: Date, mode: Mode) -> some Sequence<Date> {
    sequence(first: start) { date in
      motion.next(after: date.timeIntervalSinceReferenceDate).map { Date(timeIntervalSinceReferenceDate: $0) }
    }
  }
}

/// The logo at one moment. All its measures are in the logo's own units: 770 across.
struct EyesMark: View {
  let face: EyesFace
  let size: CGFloat

  var body: some View {
    ZStack {
      FieverLoop(drawn: face.loop).fill(.white)
      Group {
        eye(at: -78)
        eye(at: 130)
      }
      .opacity(min(1, max(0, (face.loop - 0.85) / 0.15)))  // not before the loop around them is there
    }
    .frame(width: size, height: size)
  }

  /// A closed eye is a short line, a little wider and lower than the open one.
  private func eye(at place: Double) -> some View {
    let unit: Double = size / FieverLoop.across
    let shut: Double = 1 - face.lids
    let grown: Double = 1 + 0.12 * face.wide
    let width: Double = 100 * grown * (1 + 0.35 * shut)
    let height: Double = max(190 * grown * face.lids, 42)
    let look: Double = 45 * face.lids
    let x: Double = place + FieverLoop.middle.x + look * face.x
    let y: Double = FieverLoop.middle.y - 14 + look * face.y + 20 * shut
    return Capsule().fill(.white).frame(width: width * unit, height: height * unit).offset(x: x * unit, y: y * unit)
  }
}

/// The loop of the logo's small version (app/Resources/MenuBarTemplate), as the pen drew it: it starts thin inside,
/// goes once around and ends thin on top. So it can draw itself again.
struct FieverLoop: Shape {
  static let across: CGFloat = 770
  /// What moves the logo's zero point to the middle of its box.
  static let middle = CGPoint(x: 26.8, y: 7.2)
  /// Where the pen went, and how wide the line is there.
  private static let pen: [(x: Double, y: Double, width: Double)] = [
    (-190, -183, 22), (-137, -231, 38), (-72, -263, 53), (0, -278, 66), (74, -272, 76), (146, -247, 84), (209, -203, 88),
    (259, -143, 88), (292, -70, 88), (305, 9, 88), (296, 91, 88), (266, 168, 88), (215, 236, 88), (147, 288, 88),
    (67, 321, 88), (-21, 332, 88), (-109, 319, 88), (-192, 283, 88), (-264, 225, 88), (-318, 149, 88), (-351, 61, 88),
    (-359, -34, 88), (-341, -129, 84), (-299, -218, 74), (-234, -292, 59), (-150, -348, 42), (-53, -380, 22),
  ]
  /// Each point of the line with its two edges, 8 for every step of the pen. A smooth curve through all of them.
  private static let line: [(left: CGPoint, right: CGPoint)] = {
    let end = Double(pen.count - 1)
    var line: [(left: CGPoint, right: CGPoint)] = []
    for time in stride(from: 0, through: end, by: 0.125) {
      let here = point(at: time)
      let ahead = point(at: min(time + 0.05, end))
      let behind = point(at: max(time - 0.05, 0))
      let wayX: Double = ahead.x - behind.x
      let wayY: Double = ahead.y - behind.y
      let half: Double = here.width / 2 / max(hypot(wayX, wayY), 0.001)
      let left = CGPoint(x: here.x - wayY * half, y: here.y + wayX * half)
      let right = CGPoint(x: here.x + wayY * half, y: here.y - wayX * half)
      line.append((left, right))
    }
    return line
  }()

  /// Between two places of the pen, on a curve that goes through all of them (Catmull-Rom).
  private static func point(at time: Double) -> (x: Double, y: Double, width: Double) {
    let i = min(Int(time), pen.count - 2)
    let t = time - Double(i)
    let (a, b, c, d) = (pen[max(i - 1, 0)], pen[i], pen[i + 1], pen[min(i + 2, pen.count - 1)])
    func between(_ a: Double, _ b: Double, _ c: Double, _ d: Double) -> Double {
      let first: Double = c - a
      let second: Double = 2 * a - 5 * b + 4 * c - d
      let third: Double = 3 * b - a - 3 * c + d
      return b + 0.5 * t * (first + t * (second + t * third))
    }
    return (between(a.x, b.x, c.x, d.x), between(a.y, b.y, c.y, d.y), between(a.width, b.width, c.width, d.width))
  }

  /// How far the pen has got, 0 to 1.
  var drawn: Double

  func path(in box: CGRect) -> Path {
    let count = Int((Double(Self.line.count) * min(1, max(0, drawn))).rounded())
    guard count > 1 else { return Path() }
    let unit = min(box.width, box.height) / Self.across
    func place(_ p: CGPoint) -> CGPoint {
      CGPoint(x: box.midX + (p.x + Self.middle.x) * unit, y: box.midY + (p.y + Self.middle.y) * unit)
    }
    /// Half a circle from one edge to the other, bulging forwards, so both ends are round.
    func roundEnd(from a: CGPoint, to b: CGPoint) -> [CGPoint] {
      let middle = CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
      let armX: Double = a.x - middle.x
      let armY: Double = a.y - middle.y
      return (1..<8).map { (step: Int) -> CGPoint in
        let turn: Double = -Double.pi * Double(step) / 8
        let x: Double = armX * cos(turn) - armY * sin(turn)
        let y: Double = armX * sin(turn) + armY * cos(turn)
        return CGPoint(x: middle.x + x, y: middle.y + y)
      }
    }
    let part = Self.line.prefix(count)
    let (start, end) = (part[0], part[count - 1])
    var outline = part.map(\.left)
    outline += roundEnd(from: end.left, to: end.right)
    outline += part.reversed().map(\.right)
    outline += roundEnd(from: start.right, to: start.left)
    var path = Path()
    path.addLines(outline.map(place))
    path.closeSubpath()
    return path
  }
}

/// The loudness of the Mac's sound, for the bars. Never stored: only the newest number is here.
@MainActor @Observable
final class WatchSound {
  /// There is sound, or there was a moment ago. Only this redraws the bars' view. The level is read while drawing.
  private(set) var isOn = false
  @ObservationIgnored private(set) var level = 0.0
  @ObservationIgnored private var lastLoud = ContinuousClock.now
  @ObservationIgnored private var fading: Task<Void, Never>?

  func heard(_ level: Double) {
    self.level = level
    guard level > 0 else { return }
    lastLoud = .now
    guard fading == nil else { return }
    isOn = true
    fading = Task { [weak self] in
      while let self, !Task.isCancelled {
        let left = .milliseconds(900) - self.lastLoud.duration(to: .now)
        if left <= .zero { return self.stop() }
        // The sound may also just stop coming, without a last quiet moment.
        if left < .milliseconds(600) { self.level = 0 }
        try? await Task.sleep(for: min(left, .milliseconds(300)))
      }
    }
  }

  func stop() {
    fading?.cancel()
    fading = nil
    level = 0
    if isOn { isOn = false }
  }
}

/// Four bars that follow the sound, and four dots when it is quiet.
struct WatchBars: View {
  let sound: WatchSound
  let bars: WatchFace.Bars
  @State private var meter = Meter()
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  private static let shape = [0.62, 1.0, 0.84, 0.5]
  private static let dot = 2.6

  var body: some View {
    let isMoving = bars == .moving && sound.isOn && !reduceMotion
    TimelineView(.animation(minimumInterval: 1.0 / 30, paused: !isMoving)) { timeline in
      let _ = meter.move(to: timeline.date, level: bars == .moving ? sound.level : 0)
      // Handed over as numbers: a ForEach that asked the meter itself would look unchanged to SwiftUI, and not redraw.
      let heights = (0..<4).map { isMoving ? height(of: $0) : Self.dot }
      HStack(spacing: 2.4) {
        ForEach(0..<4, id: \.self) { Capsule().fill(watchBlue).frame(width: Self.dot, height: heights[$0]) }
      }
      .frame(height: 16)
    }
    // With Reduce Motion the dots only brighten while there is sound.
    .opacity(bars == .resting ? 0.45 : sound.isOn || !reduceMotion ? 1 : 0.6)
    .animation(.easeInOut(duration: 0.3), value: bars)
    .animation(.easeInOut(duration: 0.3), value: sound.isOn)
  }

  /// Each bar has its own size and its own small sway, so they don't move as one.
  private func height(of bar: Int) -> Double {
    let number = Double(bar)
    let sway: Double = 0.72 + 0.28 * sin(meter.seconds * (6.5 + number * 1.1) + number * 1.9)
    return Self.dot + 11.4 * meter.level * Self.shape[bar] * sway
  }

  /// Rises fast and falls more slowly, as a level meter does.
  @MainActor
  private final class Meter {
    private var last: Date?
    private(set) var level = 0.0
    private(set) var seconds = 0.0

    func move(to now: Date, level target: Double) {
      guard last != nil else { return (last, level) = (now, target) }
      let step = min(max(now.timeIntervalSince(last ?? now), 0), 0.1)
      last = now
      seconds += step
      level += (target - level) * (1 - exp(-step / (target > level ? 0.05 : 0.17)))
    }
  }
}
