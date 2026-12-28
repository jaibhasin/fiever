// Hears what the Mac plays while Fiever watches along, and hands over the stretches in which somebody talks.
//
//   ScreenCaptureKit ──▶ WatchCutter ──▶ "is that a voice?" ──▶ onPiece ──▶ helper ──▶ text
//   16 kHz, one channel   drops silence   Apple's own sound classifier,
//                                         on this Mac: drops music and noise
//
// Turning sound into text is the only part of watching that costs money by the minute, so what holds no
// words never leaves the Mac. The microphone isn't used, and Fiever's own voice is left out.

import AppKit
import AVFoundation
import FieverCore
import ScreenCaptureKit
import SoundAnalysis

@MainActor
final class WatchEar {
  var onPiece: (WatchCutter.Piece) -> Void = { _ in }
  /// How loud it is, 0 to 1, for the bars in the notch. Nothing else is known about the sound outside this file
  /// until a stretch of it holds a voice.
  var onLevel: (Double) -> Void = { _ in }

  private var stream: SCStream?
  private var listener: Listener?
  private var display: CGDirectDisplayID?
  /// The running apps that are left out.
  private var hidden: Set<pid_t> = []
  private var isOpening = false

  /// Begin, or carry on. Called with every look, so an app under "Never show these apps" that was just opened
  /// is left out too, and sound that broke off begins again. `began` is when watching did. False: it can't hear.
  func listen(on display: CGDirectDisplayID, hiding blocked: Set<String>, since began: ContinuousClock.Instant) async -> Bool {
    guard !isOpening else { return true }
    let hidden = Self.running(blocked)
    if let listener, !listener.isBroken, self.display == display, self.hidden == hidden { return true }
    stop()
    isOpening = true
    defer { isOpening = false }
    let listener = Listener(
      since: began,
      hand: { [weak self] piece, listener in
        guard let self, self.listener === listener else { return }
        self.onPiece(piece)
      },
      tellLevel: { [weak self] level, listener in
        guard let self, self.listener === listener else { return }
        self.onLevel(level)
      })
    self.listener = listener
    guard let stream = try? await Self.open(display, hiding: blocked, to: listener) else {
      if self.listener === listener { self.listener = nil }
      return false
    }
    // Watching stopped while it was opening.
    guard self.listener === listener else {
      try? await stream.stopCapture()
      return true
    }
    (self.stream, self.display, self.hidden) = (stream, display, hidden)
    return true
  }

  /// Whether every hidden app that runs now is left out of the sound. One that was just opened is not, until
  /// the next look.
  func leavesOutAll(_ blocked: Set<String>) -> Bool { Self.running(blocked).isSubset(of: hidden) }

  private static func running(_ blocked: Set<String>) -> Set<pid_t> {
    Set(NSWorkspace.shared.runningApplications.filter { ScreenCapturer.hides($0.bundleIdentifier ?? "", blocked) }.map(\.processIdentifier))
  }

  /// Hand over what was heard until now. A question is coming, and it may be about the last words.
  func handOver() async { await listener?.handOver() }

  /// What was heard but not handed over yet is thrown away.
  func stop() {
    let old = stream
    stream = nil
    listener = nil
    if let old { Task { try? await old.stopCapture() } }
  }

  private nonisolated static func open(_ id: CGDirectDisplayID, hiding blocked: Set<String>, to listener: Listener) async throws -> SCStream {
    let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
    guard let display = content.displays.first(where: { $0.displayID == id }) else { throw ScreenCapturer.Failure.failed }
    let filter = SCContentFilter(
      display: display, excludingApplications: content.applications.filter { ScreenCapturer.hides($0.bundleIdentifier, blocked) },
      exceptingWindows: [])
    let config = SCStreamConfiguration()
    config.capturesAudio = true
    config.excludesCurrentProcessAudio = true
    config.sampleRate = WatchCutter.rate
    config.channelCount = 1
    // A stream always has a picture too. Nobody takes this one, so it is as small and as rare as can be.
    config.width = 2
    config.height = 2
    config.minimumFrameInterval = CMTime(value: 60, timescale: 1)
    let stream = SCStream(filter: filter, configuration: config, delegate: listener)
    try stream.addStreamOutput(listener, type: .audio, sampleHandlerQueue: listener.queue)
    try await stream.startCapture()
    return stream
  }
}

