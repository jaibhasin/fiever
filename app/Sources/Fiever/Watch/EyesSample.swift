// Shows the eyes in the notch on a real Mac screen: how much of the processor they use, and a short film of them.
// Run with FIEVER_EYES=folder (see main.swift). Only the GitHub build uses it. Nothing here runs in normal use.
//
//   the real notch window ──▶ closed, only eyes, eyes with sound ──▶ processor time of each
//   the same view, three times as big ──▶ a story of 20 seconds ──▶ eyes-film.mp4
//
// The film is a screen recording of the app's own view, but not of a real notch: these Macs have none.

import AVFoundation
import AppKit
import FieverCore
import ScreenCaptureKit
import SwiftUI

@MainActor
enum EyesSample {
  static func run(to folder: URL) async -> Bool {
    guard ScreenCapturer.isAllowed, let screen = NSScreen.main else {
      print("EYES-SKIPPED: this Mac doesn't allow Screen Recording here")
      return true
    }
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    // With Reduce Motion there would be nothing to see or to measure. The workflow switches it off.
    print("EYES-REDUCE-MOTION \(NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)")
    let voice = await readVoice(in: folder)
    let controller = AppController(settings: SettingsStore())
    await measure(controller, voice)
    guard await film(controller, voice, on: screen, in: folder) else {
      print("EYES-WRONG: no film")
      return false
    }
    print("EYES-OK")
    return true
  }

  private static let looking = WatchFace.pick(looks: true, hears: true)
  private static let paused = WatchFace.pick(looks: false, hears: true)

  private static func newEyes() -> EyesMotion { EyesMotion(began: Date.timeIntervalSinceReferenceDate + 0.2, seed: 7) }

  // ---- the processor ----

  private static func measure(_ controller: AppController, _ voice: [Double]) async {
    controller.showForSnapshot(state: .idle)
    let notch = NotchPanel(controller: controller)
    try? await Task.sleep(for: .seconds(2))
    let off = await cost(of: 8)
    controller.showForSnapshot(state: .idle, watching: looking, eyes: newEyes())
    try? await Task.sleep(for: .seconds(2))
    let quiet = await cost(of: 12)
    let talking = Task { await play(voice + voice + voice, on: controller) }
    let loud = await cost(of: 12)
    talking.cancel()
    controller.showForSnapshot(state: .listening)
    let listening = await cost(of: 6)
    controller.showForSnapshot(state: .idle)
    print("EYES-COST of one processor core, Fiever and the window server: closed \(off), eyes \(quiet), eyes and sound \(loud), listening \(listening)")
    try? await Task.sleep(for: .seconds(1))
    notch.orderOut(nil)
  }

  private static func cost(of seconds: Double) async -> String {
    let (own, server, start) = (WatchSample.processorSeconds(), serverSeconds(), ContinuousClock.now)
    try? await Task.sleep(for: .seconds(seconds))
    let took = start.duration(to: .now) / .seconds(1)
    return String(format: "%.1f%% + %.1f%%", (WatchSample.processorSeconds() - own) / took * 100, (serverSeconds() - server) / took * 100)
  }

  /// The program that puts all windows together on the screen. Drawing a window costs time there as well.
  private static func serverSeconds() -> Double {
    let list = output(of: "/bin/ps", ["-axo", "time=,comm="])
    guard let line = list.split(separator: "\n").first(where: { $0.hasSuffix("/WindowServer") }),
      let time = line.split(separator: " ").first
    else { return 0 }
    return time.split(separator: ":").reduce(0) { $0 * 60 + (Double($1) ?? 0) }
  }

  private static func output(of program: String, _ arguments: [String]) -> String {
    let process = Process()
    let pipe = Pipe()
    process.executableURL = URL(filePath: program)
    process.arguments = arguments
    process.standardOutput = pipe
    guard (try? process.run()) != nil else { return "" }
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    process.waitUntilExit()
    return String(decoding: data, as: UTF8.self)
  }

  // ---- the voice ----

