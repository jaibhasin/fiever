// One look at the screen while Fiever watches along: a copy of 384 by 240 dots, and what can be told
// from it without understanding the picture.
//
//   the whole screen ──▶ 384 x 240 dots ──▶ 96 x 60 cells   did the text or picture in this spot change?
//                                      └──▶ their colours    is this another shot of the film?
//
// Where it fits: WatchJudge (WatchJudge.swift) compares looks, once a second. A look is kept in memory
// only, and is too small to read. There is no macOS code here, so the rules can be measured anywhere.

import Foundation

public struct WatchLook: Equatable, Sendable {
  public static let width = 384
  public static let height = 240
  /// A cell is 4 by 4 dots, about 15 points of the screen: one or two letters of ordinary text.
  static let side = 4
  static let columns = width / side
  static let rows = height / side
  static let cells = columns * rows

  /// Brightness of every dot, 0 to 255. The dots of one cell stand together, which makes comparing quick.
  let light: [UInt8]
  /// Cells that show something: text, an edge, a line. The rest are plain background.
  let detailed: [Bool]
  /// The mean red, green and blue of each cell.
  let colours: [UInt8]
  /// Nothing to see: a black or empty screen, such as between two scenes of a film.
  let isBlank: Bool

  /// `pixels` has four bytes per dot (red, green, blue, unused), row by row from the top.
  public init?(pixels: [UInt8]) {
    guard pixels.count == Self.width * Self.height * 4 else { return nil }
    let size = Self.side * Self.side
    var light = [UInt8](repeating: 0, count: Self.width * Self.height)
    var detailed = [Bool](repeating: false, count: Self.cells)
    var colours = [UInt8](repeating: 0, count: Self.cells * 3)
    for cell in 0..<Self.cells {
      let left = cell % Self.columns * Self.side
      let top = cell / Self.columns * Self.side
      var (low, high) = (255, 0)
      var (red, green, blue) = (0, 0, 0)
      for dot in 0..<size {
        let at = ((top + dot / Self.side) * Self.width + left + dot % Self.side) * 4
        let (r, g, b) = (Int(pixels[at]), Int(pixels[at + 1]), Int(pixels[at + 2]))
        red += r
        green += g
        blue += b
        // The usual weights for how bright red, green and blue look, in 256ths.
        let bright = Int(Self.lifted[(r * 77 + g * 150 + b * 29) >> 8])
        light[cell * size + dot] = UInt8(bright)
        low = min(low, bright)
        high = max(high, bright)
      }
      detailed[cell] = high - low >= Self.contrast
      colours[cell * 3] = Self.lifted[red / size]
      colours[cell * 3 + 1] = Self.lifted[green / size]
      colours[cell * 3 + 2] = Self.lifted[blue / size]
    }
    self.light = light
    self.detailed = detailed
    self.colours = colours
    isBlank = detailed.count { $0 } < Self.cells / 200
  }

  /// How far apart the darkest and the lightest dot of a cell must be to count as detail.
  private static let contrast = 14
  /// How much a cell's dots must differ, on average, to count as changed. Video compression alone
  /// makes them differ by 1 to 3.
  private static let difference = 6

  /// Dark tones pulled apart, the way eyes see them. Without this, a night scene seems to stand still.
  private static let lifted: [UInt8] = (0...255).map { (tone: Int) -> UInt8 in
    let base = 24.0
    let range = (255 + base).squareRoot() - base.squareRoot()
    return UInt8(((Double(tone) + base).squareRoot() - base.squareRoot()) / range * 255)
  }

  /// Whether this cell shows something else than in `other`.
  func cell(_ cell: Int, differsFrom other: WatchLook) -> Bool {
    let size = Self.side * Self.side
    var sum = 0
    for dot in cell * size..<(cell + 1) * size { sum += abs(Int(light[dot]) - Int(other.light[dot])) }
    return sum >= Self.difference * size
  }

  /// How different the colours are inside `area`: 0 for the same picture. Two moments of one film shot
  /// are mostly below 1, two shots mostly above 2, because colours stay while things move.
  func colourDistance(to other: WatchLook, in area: [Bool]) -> Float {
    // A night scene is made brighter first, both looks by the same amount. Otherwise all of it is
    // "nearly black", and every shot looks like the one before.
    var (ours, theirs, total) = (0, 0, 0)
    for cell in 0..<Self.cells where area[cell] {
      for part in 0..<3 {
        ours += Int(colours[cell * 3 + part])
        theirs += Int(other.colours[cell * 3 + part])
      }
      total += 3
    }
    guard total > 0 else { return 0 }
    let gain = min(4, max(1, 110 * Float(total) / Float(max(ours, theirs, 1))))
    let brighter = (0...255).map { UInt8(min(255, Float($0) * gain)) }

    // Where the colours are, in blocks of 6 by 6 cells...
    let across = 16
    var here = [Int](repeating: 0, count: across * 10 * 3)
    var there = here
    // ...and how much there is of each of 64 colours (four steps each of red, green and blue).
    var shares = [Int](repeating: 0, count: 64)
    func shade(_ colours: [UInt8], _ at: Int) -> Int {
      Int(brighter[Int(colours[at])] >> 6) << 4 | Int(brighter[Int(colours[at + 1])] >> 6) << 2 | Int(brighter[Int(colours[at + 2])] >> 6)
    }
    for cell in 0..<Self.cells where area[cell] {
      let block = cell / Self.columns / 6 * across + cell % Self.columns / 6
      let at = cell * 3
      for part in 0..<3 {
        here[block * 3 + part] += Int(brighter[Int(colours[at + part])])
        there[block * 3 + part] += Int(brighter[Int(other.colours[at + part])])
      }
      shares[shade(colours, at)] += 1
      shares[shade(other.colours, at)] -= 1
    }
    var apart = 0
    for block in 0..<across * 10 * 3 { apart += abs(here[block] - there[block]) }
    let moved = shares.reduce(0) { $0 + abs($1) }
    return Float(apart) / Float(total) / 40 + Float(moved) * 3 / Float(total * 2) / 0.45
  }

  /// How much of the screen is pure black, 0 to 1. A player that is protected against copying comes out
  /// like this in every screenshot.
  public var blackShare: Double {
    let size = Self.side * Self.side
    let black = (0..<Self.cells).count { cell in
      (cell * size..<(cell + 1) * size).allSatisfy { light[$0] <= 1 }
    }
    return Double(black) / Double(Self.cells)
  }
}