/// Lives on its own queue, where macOS delivers the sound.
private final class Listener: NSObject, SCStreamOutput, SCStreamDelegate, @unchecked Sendable {
  let queue = DispatchQueue(label: "app.fiever.watch.ear", qos: .utility)
  private let began: ContinuousClock.Instant
  private let hand: @MainActor (WatchCutter.Piece, Listener) -> Void
  private let tellLevel: @MainActor (Double, Listener) -> Void
  private var cutter = WatchCutter()
  private var level = WatchLevel()
  private let lock = NSLock()
  private var broke = false

  init(
    since began: ContinuousClock.Instant, hand: @escaping @MainActor (WatchCutter.Piece, Listener) -> Void,
    tellLevel: @escaping @MainActor (Double, Listener) -> Void
  ) {
    self.began = began
    self.hand = hand
    self.tellLevel = tellLevel
  }

  var isBroken: Bool { lock.withLock { broke } }

  func stream(_ stream: SCStream, didStopWithError error: any Error) { lock.withLock { broke = true } }

  func stream(_ stream: SCStream, didOutputSampleBuffer buffer: CMSampleBuffer, of type: SCStreamOutputType) {
    guard type == .audio else { return }
    var samples: [Int16] = []
    try? buffer.withAudioBufferList { list, _ in
      guard let sound = list.first else { return }
      samples = UnsafeBufferPointer<Float>(sound).map { Int16(max(-1, min(1, $0)) * 32_767) }
    }
    guard !samples.isEmpty else { return }
    if let level = self.level.hear(samples) { Task { await tellLevel(level, self) } }
    let now = began.duration(to: .now) / .seconds(1)
    let pieces = cutter.hear(samples, at: now - Double(samples.count) / Double(WatchCutter.rate))
    for piece in pieces where hasVoice(piece.samples) { Task { await hand(piece, self) } }
  }

  func handOver() async {
    let piece: WatchCutter.Piece? = await withCheckedContinuation { done in
      queue.async { [self] in done.resume(returning: cutter.cut().flatMap { hasVoice($0.samples) ? $0 : nil }) }
    }
    if let piece { await hand(piece, self) }
  }
}

private let voices = ["speech", "shout", "whispering", "singing", "rapping"]
/// Low on purpose: missing words is worse than sending a bit of music.
private let sureEnough = 0.15

/// Whether anybody talks or sings in this. Yes when that can't be told.
func hasVoice(_ samples: [Int16]) -> Bool {
  guard let format = AVAudioFormat(standardFormatWithSampleRate: Double(WatchCutter.rate), channels: 1),
    let request = try? SNClassifySoundRequest(classifierIdentifier: .version1)
  else { return true }
  request.windowDuration = CMTime(seconds: 1.5, preferredTimescale: 1000)
  // A stretch shorter than one window would get no answer.
  let count = max(samples.count, WatchCutter.rate * 3 / 2)
  guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(count)), let sound = buffer.floatChannelData?[0]
  else { return true }
  buffer.frameLength = AVAudioFrameCount(count)
  for i in 0..<count { sound[i] = i < samples.count ? Float(samples[i]) / 32_768 : 0 }
  let judge = VoiceJudge()
  let analyzer = SNAudioStreamAnalyzer(format: format)
  guard (try? analyzer.add(request, withObserver: judge)) != nil else { return true }
  analyzer.analyze(buffer, atAudioFramePosition: 0)
  analyzer.completeAnalysis()
  return judge.best.map { $0 >= sureEnough } ?? true
}

private final class VoiceJudge: NSObject, SNResultsObserving {
  private(set) var best: Double?

  func request(_ request: any SNRequest, didProduce result: any SNResult) {
    guard let result = result as? SNClassificationResult else { return }
    best = max(best ?? 0, voices.compactMap { result.classification(forIdentifier: $0)?.confidence }.max() ?? 0)
  }
}
