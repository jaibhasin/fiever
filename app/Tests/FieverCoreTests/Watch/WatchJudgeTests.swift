// Which moments are kept while watching along, on small made-up screens. How well the same rules do on
// lectures, code and films is measured apart, in docs/watching.md.

import Foundation
import Testing

@testable import FieverCore

/// A made-up screen of 384 by 240 dots.
private struct Canvas {
  var pixels: [UInt8]

  init(_ background: (UInt8, UInt8, UInt8) = (255, 255, 255)) {
    pixels = [UInt8](repeating: background.0, count: WatchLook.width * WatchLook.height * 4)
    if background.1 != background.0 || background.2 != background.0 { box(0, 0, WatchLook.width, WatchLook.height, background) }
  }

  mutating func dot(_ x: Int, _ y: Int, _ colour: (UInt8, UInt8, UInt8)) {
    guard x >= 0, x < WatchLook.width, y >= 0, y < WatchLook.height else { return }
    let at = (y * WatchLook.width + x) * 4
    (pixels[at], pixels[at + 1], pixels[at + 2]) = colour
  }

  mutating func box(_ x: Int, _ y: Int, _ width: Int, _ height: Int, _ colour: (UInt8, UInt8, UInt8)) {
    for row in y..<y + height { for column in x..<x + width { dot(column, row, colour) } }
  }

  /// A line of writing: dark strokes whose places depend on `words`, as different sentences do.
  mutating func write(_ words: Int, line: Int, letters: Int = 40, left: Int = 30) {
    for letter in 0..<letters {
      let shape = (words &* 31 &+ letter &* 17 &+ letter * letter) % 7
      for stroke in 0..<3 where (shape >> stroke) & 1 == 0 {
        box(left + letter * 4 + stroke, 20 + line * 14, 1, 7, (20, 20, 20))
      }
      box(left + letter * 4, 20 + line * 14 + shape, 3, 1, (20, 20, 20))
    }
  }

  var look: WatchLook { WatchLook(pixels: pixels)! }
}

/// A slide with a title and `lines` of text.
private func slide(_ number: Int, lines: Int) -> Canvas {
  var canvas = Canvas()
  canvas.write(number * 100, line: 0, letters: 30)
  for line in 0..<lines { canvas.write(number * 100 + line + 1, line: line + 2) }
  return canvas
}

/// A film picture: big areas of colour that belong to shot `number`, with things that move with `time`.
private func filmShot(_ number: Int, _ time: Int) -> WatchLook {
  let palette: [(UInt8, UInt8, UInt8)] = [(200, 60, 40), (40, 90, 200), (60, 170, 70), (230, 200, 90), (120, 60, 150)]
  var canvas = Canvas(palette[number % 5])
  canvas.box(0, 150, 384, 90, palette[(number + 2) % 5])
  for thing in 0..<14 {
    canvas.box((thing * 53 + time * 23) % 370, (thing * 37 + time * 11) % 220, 26, 20, thing % 2 == 0 ? (15, 15, 20) : (245, 240, 230))
  }
  return canvas.look
}

/// The same screen for some seconds. Made once, because making a look takes long in a debug build.
private func stay(_ canvas: Canvas, _ seconds: Int) -> [WatchLook] { Array(repeating: canvas.look, count: seconds) }

/// Everything the judge wanted while it saw `looks`, one a second.
private struct Kept {
  var pages: [(keep: WatchJudge.PageKeep, takenAt: Int, since: Double)] = []
  var shots: [Int] = []
  var judge = WatchJudge()

  init(_ looks: [WatchLook]) {
    var heldAt = 0
    for (second, look) in looks.enumerated() {
      let verdict = judge.see(look, at: Double(second))
      if let page = verdict.keepHeld { pages.append((page.keep, heldAt, page.since)) }
      if verdict.hold { heldAt = second }
      if verdict.keepShot { shots.append(second) }
    }
  }
}

/// One after another: each is a lot of work in a debug build, and other tests watch the clock.
@Suite(.serialized) struct WatchJudgeTests {
  @Test func aSlideThatGrowsIsKeptOnceWhenItIsComplete() {
    let looks = (0..<5).flatMap { stay(slide(1, lines: $0), 4) } + stay(slide(2, lines: 1), 4)
    let kept = Kept(looks)
    #expect(kept.pages.map(\.keep) == [.new(0)])
    // The fifth stage began at 16, and one more look made sure that it holds still.
    #expect(kept.pages.first.map { $0.takenAt >= 16 } == true)
    #expect(kept.pages.first.map { $0.since <= 2 } == true)
    #expect(kept.shots.isEmpty)
  }

