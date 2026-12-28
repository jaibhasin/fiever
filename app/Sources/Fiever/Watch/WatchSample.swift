// Watches a made-up lecture and film on a real Mac screen, and shows what was kept. Run with
// FIEVER_WATCH=folder (see main.swift). The GitHub build uses it, because only a Mac can take a screenshot
// the way the app does. Nothing here runs in normal use.
//
//   4 slides that grow line by line ──▶ a film with a new shot every 4 seconds ──▶ the first slide again
//
// Meanwhile the Mac's own voice reads two sentences, then come a tune and Fiever's own sound, which it must not
// send. The Mac is silenced during the second sentence, as when the user talks. It prints how long one look takes and how much of the processor watching uses.

import AVFoundation
import AppKit
import CoreAudio
import FieverCore

@MainActor
enum WatchSample {
  static func run(to folder: URL) async -> Bool {
    guard ScreenCapturer.isAllowed else {
      print("WATCH-SKIPPED: this Mac doesn't allow Screen Recording here")
      return true
    }
    guard let screen = NSScreen.main, let number = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID
    else { return false }
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let stage = Stage(frame: CGRect(origin: .zero, size: screen.frame.size))
    let window = NSWindow(contentRect: screen.frame, styleMask: .borderless, backing: .buffered, defer: false)
    window.level = .floating
    window.contentView = stage
    window.orderFrontRegardless()
    try? await Task.sleep(for: .seconds(1))

    // `swift run` has no bundle, so macOS doesn't leave this process's windows out of a screenshot. In the real
    // app they are left out, and only its video is let back in: there this window would stand in for the video.
    let own = Bundle.main.bundleIdentifier == nil ? nil : CGWindowID(window.windowNumber)
    await stage.show(.film(0, 0.5), for: 0.5)
    await printCostOfOneLook(number, Set([own].compactMap { $0 }), in: folder)

    let watcher = WatchTogether(settings: SettingsStore())
    watcher.ownVideo = { own }
    var sounds: [Data] = []
    watcher.onSound = { [unowned watcher] id, pcm in
      sounds.append(pcm)
      let text = "stretch \(sounds.count)"
      // The text comes back after a moment, as from the helper.
      Task { try? await Task.sleep(for: .milliseconds(300)); watcher.heard(id, text) }
      return true
    }
    let playing = canPlay ? Task { await playSounds() } : nil
    let quiet = canPlay ? Task { await checkQuiet() } : nil
    let cpu = processorSeconds()
    let began = ContinuousClock.now
    watcher.start(on: number)
    for slide in 0..<4 {
      for lines in 1...3 { await stage.show(.slide(slide, lines: lines), for: 3) }
    }
    for shot in 0..<5 {
      for moment in 0..<20 { await stage.show(.film(shot, Double(moment) / 20), for: 0.2) }
    }
    watcher.questionBegins()
    await stage.show(.slide(0, lines: 3), for: 5)
    let elapsed = began.duration(to: .now) / .seconds(1)
    print(String(format: "WATCH-COST %.1f%% of one processor core over %.0f s", (processorSeconds() - cpu) / elapsed * 100, elapsed))

    guard let news = await watcher.shown() else {
      print("WATCH-WRONG: it stopped by itself")
      return false
    }
    let (sheet, said) = await watcher.lookBack(from: 0, to: elapsed)
    guard let all = sheet else {
      print("WATCH-WRONG: \(news.kept) pictures kept, and none to look back at")
      return false
    }
    let times = all.times.map { watchClock($0.from) }.joined(separator: " ")
    print("WATCH-KEPT \(news.kept) pictures, \(news.recent.count) with the question, on the sheet: \(times)")
    Snapshots.write(all.jpeg, "watch-sheet.jpg", in: folder)
    for (index, picture) in news.recent.enumerated() { Snapshots.write(picture.jpeg, "watch-recent-\(index + 1).jpg", in: folder) }
    if let first = await watcher.lookBack(from: 2, to: 4).0 { Snapshots.write(first.jpeg, "watch-first-slide.jpg", in: folder) }
    await playing?.value
    for (index, sound) in sounds.enumerated() { try? sound.write(to: folder.appending(path: "watch-sound-\(index + 1).pcm")) }
    let stretches = said.map { "\(watchClock($0.from)) to \(watchClock($0.to))" }.joined(separator: ", ")
    print("WATCH-HEARD \(news.hears), \(sounds.count) sent, \(stretches.isEmpty ? "none" : stretches)")
    watcher.stop(.asked)
    window.orderOut(nil)
    // Three finished slides, some of the shots, and nothing twice. The slide on now isn't kept yet.
    let seesRight = (6...11).contains(news.kept) && !watcher.isOn && watcher.display == nil
    // The two sentences, and neither the tune nor Fiever's own sound.
    let hearsRight = !canPlay || (sounds.count == 2 && said.count == 2)
    if !canPlay { print("WATCH-SOUND-SKIPPED: this Mac has nothing to play sound on") }
    let isQuietRight = await quiet?.value ?? true
    let isRight = seesRight && hearsRight && isQuietRight
    print(isRight ? "WATCH-OK" : "WATCH-WRONG")
    return isRight
  }