  /// How loud a sentence is, 15 times a second, worked out as WatchEar does. The sentence is kept for the film.
  private static func readVoice(in folder: URL) async -> [Double] {
    let file = folder.appending(path: "eyes-voice.wav")
    _ = output(
      of: "/usr/bin/say",
      ["-o", file.path, "--data-format=LEI16@16000", "A hash function turns a key into a number, and that number picks the bucket."])
    guard let sound = try? Data(contentsOf: file), sound.count > 44 else { return [] }
    Snapshots.write(sound, "eyes-voice.wav", in: folder)
    let samples = sound.dropFirst(44).withUnsafeBytes { raw in
      (0..<raw.count / 2).map { raw.loadUnaligned(fromByteOffset: $0 * 2, as: Int16.self) }
    }
    var meter = WatchLevel()
    let bit = WatchCutter.rate / 15 + 1
    return stride(from: 0, to: samples.count - bit, by: bit).map { meter.hear(Array(samples[$0..<$0 + bit])) ?? 0 }
  }

  private static func play(_ voice: [Double], on controller: AppController) async {
    let start = ContinuousClock.now
    // By the clock, so it keeps up with the real sentence on a busy Mac.
    while !Task.isCancelled {
      let number = Int(start.duration(to: .now) / .seconds(1) * 15)
      guard number < voice.count else { break }
      controller.watchSound.heard(voice[number])
      try? await Task.sleep(until: start + .seconds(Double(number + 1) / 15))
    }
    controller.watchSound.heard(0)
  }

  // ---- the film ----

  @Observable final class Story {
    var label: String?
  }

  private static let zoom: CGFloat = 3

  private static func film(_ controller: AppController, _ voice: [Double], on screen: NSScreen, in folder: URL) async -> Bool {
    let story = Story()
    let layout = NotchLayout()
    layout.isShowing = true
    let size = CGSize(width: min(screen.frame.width, 1020), height: 440)
    let frame = CGRect(x: screen.frame.minX, y: screen.frame.maxY - size.height, width: size.width, height: size.height)
    let window = NSWindow(contentRect: frame, styleMask: .borderless, backing: .buffered, defer: false)
    window.level = .screenSaver
    window.contentView = NSHostingView(rootView: FilmView(controller: controller, layout: layout, story: story, zoom: zoom, size: size))
    window.setFrame(frame, display: true)
    window.orderFrontRegardless()
    try? await Task.sleep(for: .seconds(1))

    let file = folder.appending(path: "eyes-film.mp4")
    try? FileManager.default.removeItem(at: file)
    let recorder = Recorder()
    guard await recorder.start(screen, size, to: file) else { return false }
    let start = ContinuousClock.now
    func wait(until seconds: Double) async { try? await Task.sleep(until: start + .seconds(seconds)) }
    func mark(_ what: String) { print(String(format: "EYES-AT %.2f %@", start.duration(to: .now) / .seconds(1), what)) }

    await wait(until: 1)
    mark("watching begins")
    var eyes = newEyes()
    controller.showForSnapshot(state: .idle, watching: looking, eyes: eyes)
    story.label = "Watching & listening"
    await wait(until: 2.5)
    mark("somebody talks")
    await play(voice, on: controller)
    await wait(until: 10)
    mark("a password field")
    eyes.open(false, at: Date.timeIntervalSinceReferenceDate)
    controller.showForSnapshot(state: .idle, watching: paused, eyes: eyes)
    await wait(until: 12.5)
    mark("looking again")
    eyes.open(true, at: Date.timeIntervalSinceReferenceDate)
    controller.showForSnapshot(state: .idle, watching: looking, eyes: eyes)
    await wait(until: 14)
    mark("the keys go down")
    controller.showForSnapshot(state: .listening, watching: looking, eyes: eyes)
    await wait(until: 15.5)
    mark("the eyes come back")
    controller.showForSnapshot(state: .idle, watching: looking, eyes: eyes)
    await wait(until: 18.5)
    mark("stop")
    eyes.open(false, at: Date.timeIntervalSinceReferenceDate)
    controller.showForSnapshot(state: .idle, watching: looking, eyes: eyes)
    story.label = nil
    await wait(until: 18.82)
    controller.showForSnapshot(state: .idle)
    await wait(until: 20)
    guard await recorder.stop() else { return false }
    window.orderOut(nil)
    guard let film = try? Data(contentsOf: file), !film.isEmpty else { return false }
    Snapshots.write(film, "eyes-film.mp4", in: folder)
    return true
  }

  /// A film that plays, with the notch and the pill above it.
  private struct FilmView: View {
    let controller: AppController
    let layout: NotchLayout
    let story: Story
    let zoom: CGFloat
    let size: CGSize

