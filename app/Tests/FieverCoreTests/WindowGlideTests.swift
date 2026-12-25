import CoreGraphics
import Testing

@testable import FieverCore

@Test func roomIsAddedBelowSoNothingDrawnMoves() {
  let current = CGRect(x: 20, y: 20, width: 440, height: 220)
  let target = CGRect(x: 20, y: 20, width: 440, height: 400)  // a bottom corner: it grows upwards
  let start = frameWithRoom(for: target, from: current)
  #expect(start.size == target.size)
  #expect(start.minX == current.minX)
  #expect(start.maxY == current.maxY)
}

@Test func aWindowThatHangsFromTheTopHasNowhereToGlide() {
  let current = CGRect(x: 900, y: 600, width: 540, height: 220)
  let target = CGRect(x: 900, y: 420, width: 540, height: 400)
  #expect(frameWithRoom(for: target, from: current) == target)
  #expect(WindowGlide(from: frameWithRoom(for: target, from: current), to: target, at: 0) == nil)
}

@Test func aGlideStartsWhereTheWindowIsAndEndsWhereItBelongs() throws {
  let start = CGRect(x: 20, y: -160, width: 440, height: 400)
  let target = CGRect(x: 20, y: 20, width: 440, height: 400)
  let glide = try #require(WindowGlide(from: start, to: target, at: 10))
  #expect(glide.origin(at: 10) == start.origin)
  #expect(glide.origin(at: 10 + WindowGlide.seconds) == target.origin)
  #expect(!glide.isOver(at: 10.1))
  #expect(glide.isOver(at: 11))
  #expect(glide.origin(at: 99) == target.origin)  // a late frame never overshoots
}

@Test func aGlideNeverGoesBackAndItsStepsGetSmaller() throws {
  let glide = try #require(
    WindowGlide(from: CGRect(x: 0, y: -180, width: 10, height: 10), to: CGRect(x: 0, y: 0, width: 10, height: 10), at: 0))
  let steps = (0..<23).map { glide.origin(at: Double($0 + 1) / 60).y - glide.origin(at: Double($0) / 60).y }
  #expect(steps.allSatisfy { $0 >= 0 })
  #expect(zip(steps, steps.dropFirst()).allSatisfy { $0 >= $1 })
}