  @Test func aBlinkingCursorOrAClockIsNothingNew() {
    let looks = (0..<25).map { second in
      var page = slide(1, lines: 5)
      page.box(200, 90, 1, 8, second % 2 == 0 ? (0, 0, 0) : (255, 255, 255))
      page.write(second, line: 15, letters: 3, left: 350)
      return page.look
    }
    let kept = Kept(looks)
    #expect(kept.pages.isEmpty)
    #expect(kept.shots.isEmpty)
    #expect(kept.judge.lastChange < 5)
  }

  @Test func aFaceBesideTheSlidesDoesNotCount() {
    let looks = (0..<32).map { second in
      var page = slide(1 + second / 8, lines: 4)
      // It sways and talks, on about a twentieth of the screen.
      page.box(300, 150, 72, 72, (70, 80, 100))
      page.box(315 + second * 7 % 13, 160 + second * 5 % 9, 34, 40, (210, 160, 130))
      page.box(325 + second * 7 % 13, 185 + second * 5 % 9, 12, 2 + second * 3 % 8, (110, 40, 40))
      return page.look
    }
    let kept = Kept(looks)
    #expect(kept.pages.map(\.keep) == [.new(0), .new(1), .new(2)])
    #expect(kept.shots.count <= 1)
  }

  @Test func writingTooSlowToSeeIsStillKept() {
    // One letter more each second: no two looks in a row differ by more than a letter.
    let looks = (0..<40).map { second in
      var board = Canvas()
      for line in 0..<4 { board.write(line, line: line, letters: max(0, min(10, second - line * 10))) }
      return board.look
    }
    let wiped = stay(slide(3, lines: 5), 4)
    let kept = Kept(looks + wiped)
    #expect(kept.pages.count == 1)
    #expect(kept.pages.first.map { $0.takenAt >= 32 } == true)
  }

  @Test func anEditorIsRecognisedAfterALookAtTheBrowser() {
    let editor = slide(1, lines: 9)
    let more = slide(1, lines: 10)
    let kept = Kept(stay(editor, 12) + stay(slide(2, lines: 6), 12) + stay(editor, 12) + stay(slide(3, lines: 6), 12) + stay(more, 12) + stay(slide(4, lines: 2), 4))
    #expect(kept.pages.map(\.keep) == [.new(0), .new(1), .again(0), .new(2), .replace(0)])
  }

  @Test func aFilmGivesOnePictureForEachShot() {
    // Shots of eight seconds.
    let kept = Kept((0..<40).map { filmShot($0 / 8, $0) })
    #expect(Set(kept.shots.map { $0 / 8 }) == [0, 1, 2, 3, 4])
    #expect(kept.shots.count <= 7)
  }

  @Test func aFranticTrailerCannotFillTheAlbum() {
    // Another shot every second, for most of a minute.
    let kept = Kept((0..<50).map { filmShot($0, $0) })
    #expect(kept.shots.count <= 50 / Int(WatchJudge.shotEvery) + Int(WatchJudge.shotsInStock) + 1)
    for (one, next) in zip(kept.shots, kept.shots.dropFirst()) { #expect(next - one >= Int(WatchJudge.shotGap)) }
  }

  @Test func aLongShotIsKeptNowAndThen() {
    let kept = Kept((0..<45).map { filmShot(1, $0) })
    #expect((2...4).contains(kept.shots.count))
  }

  @Test func theMomentTheKeysGoDownCountsAsKept() {
    var judge = WatchJudge()
    for second in 0..<10 { _ = judge.see(filmShot(1, second), at: Double(second)) }
    #expect(judge.isFilm)
    _ = judge.see(filmShot(2, 10), at: 10)
    judge.keptLast(at: 10)
    // The same shot goes on: nothing new.
    let next = (11..<16).map { judge.see(filmShot(2, $0), at: Double($0)).keepShot }
    #expect(!next.contains(true))
  }

  @Test func blackScreensAreNoticedAndNeverKept() {
    let black = Canvas((0, 0, 0)).look
    #expect(black.isBlank)
    #expect(black.blackShare == 1)
    #expect(slide(1, lines: 3).look.blackShare < 0.05)
    // A dark film is dark, not black.
    #expect(Canvas((9, 8, 12)).look.blackShare == 0)
    let kept = Kept(stay(slide(1, lines: 4), 6) + Array(repeating: black, count: 10) + stay(slide(2, lines: 4), 4))
    #expect(kept.pages.map(\.keep) == [.new(0)])
  }

  @Test func aLookNeedsTheRightNumberOfDots() {
    #expect(WatchLook(pixels: [1, 2, 3]) == nil)
  }
}
