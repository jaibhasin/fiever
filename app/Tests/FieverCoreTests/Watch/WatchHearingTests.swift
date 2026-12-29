import Testing

@testable import FieverCore

private func sound(_ seconds: Double, loud: Double = 0.2) -> [Int16] {
  (0..<Int(seconds * 16_000)).map { Int16(($0 / 40 % 2 == 0 ? loud : -loud) * 32_767) }
}

/// Feeds it in small bits, as macOS does.
private func hear(_ parts: [[Int16]], with cutter: inout WatchCutter, from start: Double = 0) -> [WatchCutter.Piece] {
  let all = parts.flatMap(\.self)
  return stride(from: 0, to: all.count, by: 320).flatMap { at in
    cutter.hear(Array(all[at..<min(at + 320, all.count)]), at: start + Double(at) / 16_000)
  }
}

private func isNear(_ a: Double, _ b: Double) -> Bool { abs(a - b) < 0.11 }

@Test func silenceIsNeverAPiece() {
  var cutter = WatchCutter()
  let pieces = hear([sound(60, loud: 0)], with: &cutter)
  #expect(pieces.isEmpty)
  let rest = cutter.cut()
  #expect(rest == nil)
}

@Test func aPauseEndsAPieceWithItsOwnTimes() throws {
  var cutter = WatchCutter()
  let pieces = hear([sound(2, loud: 0), sound(5), sound(1, loud: 0), sound(5), sound(1, loud: 0)], with: &cutter, from: 100)
  try #require(pieces.count == 2)
  #expect(isNear(pieces[0].time.from, 101.7) && isNear(pieces[0].time.to, 107.3))
  #expect(isNear(pieces[1].time.from, 107.7) && isNear(pieces[1].time.to, 113.3))
  #expect(isNear(Double(pieces[0].samples.count) / 16_000, pieces[0].time.to - pieces[0].time.from))
}

@Test func shortSentencesStayTogetherUntilALongPause() {
  var cutter = WatchCutter()
  let early = hear([sound(1), sound(0.8, loud: 0), sound(1), sound(0.8, loud: 0)], with: &cutter)
  #expect(early.isEmpty)
  let later = hear([sound(1, loud: 0)], with: &cutter, from: 3.6)
  #expect(later.count == 1)
}

@Test func endlessSoundIsCutAtItsQuietestMoment() throws {
  var cutter = WatchCutter()
  let pieces = hear([sound(12), sound(0.2, loud: 0.02), sound(20)], with: &cutter)
  try #require(pieces.count == 2)
  #expect(isNear(pieces[0].time.to, 12.1))
  #expect(pieces.allSatisfy { $0.samples.count <= 16_000 * 16 })
  // Nothing is lost between two pieces.
  #expect(isNear(pieces[1].time.from, pieces[0].time.to))
}

@Test func aQuestionGetsTheLastWordsToo() throws {
  var cutter = WatchCutter()
  let early = hear([sound(2)], with: &cutter)
  #expect(early.isEmpty)
  let last = cutter.cut()
  let piece = try #require(last)
  #expect(isNear(piece.time.to, 2))
  let rest = cutter.cut()
  #expect(rest == nil)
}

@Test func aGapInTheSoundStartsAgainAtTheRightTime() throws {
  var cutter = WatchCutter()
  _ = hear([sound(2)], with: &cutter)
  let first = hear([sound(2)], with: &cutter, from: 50)
  try #require(first.count == 1)
  #expect(isNear(first[0].time.to, 2))
  let last = cutter.cut()
  #expect(isNear(try #require(last).time.from, 50))
}

/// macOS chooses how much sound comes at once, and it seldom ends on a whole tenth of a second.
@Test(arguments: [320, 341, 533, 1024]) func speechRightAfterAGapIsKept(size: Int) throws {
  var cutter = WatchCutter()
  func play(_ sound: [Int16], from start: Double) -> [WatchCutter.Piece] {
    stride(from: 0, to: sound.count, by: size).flatMap { at in
      cutter.hear(Array(sound[at..<min(at + size, sound.count)]), at: start + Double(at) / 16_000)
    }
  }
  let before = play(sound(2.03), from: 0)
  #expect(before.isEmpty)
  // Nothing comes for 30 seconds, then somebody talks for 5 seconds.
  let after = play(sound(5) + sound(2, loud: 0), from: 32.03)
  try #require(after.count == 2)
  #expect(isNear(after[0].time.from, 0) && isNear(after[0].time.to, 2))
  #expect(isNear(after[1].time.from, 32.03) && after[1].time.to > 37 && after[1].time.to < 37.5)
  #expect(isNear(Double(after[1].samples.count) / 16_000, after[1].time.to - after[1].time.from))
}

@Test func wordsStayInOrderAndKnowTheirTime() {
  var words = WatchWords()
  words.add("second", at: WatchTime(from: 10, to: 20))
  words.add("first", at: WatchTime(from: 0, to: 10))
  words.add("much later", at: WatchTime(from: 300, to: 310))
  #expect(words.all.map(\.text) == ["first", "second", "much later"])
  #expect(words.latest(at: 312).map(\.text) == ["much later"])
  #expect(words.between(15, 40).map(\.text) == ["second"])
}

@Test func missingWordsAreKnownForTwoMinutes() {
  var words = WatchWords()
  #expect(!words.areMissing(at: 10))
  words.miss(WatchTime(from: 50, to: 60))
  // The next stretch works again, and an older one is given up on. Neither brings the lost words back.
  words.add("fine again", at: WatchTime(from: 60, to: 70))
  words.miss(WatchTime(from: 20, to: 30))
  #expect(words.areMissing(at: 71) && words.areMissing(at: 180))
  #expect(!words.areMissing(at: 181))
}

@Test func aLongStretchOfWordsStopsAtTheLimit() {
  var words = WatchWords()
  for minute in 0..<100 { words.add(String(repeating: "a", count: 1000), at: WatchTime(from: Double(minute) * 60, to: Double(minute) * 60 + 50)) }
  #expect(words.between(0, 6000).count == 60)
  #expect(words.between(3600, 6000).first?.from == 3600)
}
