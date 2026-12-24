// Watches a made-up lecture and film on a real Mac screen, and shows what was kept. Run with
// FIEVER_WATCH=folder (see main.swift). The GitHub build uses it, because only a Mac can take a screenshot
// the way the app does. Nothing here runs in normal use.
//
//   4 slides that grow line by line ──▶ a film with a new shot every 4 seconds ──▶ the first slide again
//
// It prints how long one look takes and how much of the processor watching uses.

import AppKit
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
    guard let all = await watcher.lookBack(from: 0, to: elapsed) else {
      print("WATCH-WRONG: \(news.kept) pictures kept, and none to look back at")
      return false
    }
    let times = all.times.map { watchClock($0.from) }.joined(separator: " ")
    print("WATCH-KEPT \(news.kept) pictures, \(news.recent.count) with the question, on the sheet: \(times)")
    Snapshots.write(all.jpeg, "watch-sheet.jpg", in: folder)
    for (index, picture) in news.recent.enumerated() { Snapshots.write(picture.jpeg, "watch-recent-\(index + 1).jpg", in: folder) }
    if let first = await watcher.lookBack(from: 2, to: 4) { Snapshots.write(first.jpeg, "watch-first-slide.jpg", in: folder) }
    watcher.stop(.asked)
    window.orderOut(nil)
    // Three finished slides, some of the shots, and nothing twice. The slide on now isn't kept yet.
    let isRight = (6...11).contains(news.kept) && !watcher.isOn && watcher.display == nil
    print(isRight ? "WATCH-OK" : "WATCH-WRONG")
    return isRight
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