    var body: some View {
      ZStack(alignment: .top) {
        Hills()
        ZStack(alignment: .top) {
          if let label = story.label {
            // Where NotchPanel puts it: under the island, also in depth.
            StopPillView(label: label, stop: {})
              .padding(.top, layout.size.height + (controller.state == .idle ? 12 : 40))
              .transition(.opacity)
          }
          GlowView(controller: controller, layout: layout)
        }
        .animation(.easeOut(duration: 0.22), value: story.label)
        .frame(width: size.width / zoom, height: size.height / zoom, alignment: .top)
        .scaleEffect(zoom, anchor: .top)
        .frame(width: size.width, height: size.height, alignment: .top)
        // The notch itself, which these Macs don't have.
        UnevenRoundedRectangle(bottomLeadingRadius: 10 * zoom, bottomTrailingRadius: 10 * zoom, style: .continuous)
          .fill(.black).frame(width: layout.size.width * zoom, height: layout.size.height * zoom)
      }
      .frame(width: size.width, height: size.height)
      .clipped()
    }
  }

  private struct Hills: View {
    var body: some View {
      TimelineView(.animation(minimumInterval: 1.0 / 30)) { timeline in
        let time = timeline.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1000)
        Canvas { context, size in
          let all = CGRect(origin: .zero, size: size)
          context.fill(
            Path(all),
            with: .linearGradient(
              Gradient(colors: [Color(red: 0.36, green: 0.45, blue: 0.66), Color(red: 0.93, green: 0.76, blue: 0.66)]),
              startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
          for (row, shade) in [0.52, 0.4, 0.27].enumerated() {
            var hill = Path()
            hill.move(to: CGPoint(x: 0, y: size.height))
            let number = Double(row)
            let speed: Double = 18 * (number + 1)
            let base: Double = 0.62 + 0.12 * number
            for x in stride(from: 0.0, through: Double(size.width) + 10, by: 10) {
              let far: Double = (x + time * speed) / (230 - 40 * number)
              let height: Double = base + 0.06 * sin(far) + 0.03 * sin(far * 2.3 + 1)
              hill.addLine(to: CGPoint(x: x, y: Double(size.height) * height))
            }
            hill.addLine(to: CGPoint(x: size.width, y: size.height))
            context.fill(hill, with: .color(Color(red: shade * 0.8, green: shade * 0.95, blue: shade * 1.2)))
          }
        }
      }
    }
  }
}

/// Records the top left of a screen into a file.
@MainActor
private final class Recorder {
  private var stream: SCStream?
  private let ending = Ending()

  func start(_ screen: NSScreen, _ size: CGSize, to file: URL) async -> Bool {
    guard let content = try? await SCShareableContent.current, let display = content.displays.first else { return false }
    let config = SCStreamConfiguration()
    config.sourceRect = CGRect(origin: .zero, size: size)
    config.width = Int(size.width * screen.backingScaleFactor)
    config.height = Int(size.height * screen.backingScaleFactor)
    config.minimumFrameInterval = CMTime(value: 1, timescale: 60)
    config.showsCursor = false
    let stream = SCStream(filter: SCContentFilter(display: display, excludingWindows: []), configuration: config, delegate: nil)
    let output = SCRecordingOutputConfiguration()
    output.outputURL = file
    output.videoCodecType = .h264
    output.outputFileType = .mp4
    do {
      try stream.addRecordingOutput(SCRecordingOutput(configuration: output, delegate: ending))
      try await stream.startCapture()
    } catch {
      print("EYES-RECORDER \(error)")
      return false
    }
    self.stream = stream
    return true
  }

  func stop() async -> Bool {
    try? await stream?.stopCapture()
    for _ in 0..<50 where !ending.isOver { try? await Task.sleep(for: .milliseconds(100)) }
    return ending.isOver
  }

  private final class Ending: NSObject, SCRecordingOutputDelegate, @unchecked Sendable {
    private let lock = NSLock()
    private var over = false
    var isOver: Bool { lock.withLock { over } }
    func recordingOutputDidFinishRecording(_ recordingOutput: SCRecordingOutput) { lock.withLock { over = true } }
    func recordingOutput(_ recordingOutput: SCRecordingOutput, didFailWithError error: any Error) {
      print("EYES-RECORDER \(error)")
      lock.withLock { over = true }
    }
  }
}