  /// 2 s: a sentence. 14 s: another. 22 s: a tune. 30 s: a sentence from this process, as Fiever's voice is.
  private static func playSounds() async {
    let own = FileManager.default.temporaryDirectory.appending(path: "fiever-watch-own.aiff")
    let tune = FileManager.default.temporaryDirectory.appending(path: "fiever-watch-tune.wav")
    writeTune(to: tune)
    run("/usr/bin/say", ["-o", own.path, "This is the voice of Fiever, and nobody should send it."])
    try? await Task.sleep(for: .seconds(2))
    run("/usr/bin/say", ["A hash function turns a key into a number, and that number picks the bucket."])
    try? await Task.sleep(for: .seconds(12))
    run("/usr/bin/say", ["When supply falls and demand stays the same, the price rises until they meet again."])
    try? await Task.sleep(for: .seconds(8))
    run("/usr/bin/afplay", [tune.path])
    try? await Task.sleep(for: .seconds(8))
    guard let voice = try? AVAudioPlayer(contentsOf: own) else { return }
    voice.play()
    try? await Task.sleep(for: .seconds(5))
    voice.stop()
  }

  /// Silences the Mac while the second sentence is read, which must still be heard, and puts it back the way the
  /// next start does after a crash.
  private static func checkQuiet() async -> Bool {
    guard let speaker = MacSpeakers().current, speaker.isMuted != nil || !speaker.volumes.isEmpty else {
      print("WATCH-QUIET-SKIPPED: this output has no volume and can't be muted")
      return true
    }
    let before = (speaker.isMuted, speaker.volumes)
    try? await Task.sleep(for: .seconds(13.5))
    let start = ContinuousClock.now
    let speakers = QuietSpeakers()
    speakers.silence()
    let took = start.duration(to: .now) / .milliseconds(1)
    let isSilent = speaker.isMuted == true || speaker.volumes.values.allSatisfy { $0 == 0 }
    try? await Task.sleep(for: .seconds(7))
    QuietSpeakers().putBackAfterCrash()
    try? await Task.sleep(for: .milliseconds(300))
    let isBack = speaker.isMuted == before.0 && speaker.volumes == before.1
    print(String(format: "WATCH-QUIET silent: \(isSilent) after %.0f ms, back as it was: \(isBack)", took))
    return isSilent && isBack
  }

  private static func run(_ program: String, _ arguments: [String]) {
    let process = Process()
    process.executableURL = URL(filePath: program)
    process.arguments = arguments
    try? process.run()
  }

