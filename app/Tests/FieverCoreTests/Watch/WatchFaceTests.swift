import Foundation
import Testing

@testable import FieverCore

@Test func theFaceShowsOnlyWhatIsTrue() {
  let both = WatchFace.pick(looks: true, hears: true)
  #expect(both.eyesAreOpen && both.bars == .moving && both.spoken == "Fiever is watching and listening")
  let deaf = WatchFace.pick(looks: true, hears: false)
  #expect(deaf.eyesAreOpen && deaf.bars == nil && deaf.spoken == "Fiever is watching")
  let paused = WatchFace.paused(hears: true)
  #expect(!paused.eyesAreOpen && paused.bars == .resting && paused.spoken == "Fiever has paused watching")
  #expect(WatchFace.paused(hears: false).bars == nil && WatchFace.pick(looks: false, hears: false).label == "Paused")
  #expect([both, deaf, paused].map(\.label) == ["Watching & listening", "Watching", "Paused"])
  // The sound still goes out here, so "paused" would be a lie.
  let blind = WatchFace.pick(looks: false, hears: true)
  #expect(blind.bars == .moving && blind.label == "Only listening" && blind.spoken.contains("listening"))
}

@Test func theEyesGiveWayToEverythingElse() {
  func shown(
    _ state: AgentState = .idle, message: Bool = false, waits: Bool = false, work: Bool = false, stage: NotchStage = .hidden
  ) -> Bool {
    WatchFace.isShown(state: state, hasMessage: message, robotWaits: waits, robotsWork: work, stage: stage)
  }
  #expect(shown())
  for state in [AgentState.listening, .thinking, .speaking] { #expect(!shown(state)) }
  #expect(!shown(message: true) && !shown(waits: true) && !shown(work: true) && !shown(stage: .home))
}

@Test func theLevelIsOneNumberAFewTimesASecond() {
  func tone(_ loud: Double) -> [Int16] { (0..<320).map { Int16(($0 / 20 % 2 == 0 ? loud : -loud) * 32_767) } }
  func second(of loud: Double, _ level: inout WatchLevel) -> [Double] { (0..<50).compactMap { _ in level.hear(tone(loud)) } }
  var level = WatchLevel()
  #expect(second(of: 0, &level).isEmpty)
  let loud = second(of: 0.2, &level)
  #expect((10...15).contains(loud.count) && loud.allSatisfy { $0 > 0.8 && $0 <= 1 })
  let soft = second(of: 0.02, &level)
  #expect(soft.last! > 0.2 && soft.last! < 0.6)
  // It says once that it went silent, so the bars come to rest.
  let silent = second(of: 0, &level)
  #expect(silent.last == 0 && silent.count <= 2)
}

private let hour = Array(1...1000)

@Test func glancesAndBlinksAreUnevenAndNeverHurried() {
  let eyes = EyesMotion(began: 100, seed: 7)
  let glances = hour.map { eyes.glanceStart($0 + 1) - eyes.glanceStart($0) }
  #expect(glances.allSatisfy { $0 >= 2 && $0 <= 5 } && Set(glances.map { Int($0 * 10) }).count > 15)
  let blinks = hour.map { eyes.blinkStart($0 + 1) - eyes.blinkStart($0) }
  #expect(blinks.allSatisfy { $0 >= 4 && $0 <= 7 })
}

@Test func theLoopDrawsFirstAndThenTheEyesOpen() {
  let eyes = EyesMotion(began: 100, seed: 7)
  #expect(eyes.face(at: 100).loop == 0 && eyes.face(at: 100).lids == 0)
  #expect(eyes.face(at: 100.4).loop > 0.8 && eyes.face(at: 100.4).lids == 0)
  #expect(eyes.face(at: 100.8).loop == 1 && eyes.face(at: 100.8).lids == 1)
}

@Test func closedEyesStayClosed() {
  var eyes = EyesMotion(began: 0, seed: 7)
  eyes.open(false, at: 30)
  #expect(eyes.face(at: 30.2).lids == 0 && eyes.face(at: 60).lids == 0)
  eyes.open(true, at: 61)
  #expect(eyes.face(at: 61).lids == 0 && eyes.face(at: 61.3).lids == 1)
}

@Test func aKeptPictureWidensTheEyesAtMostEveryTenSeconds() {
  var eyes = EyesMotion(began: 0, seed: 7)
  eyes.widen(at: 5)
  #expect(eyes.face(at: 5.25).wide == 0)
  eyes.widen(at: 12)
  #expect(eyes.face(at: 12.25).wide > 0.9 && eyes.face(at: 13).wide == 0)
  eyes.widen(at: 20)
  #expect(eyes.face(at: 20.25).wide == 0)
}

/// It may stay on for a whole film, so it draws only when something moves, and never misses a move.
@Test func nothingIsDrawnWhileNothingMoves() throws {
  var eyes = EyesMotion(began: 0, seed: 7)
  eyes.widen(at: 40)
  var now = 0.0
  var frames = 0
  while now < 600 {
    let next = try #require(eyes.next(after: now))
    #expect(next > now)
    if next - now > 0.05 {
      let (here, there) = (eyes.face(at: now), eyes.face(at: next - 0.001))
      #expect(abs(here.x - there.x) < 0.01 && abs(here.y - there.y) < 0.01 && here.lids == there.lids && here.wide == there.wide, "from \(now) to \(next): \(here) \(there)")
    }
    now = next
    frames += 1
  }
  #expect(frames < 600 * 8, "\(frames) frames in 10 minutes")
  eyes.isStill = true
  #expect(eyes.next(after: now) == nil)
}
