// The notch while Fiever works: a black island that grows out of the notch, with a soft halo of
// light blooming underneath it.
//
//          halo (blurred, slowly turning colours)
//        ╭──────────────▐█ notch █▌──────────────╮
//        │  ● orb                     ▍▍▌▍▌ bars │   top row: beside the camera, never under it
//                                                   (while thinking, two soft sparks instead)
//        │            Thinking…                  │   text row: below the notch
//        ╰───────────────────────────────────────╯
//
// Listening is silver and its bars follow the microphone. Thinking is gold, two sparks breathe, and the
// word shimmers. Speaking is orange and the bars move like a voice. Lilac (a robot needs you), green
// (done) and red (failed) belong to the robots, so Fiever's own states never use them. A message from the app (an error,
// say) takes the text row. Everything grows and shrinks with springs, so a new state never jumps.
//
// While Fiever watches along and has nothing to say, its logo looks around on the left and four small bars follow the
// Mac's sound on the right (Watch/WatchingEyes.swift). That may last for hours, so everything here stands still then.

import FieverCore
import SwiftUI

/// How one state looks.
private struct Look: Equatable {
  /// The halo's colours, which turn around the island. The first is also the orb's.
  let colors: [Color]
  /// Seconds for one turn of the halo's colours.
  let turn: Double
  let word: String?
  /// How bright the halo is. A robot at work glows only faintly, because it may run for minutes.
  var glow: Double = 1

  static func of(_ state: AgentState) -> Look? {
    switch state {
    case .listening:
      Look(colors: [rgb(0xE8ECF2), rgb(0x9FB4CC), rgb(0xF6F8FB), rgb(0xB8C4D4)], turn: 6, word: "Listening")
    case .thinking:
      Look(colors: [rgb(0xFFD27A), rgb(0xF5B54A), rgb(0xFFE9B8), rgb(0xE9C46A)], turn: 2.6, word: "Thinking")
    case .speaking:
      Look(colors: [rgb(0xFFA45C), rgb(0xFF8A3D), rgb(0xFFC896), rgb(0xFF9F6E)], turn: 4, word: nil)
    case .idle: nil
    }
  }
}