  /// Six seconds of plucked notes.
  private static func writeTune(to file: URL) {
    guard let format = AVAudioFormat(standardFormatWithSampleRate: 16_000, channels: 1),
      let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 96_000), let sound = buffer.floatChannelData?[0]
    else { return }
    buffer.frameLength = 96_000
    let notes: [Float] = [262, 330, 392, 523, 440, 349]
    for i in 0..<96_000 {
      let beat = Float(i) / 16_000 * 3
      let turn = 2 * Float.pi * notes[Int(beat) % notes.count] * Float(i) / 16_000
      sound[i] = 0.3 * exp(-3 * beat.truncatingRemainder(dividingBy: 1)) * (sin(turn) + 0.4 * sin(turn / 2))
    }
    try? AVAudioFile(forWriting: file, settings: format.settings).write(from: buffer)
  }

  /// GitHub's Macs may have no sound output at all.
  private static var canPlay: Bool {
    var address = AudioObjectPropertyAddress(
      mSelector: kAudioHardwarePropertyDefaultOutputDevice, mScope: kAudioObjectPropertyScopeGlobal,
      mElement: kAudioObjectPropertyElementMain)
    var device = AudioObjectID(kAudioObjectUnknown)
    var size = UInt32(MemoryLayout<AudioObjectID>.size)
    let status = AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size, &device)
    return status == noErr && device != kAudioObjectUnknown
  }

  private static func printCostOfOneLook(_ display: CGDirectDisplayID, _ own: Set<CGWindowID>, in folder: URL) async {
    var capture: [Double] = []
    var look: [Double] = []
    var size = ""
    var last: CGImage?
    for _ in 0..<15 {
      let start = ContinuousClock.now
      guard let image = try? await ScreenCapturer().capture(display: display, hiding: [], showing: own) else { continue }
      let taken = ContinuousClock.now
      _ = WatchLook(image)
      capture.append(start.duration(to: taken) / .milliseconds(1))
      look.append(taken.duration(to: .now) / .milliseconds(1))
      size = "\(image.width)x\(image.height)"
      last = image
    }
    if let jpeg = last.flatMap({ makeSnapshot($0, mark: nil, displaySize: .zero, longSide: 1024) }) {
      Snapshots.write(jpeg, "watch-screen.jpg", in: folder)
    }
    guard !capture.isEmpty else { return print("WATCH-LOOK failed") }
    func middle(_ values: [Double]) -> Double { values.sorted()[values.count / 2] }
    print(String(format: "WATCH-LOOK %@: screenshot %.0f ms, small copy %.1f ms", size, middle(capture), middle(look)))
  }

  /// How long this process has kept a processor core busy so far.
  private static func processorSeconds() -> Double {
    var usage = rusage()
    getrusage(RUSAGE_SELF, &usage)
    func seconds(_ time: timeval) -> Double { Double(time.tv_sec) + Double(time.tv_usec) / 1_000_000 }
    return seconds(usage.ru_utime) + seconds(usage.ru_stime)
  }
}

/// What the pretend player shows.
private final class Stage: NSView {
  enum Scene {
    case slide(Int, lines: Int)
    /// A shot, and how far it is, 0 to 1.
    case film(Int, Double)
  }

  private var scene = Scene.slide(0, lines: 0)
  override var isFlipped: Bool { true }

  func show(_ scene: Scene, for seconds: Double) async {
    self.scene = scene
    needsDisplay = true
    try? await Task.sleep(for: .seconds(seconds))
  }

  override func draw(_ dirtyRect: NSRect) {
    switch scene {
    case .slide(let number, let lines): drawSlide(number, lines)
    case .film(let shot, let time): drawFilm(shot, time)
    }
  }

  private static let slides = [
    ("How a hash map works", ["A key goes through a hash function", "The hash picks a bucket", "Two keys can land in one bucket"]),
    ("Supply and demand", ["Price rises when supply falls", "Demand falls when price rises", "They meet at the equilibrium"]),
    ("The water cycle", ["The sun warms the sea", "Vapour rises and cools", "Clouds form and it rains"]),
    ("Binary search", ["The list must be sorted", "Look at the middle", "Throw half away"]),
  ]

  private func drawSlide(_ number: Int, _ lines: Int) {
    NSColor.white.setFill()
    bounds.fill()
    let (title, points) = Self.slides[number]
    func write(_ text: String, _ size: CGFloat, _ weight: NSFont.Weight, _ y: CGFloat) {
      (text as NSString).draw(
        at: CGPoint(x: bounds.width * 0.08, y: bounds.height * y),
        withAttributes: [.font: NSFont.systemFont(ofSize: bounds.width * size, weight: weight), .foregroundColor: NSColor.black])
    }
    write(title, 0.035, .bold, 0.12)
    for (index, point) in points.prefix(lines).enumerated() { write("•  " + point, 0.02, .regular, 0.3 + CGFloat(index) * 0.1) }
  }

  private func drawFilm(_ shot: Int, _ time: Double) {
    let hues: [CGFloat] = [0.03, 0.58, 0.32, 0.12, 0.8]
    NSColor(hue: hues[shot % 5], saturation: 0.6, brightness: 0.75, alpha: 1).setFill()
    bounds.fill()
    NSColor(hue: hues[(shot + 2) % 5], saturation: 0.7, brightness: 0.45, alpha: 1).setFill()
    CGRect(x: 0, y: bounds.height * 0.65, width: bounds.width, height: bounds.height * 0.35).fill()
    for thing in 0..<12 {
      (thing.isMultiple(of: 2) ? NSColor.black : NSColor.white).setFill()
      let x = (Double(thing) * 0.31 + time * (0.4 + Double(thing % 4) * 0.3)).truncatingRemainder(dividingBy: 1)
      let y = (Double(thing) * 0.17 + time * 0.2).truncatingRemainder(dividingBy: 0.9)
      NSBezierPath(ovalIn: CGRect(x: bounds.width * x, y: bounds.height * y, width: bounds.width * 0.09, height: bounds.width * 0.09)).fill()
    }
  }
}
