// Plays saved answers in the real widget windows at the speed of a live one, so a build on GitHub's Mac
// can film how they build up. Nothing here runs in normal use.
//
//   FIEVER_BUILDUP=../panel/dev/replies/cards-news.txt:... swift run Fiever

import AppKit
import FieverCore
import ImageIO

@MainActor
enum BuildUpSample {
  private static let began = ContinuousClock.now
  private static func now() -> Int { Int(began.duration(to: .now) / .milliseconds(1)) }

  static func run(_ paths: [String]) async {
    let back = NSWindow(contentRect: NSScreen.main!.frame, styleMask: [.borderless], backing: .buffered, defer: false)
    back.backgroundColor = NSColor(red: 0.42, green: 0.42, blue: 0.58, alpha: 1)
    back.level = .floating
    back.orderFrontRegardless()
    let panel = DrawingPanel()
    var last = ""
    let watch = Timer(timeInterval: 1 / 120, repeats: true) { _ in
      MainActor.assumeIsolated {
        let frames = panel.openParts.map { "\($0.slot):\(Int($0.frame.minX)),\(Int($0.frame.minY)),\(Int($0.frame.width))x\(Int($0.frame.height))" }.joined(separator: " ")
        if frames != last { last = frames; print("BUILDUP \(now()) frames \(frames)") }
      }
    }
    RunLoop.main.add(watch, forMode: .common)
    try? await Task.sleep(for: .seconds(2.5))
    print("BUILDUP \(now()) START screen \(NSScreen.main!.frame) visible \(NSScreen.main!.visibleFrame) scale \(NSScreen.main!.backingScaleFactor)")
    let camera = ProcessInfo.processInfo.environment["FIEVER_FILM"].map { Camera(folder: URL(filePath: $0), began: began) }
    camera?.start()
    for path in paths { await play(path, on: panel) }
    camera?.stop()
    print("BUILDUP \(now()) END \(camera?.count ?? 0) pictures")
    try? await Task.sleep(for: .seconds(1))
  }

  private static func play(_ path: String, on panel: DrawingPanel) async {
    guard let text = try? String(contentsOf: URL(filePath: path), encoding: .utf8) else { return print("BUILDUP missing \(path)") }
    let isDrawing = /^\$?\w+\s*=\s*[A-Z]\w*\(.*/
    var lines: [(say: String, draws: [String])] = []
    var photos: [(Int, String)] = []
    for row in text.split(separator: "\n").map({ $0.trimmingCharacters(in: .whitespaces) }) where !row.isEmpty {
      if let m = row.wholeMatch(of: /^@photo (\d+) (\S+)$/) { photos.append((Int(m.1)!, String(m.2))); continue }
      if row.hasPrefix("@") { continue }
      if row.wholeMatch(of: isDrawing) != nil {
        if lines.isEmpty { lines.append(("", [])) }
        lines[lines.count - 1].draws.append(row)
      } else { lines.append((row, [])) }
    }
    print("BUILDUP \(now()) ANSWER \(path)")
    var jobs: [(at: Double, order: Int, run: @MainActor () -> Void)] = []
    func at(_ ms: Double, _ run: @escaping @MainActor () -> Void) { jobs.append((ms, jobs.count, run)) }
    at(0) { panel.resetPlacement(); panel.setAvoidanceRects([]); panel.startDrawing() }
    var written = 0.0
    var voice = 0.0
    for (i, line) in lines.enumerated() {
      written += Double(line.say.count) / 600 * 1000
      let start = max(voice, written + 400)
      let seconds = min(2.2, max(2, Double(line.say.split(separator: " ").count) / 2.6))
      voice = start + seconds * 1000 + 80
      at(start) { print("BUILDUP \(now()) voice \(i)"); panel.revealLine(i, seconds: seconds) }
      for code in line.draws {
        written += Double(min(code.count, 160)) / 600 * 1000
        at(written) { panel.draw(line: i, code: code) }
        for (number, kind) in photos where code.contains("(\(number),") || code.contains("(\(number))") || code.contains("place: \(number),") {
          at(written + 900) {
            if let (mime, data) = picture(kind) { print("BUILDUP \(now()) photo \(number)"); panel.showPhoto(number: number, mime: mime, data: data) }
          }
        }
      }
    }
    at(voice + 200) { panel.finishDrawing() }
    let start = ContinuousClock.now
    for job in jobs.sorted(by: { ($0.at, $0.order) < ($1.at, $1.order) }) {
      try? await Task.sleep(until: start + .milliseconds(job.at), clock: .continuous)
      job.run()
    }
    try? await Task.sleep(for: .seconds(1))
  }

  private static func picture(_ kind: String) -> (String, Data)? {
    if kind.hasPrefix("data:"), let comma = kind.firstIndex(of: ",") {
      let mime = kind.dropFirst(5).prefix { $0 != ";" }
      return Data(base64Encoded: String(kind[kind.index(after: comma)...])).map { (String(mime), $0) }
    }
    let colors: [String: NSColor] = ["blue": .systemBlue, "green": .systemGreen, "brown": .systemBrown, "map": .systemTeal]
    let size = kind == "map" ? CGSize(width: 1392, height: 600) : CGSize(width: 480, height: 330)
    let image = NSImage(size: size, flipped: false) { rect in
      NSGradient(starting: colors[kind] ?? .systemGray, ending: .white)?.draw(in: rect, angle: 70)
      return true
    }
    guard let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff),
      let jpeg = bitmap.representation(using: .jpeg, properties: [.compressionFactor: 0.85]) else { return nil }
    return ("image/jpeg", jpeg)
  }
}

/// Pictures of our own windows, as macOS composed them, as fast as this Mac gives them. Needs no permission.
final class Camera: @unchecked Sendable {
  private typealias Grab = @convention(c) (CGRect, UInt32, UInt32, UInt32) -> Unmanaged<CGImage>?
  private let folder: URL
  private let began: ContinuousClock.Instant
  private var running = false
  private(set) var count = 0
  private let writing = DispatchQueue(label: "write", attributes: .concurrent)
  private let room = DispatchSemaphore(value: 12)
  private var lines: [String] = []

  init(folder: URL, began: ContinuousClock.Instant) {
    self.folder = folder
    self.began = began
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  }

  func start() {
    guard let symbol = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage") else { return print("BUILDUP no camera") }
    let grab = unsafeBitCast(symbol, to: Grab.self)
    running = true
    Thread.detachNewThread { [self] in
      while running {
        let at = Int(began.duration(to: .now) / .milliseconds(1))
        guard let image = grab(.infinite, 1, 0, 16)?.takeRetainedValue() else { usleep(5000); continue }
        let n = count
        count += 1
        lines.append("\(n) \(at)")
        room.wait()
        writing.async { [self] in
          let file = folder.appending(path: String(format: "%05d.jpg", n)) as CFURL
          if let out = CGImageDestinationCreateWithURL(file, "public.jpeg" as CFString, 1, nil) {
            CGImageDestinationAddImage(out, image, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
            CGImageDestinationFinalize(out)
          }
          room.signal()
        }
        usleep(2000)
      }
    }
  }

  func stop() {
    running = false
    usleep(100_000)
    writing.sync(flags: .barrier) {}
    try? lines.joined(separator: "\n").write(to: folder.appending(path: "times.txt"), atomically: true, encoding: .utf8)
  }
}