private func rgb(_ hex: UInt32) -> Color {
  Color(
    red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
}

/// Remembers where the animation is between frames: the halo's angle and a smoothed voice level.
@MainActor
private final class Motion {
  private var last: Date?
  private(set) var angle = 0.0
  private(set) var level = 0.0
  private(set) var seconds = 0.0

  func move(to now: Date, turn: Double, level target: Double) {
    let step = min(now.timeIntervalSince(last ?? now), 1.0 / 20)  // after a pause, one frame only
    last = now
    seconds += step
    angle += step / turn * 360
    // Rises fast and falls a little slower, as a level meter does.
    let ease = 1 - exp(-step / (target > level ? 0.05 : 0.16))
    level += (target - level) * ease
  }
}

struct GlowView: View {
  let controller: AppController
  let layout: NotchLayout

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var motion = Motion()

  /// Room beside the camera for the orb and the bars.
  private static let side: CGFloat = 78
  /// The same for Fiever's eyes while it watches along. Less, because they stay for a whole film.
  private static let eyesSide: CGFloat = 44
  /// The text row below the notch.
  private static let textRow: CGFloat = 28

  /// A robot that needs the user, while Fiever itself is quiet.
  private var waiting: JobView? { controller.shownState == .idle ? controller.waitingRobot : nil }
  /// Robots at work while Fiever itself is quiet and nothing else is shown: the island shows them.
  private var busy: [JobView] {
    controller.shownState == .idle && controller.waitingRobot == nil && controller.message == nil ? controller.busyRobots : []
  }
  /// Fiever's eyes, while it watches along and nothing else needs the notch.
  private var face: WatchFace? { controller.showsEyes ? controller.watchFace : nil }
  private var look: Look? {
    if face != nil { return Look(colors: [watchBlue, rgb(0x8FC4EE), rgb(0xCFE9FC), rgb(0x8FC4EE)], turn: 60, word: nil, glow: 0.25) }
    if let first = busy.first {
      let palette = RobotPalette.of(first.color)
      return Look(colors: [palette.deep, palette.light, palette.deep, palette.light], turn: 8, word: nil, glow: 0.35)
    }
    if let waiting {
      let lilac = RobotPalette.lilac
      return Look(colors: [lilac, RobotPalette.of(waiting.color).deep, rgb(0xE5D4FF), lilac], turn: 3, word: "\(waiting.robot) needs you")
    }
    return Look.of(controller.shownState)
  }
  private var text: String? { controller.message ?? look?.word }
  private var isOpen: Bool { look != nil || controller.message != nil }
  /// Fiever thinking, with nothing else to show: the sparks take the place of the orb and the bars.
  private var thinking: Bool { controller.shownState == .thinking && waiting == nil }

  private var islandSize: CGSize {
    guard isOpen else { return layout.size }
    if let face { return Self.eyesSize(layout, hasBars: face.bars != nil) }
    let width = layout.size.width + Self.side * 2 + (controller.message != nil ? 60 : 0)
    return CGSize(width: width, height: layout.size.height + (text == nil ? 4 : Self.textRow))
  }

  /// Beside a real notch on both sides. A screen without one needs no gap in the middle, so it is much smaller, and
  /// without bars it closes around the eyes.
  static func eyesSize(_ layout: NotchLayout, hasBars: Bool) -> CGSize {
    CGSize(width: layout.hasNotch ? layout.size.width + eyesSide * 2 : hasBars ? 112 : 48, height: layout.size.height + 4)
  }

  var body: some View {
    TimelineView(.animation(minimumInterval: 1.0 / 60, paused: !layout.isShowing || face != nil)) { timeline in
      let _ = motion.move(
        to: timeline.date, turn: reduceMotion ? 60 : (look?.turn ?? 4),
        level: controller.shownState == .listening ? Double(controller.micLevel) : voiceLevel(timeline.date))
      ZStack(alignment: .top) {
        halo
        island
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }
    .animation(.spring(response: 0.42, dampingFraction: 0.78), value: controller.shownState)
    .animation(.spring(response: 0.42, dampingFraction: 0.82), value: controller.message)
    .animation(.spring(response: 0.42, dampingFraction: 0.82), value: controller.waitingRobot)
    .animation(.spring(response: 0.42, dampingFraction: 0.86), value: face == nil)
    .animation(.spring(response: 0.42, dampingFraction: 0.86), value: face?.bars == nil)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(face?.spoken ?? text ?? (busy.isEmpty ? "Fiever" : "Subagents at work: \(busy.count)"))
  }

  // ---- the halo ----

  private var halo: some View {
    let colors = look?.colors ?? [rgb(0xFF8A80), rgb(0xFFC99A)]
    let size = islandSize
    // Whatever was said last, the halo of the eyes doesn't move.
    let level = face == nil ? motion.level : 0
    let strength = look.map { (0.55 + 0.45 * level) * $0.glow } ?? (controller.message != nil ? 0.5 : 0)
    return Ellipse()
      .fill(AngularGradient(colors: colors + [colors[0]], center: .center, angle: .degrees(motion.angle)))
      .frame(width: size.width + 70 + 50 * level, height: size.height * 1.6 + 30 * level)
      .offset(y: size.height * 0.2)
      .blur(radius: 22)
      .opacity(strength)
      .allowsHitTesting(false)
  }

  // ---- the island ----

  private var island: some View {
    let size = islandSize
    let radius = min(22, size.height / 2)
    let shape = UnevenRoundedRectangle(bottomLeadingRadius: radius, bottomTrailingRadius: radius, style: .continuous)
    return ZStack(alignment: .top) {
      shape
        .fill(.black)
        .opacity(isOpen || !layout.hasNotch ? 1 : 0)
        .shadow(color: .black.opacity(isOpen ? 0.35 : 0), radius: 10, y: 4)
      // What is inside goes with the island, and is never left behind in the open while it shrinks.
      ZStack(alignment: .top) { inside }
        .frame(width: size.width, height: size.height, alignment: .top)
        .clipShape(shape)
    }
    .frame(width: size.width, height: size.height)
  }

  /// The orb and the bars, or whatever stands in for them, and the word below.
  @ViewBuilder private var inside: some View {
    if isOpen {
      VStack(spacing: 0) {
        HStack {
          Group {
            if face != nil {
              WatchingEyes(motion: controller.eyes)
            } else if let waiting {
              RobotFace(state: .question, color: waiting.color, size: 18)
            } else if !busy.isEmpty {
              HStack(spacing: -5) {
                ForEach(busy.prefix(3)) { RobotFace(state: .running, color: $0.color, size: 18) }
              }
            } else if thinking {
              ThinkingSpark(time: motion.seconds, colors: look?.colors ?? [.white], still: reduceMotion)
            } else {
              orb
            }
          }
          .padding(.leading, face == nil ? 18 : 14)
          Spacer(minLength: face == nil || layout.hasNotch ? layout.size.width : 0)
          Group {
            if let face {
              if let bars = face.bars { WatchBars(sound: controller.watchSound, bars: bars).transition(.opacity) }
            } else if thinking {
              ThinkingSpark(time: motion.seconds, colors: look?.colors ?? [.white], size: 10, phase: 1.4, still: reduceMotion)
            } else if !busy.isEmpty {
              WorkingDots(time: motion.seconds, count: busy.count, still: reduceMotion)
            } else {
              bars
            }
          }
          .padding(.trailing, face == nil ? 18 : 15)
        }
        .frame(height: layout.size.height)
        if let text {
          label(text)
            .frame(height: Self.textRow - 6)
            .transition(.opacity.combined(with: .scale(scale: 0.92, anchor: .top)))
        }
      }
      .transition(.opacity)
    }
  }

  /// A small glossy ball in the state's colour. While thinking, its colours turn.
  private var orb: some View {
    let colors = look?.colors ?? [rgb(0xFF8A80), rgb(0xFF5A5F)]
    return ZStack {
      Circle().fill(AngularGradient(colors: colors + [colors[0]], center: .center, angle: .degrees(motion.angle * 2)))
      Circle().fill(
        RadialGradient(
          colors: [.white.opacity(0.85), .white.opacity(0)], center: UnitPoint(x: 0.32, y: 0.28),
          startRadius: 0, endRadius: 9))
    }
    .frame(width: 16, height: 16)
    .scaleEffect(1 + 0.12 * motion.level)
    .shadow(color: colors[0].opacity(0.7), radius: 5)
  }

  /// Five bars that follow the voice: the user's while listening, Fiever's while speaking.
  private var bars: some View {
    let color = look?.colors.first ?? .white
    return HStack(spacing: 3) {
      ForEach(0..<5, id: \.self) { i in
        let wave = 0.5 + 0.5 * sin(motion.seconds * 11 + Double(i) * 1.3)
        let shape = [0.55, 0.85, 1.0, 0.8, 0.6][i]
        let height = 4 + 14 * shape * (0.25 + 0.75 * motion.level) * (0.6 + 0.4 * wave)
        Capsule().fill(color).frame(width: 3, height: reduceMotion ? 8 : height)
      }
    }
    .frame(height: 18)
  }

  /// The word below the notch. "Thinking" has a light that runs across it.
  private func label(_ text: String) -> some View {
    let base = Text(text).font(.system(size: 12, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.75)
    let shimmering = controller.shownState == .thinking && controller.message == nil && !reduceMotion
    return base
      .foregroundStyle(shimmering ? Color(white: 0.55) : .white.opacity(0.92))
      .overlay {
        if shimmering {
          GeometryReader { box in
            let x = (motion.seconds.truncatingRemainder(dividingBy: 1.6) / 1.6) * (box.size.width + 80) - 40
            LinearGradient(colors: [.clear, .white, .clear], startPoint: .leading, endPoint: .trailing)
              .frame(width: 40)
              .offset(x: x)
          }
          .mask(base)
        }
      }
      .padding(.horizontal, 16)
  }

  /// Fiever's own voice has no meter yet, so speaking gets a lively made-up level.
  private func voiceLevel(_ date: Date) -> Double {
    guard controller.shownState == .speaking else { return controller.shownState == .thinking ? 0.25 : 0 }
    let t = date.timeIntervalSinceReferenceDate
    return 0.45 + 0.25 * sin(t * 7.3) + 0.15 * sin(t * 13.1 + 1)
  }
}

/// Three small dots that brighten one after another, like work under way. With more than one
/// robot at work, the count stands before them.
private struct WorkingDots: View {
  let time: Double
  let count: Int
  let still: Bool

  var body: some View {
    HStack(spacing: 5) {
      if count > 1 {
        Text("\(count)").font(.system(size: 11, weight: .semibold).monospacedDigit()).foregroundStyle(.white.opacity(0.75))
      }
      HStack(spacing: 3) {
        ForEach(0..<3, id: \.self) { i in
          let wave = still ? 0.5 : 0.5 + 0.5 * sin(time * 3.2 - Double(i) * 0.9)
          Circle().fill(.white.opacity(0.35 + 0.55 * wave)).frame(width: 4, height: 4)
        }
      }
    }
    .frame(height: 18)
  }
}
