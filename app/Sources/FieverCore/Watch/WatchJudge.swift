// Decides which moments of a video are worth a picture, from one small look a second (WatchLook.swift).
//
// Where it fits: WatchTogether (the app) hands it every look and does what it answers. It never sees a
// real picture, runs no AI and costs nothing. docs/watching.md explains the rules with pictures, and
// how they were measured.
//
// A screen can hold two kinds of things at the same time, and each needs its own rule:
//
//   what holds still (slides, code, a board)          what never does (a film, a face, a game)
//   ─────────────────────────────────────────         ─────────────────────────────────────────
//   A page grows bit by bit. Hold on to its           Compare the colours with the last picture kept.
//   newest look, and keep that one only when          A new shot looks different. The same shot, a
//   the page goes: the finished slide, once.          moment later, doesn't.
//
// Which kind a spot belongs to is told by its heat: how often it has changed lately.

import Foundation

public struct WatchJudge: Sendable {
  /// What to do with the real pictures after one look, in this order.
  public struct Verdict: Equatable, Sendable {
    /// The page has gone. Keep the picture that was on hold.
    public var keepHeld: KeptPage?
    /// This look's picture is the best one so far of the page that is on: hold on to it.
    public var hold = false
    /// Nothing is on hold any more: the page has gone, and what came instead never holds still.
    public var letGo = false
    /// Keep this look's picture now: a new shot of a film.
    public var keepShot = false
  }

  /// A page that was on the screen from `since` until the look before this one.
  public struct KeptPage: Equatable, Sendable {
    public let keep: PageKeep
    public let since: Double
  }

  /// How a page goes into the album. Pages are numbered from 0.
  public enum PageKeep: Equatable, Sendable {
    case new(Int)
    /// A page kept before, with something added: the new picture shows all the old one did.
    case replace(Int)
    /// A page kept before, unchanged: no picture needed, only the times it was on.
    case again(Int)
  }

  // ---- the numbers, all measured (docs/watching.md) ----

  /// A spot's heat halves in this many seconds. Each change adds 1.
  static let coolingSeconds = 15.0
  /// Hotter than this, a spot counts less and less towards a page: a face, captions, a clock.
  static let warm: Float = 2.5
  /// A spot is moving when it changed just now, and at least once shortly before.
  static let moving: Float = 1.8
  /// This many new cells make the page's newer look better than the one on hold: about one word.
  static let news: Float = 8
  /// Something of the page is gone when this many of its cells have changed: a line of text, a menu.
  /// On a nearly empty page a tenth of what it showed is enough.
  static let gone: Float = 20
  /// When only part of a page goes, the next picture waits this long. A whole new page needn't.
  static let partGap = 5.0
  /// A page whose spots are hot waits this many seconds for each degree, at most 12.
  static let heatGap = 1.0
  /// Above this share of moving cells, the screen has no page to hold on to.
  static let restless = 0.4
  /// A film, a face or a game is on when at least this share of the screen moves.
  static let filmShare = 0.03
  static let bigFilmShare = 0.25
  /// From this share on, the moment the user presses the keys is kept too (isFilm).
  static let watchedShare = 0.1
  /// How different the colours of a new shot are. See WatchColours.distance.
  static let newShot: Float = 1.6
  /// A film gets one picture in this many seconds on average, with up to `shotsInStock` in quick
  /// succession. A small one beside a page gets fewer.
  static let shotEvery = 4.0
  static let shotsInStock = 5.0
  static let shotGap = 2.0
  static let smallShotGap = 20.0
  /// A picture now and then of a film that goes on and on without a cut, such as a match.
  static let longShot = 20.0
  /// How many pages back a page is recognised, such as an editor after a look at the browser.
  static let remembered = 40

  /// A page that was kept, to recognise it later.
  private struct Page: Sendable {
    let number: Int
    var look: WatchLook
    /// The spots that held still. A face beside the slides says nothing about which slide it is.
    var still: [Bool]
  }

  /// When the screen last changed by more than a clock or a blinking cursor. For stopping by itself.
  public private(set) var lastChange = 0.0
  /// Something as big as a film moves right now, so the screen in a few seconds shows something else.
  public private(set) var isFilm = false

  private var last: WatchLook?
  private var lastAt = 0.0
  private var heat = [Float](repeating: 0, count: WatchLook.cells)
  /// The page's best look so far, and for how many looks in a row each cell has differed from it.
  private var held: WatchLook?
  private var away = [UInt8](repeating: 0, count: WatchLook.cells)
  private var heldSince = 0.0
  private var pages: [Page] = []
  private var pageCount = 0
  private var pageKeptAt = -Double.infinity
  private var shot: WatchLook?
  private var shotAt = -Double.infinity
  private var shotStock = shotsInStock
  /// The last look showed a new shot already.
  private var shotIsNew = false

  public init() {}

  /// The next look, taken `at` seconds after watching began.
  public mutating func see(_ look: WatchLook, at now: Double) -> Verdict {
    var verdict = Verdict()
    guard let before = last else {
      last = look
      lastAt = now
      lastChange = now
      return verdict
    }

    // 1. What moved since the last look, and how hot each spot is.
    let passed = max(0, now - lastAt)
    let cooling = Float(pow(0.5, passed / Self.coolingSeconds))
    var moved = [Bool](repeating: false, count: WatchLook.cells)
    var film = moved
    var (movedCount, filmCount) = (0, 0)
    var stir: Float = 0
    for cell in 0..<WatchLook.cells {
      moved[cell] = look.cell(cell, differsFrom: before)
      heat[cell] = heat[cell] * cooling + (moved[cell] ? 1 : 0)
      if moved[cell] {
        movedCount += 1
        stir += weight(cell)
      }
      if heat[cell] >= Self.moving {
        film[cell] = true
        filmCount += 1
      }
    }
    last = look
    lastAt = now
    if Float(movedCount) >= Self.gone { lastChange = now }
    let movedShare = Double(movedCount) / Double(WatchLook.cells)
    // Between two pages, or while a drawing moves, no look is worth holding on to.
    let isCalm = stir < Self.gone && movedShare < Self.restless && !look.isBlank

    // 2. The page: is something new on it, or is something gone?
    if let page = held {
      let change = compare(look, with: page, moved: moved)
      if change.gone > max(Self.news, min(Self.gone, change.shown / 10)) {
        // A page that changes all the time, such as code that scrolls as it is typed, waits longer.
        let patience = max(change.gone > change.shown / 2 ? 0 : Self.partGap, min(12, Self.heatGap * Double(change.heat)))
        if now - pageKeptAt >= patience, now - heldSince >= 2 {
          verdict.keepHeld = KeptPage(keep: keep(page, at: now), since: heldSince)
        }
        held = nil
        verdict.letGo = true
      } else if change.new >= Self.news, isCalm {
        let since = heldSince
        hold(look, at: now)
        heldSince = since
        verdict.hold = true
      }
    }
    if held == nil, isCalm {
      hold(look, at: now)
      verdict.hold = true
      verdict.letGo = false
    }

    // 3. The film: is this another shot?
    shotStock = min(Self.shotsInStock, shotStock + passed / Self.shotEvery)
    let filmShare = Double(filmCount) / Double(WatchLook.cells)
    isFilm = min(movedShare, filmShare) >= Self.watchedShare
    guard movedShare >= Self.filmShare, filmShare >= Self.filmShare, !look.isBlank else {
      shotIsNew = false
      return verdict
    }
    let big = filmShare >= Self.bigFilmShare
    let waited = now - shotAt
    let wasNew = shotIsNew
    shotIsNew = shot.map { look.colourDistance(to: $0, in: film) >= Self.newShot } ?? true
    // The second look at a shot is the better one: a fade has ended, and a flash is over.
    let isDue = shotIsNew && wasNew && shotStock >= 1 && waited >= (big ? Self.shotGap : Self.smallShotGap)
    if isDue || big && waited >= Self.longShot {
      verdict.keepShot = true
      shot = look
      shotAt = now
      shotStock = max(0, shotStock - 1)
      shotIsNew = false
    }
    return verdict
  }

  /// A picture was kept for another reason: the user pressed the keys. The same shot isn't kept again.
  public mutating func keptLast(at now: Double) {
    shot = last
    shotAt = now
    shotIsNew = false
  }

  // ---- pages ----

  private mutating func hold(_ look: WatchLook, at now: Double) {
    held = look
    heldSince = now
    away = [UInt8](repeating: 0, count: WatchLook.cells)
  }

  /// How much a cell says about the page. A spot that keeps changing says almost nothing.
  private func weight(_ cell: Int) -> Float {
    guard heat[cell] > Self.warm else { return 1 }
    let cool = Self.warm / heat[cell]
    return cool * cool * cool
  }

  /// `shown`: how much the page showed. `gone`: how much of that has gone. `new`: how much has come and
  /// holds still. `heat`: how hot the spots that changed are, on average.
  private mutating func compare(
    _ look: WatchLook, with page: WatchLook, moved: [Bool]
  ) -> (shown: Float, gone: Float, new: Float, heat: Float) {
    var (shown, gone, new, sum, count): (Float, Float, Float, Float, Float) = (0, 0, 0, 0, 0)
    for cell in 0..<WatchLook.cells {
      let weight = weight(cell)
      if page.detailed[cell] { shown += weight }
      guard look.cell(cell, differsFrom: page) else {
        away[cell] = 0
        continue
      }
      away[cell] = min(away[cell], 200) + 1
      // One look can catch a page in the middle of a change. Two in a row are sure.
      guard away[cell] >= 2 else { continue }
      if page.detailed[cell] { gone += weight }
      if !moved[cell] { new += weight }
      sum += heat[cell]
      count += 1
    }
    return (shown, gone, new, count > 0 ? sum / count : 0)
  }

  /// Give the page a number, or find that it was kept before.
  private mutating func keep(_ look: WatchLook, at now: Double) -> PageKeep {
    pageKeptAt = now
    let still = heat.map { $0 <= Self.warm }
    for i in pages.indices.reversed() {
      let page = pages[i]
      var (detail, seen, gone, new) = (0, 0, 0, 0)
      for cell in 0..<WatchLook.cells {
        let was = page.look.detailed[cell]
        if was || look.detailed[cell] { detail += 1 }
        guard still[cell], page.still[cell] else { continue }
        if was || look.detailed[cell] { seen += 1 }
        guard look.cell(cell, differsFrom: page.look) else { continue }
        if was { gone += 1 } else { new += 1 }
      }
      // Most of what they show must have held still, or there is too little to go by.
      guard seen >= 40, seen * 10 >= detail * 7, Float(gone) <= Self.news else { continue }
      pages[i].look = look
      pages[i].still = still
      return Float(new) <= Self.news ? .again(page.number) : .replace(page.number)
    }
    pages.append(Page(number: pageCount, look: look, still: still))
    if pages.count > Self.remembered { pages.removeFirst() }
    pageCount += 1
    return .new(pageCount - 1)
  }
}
