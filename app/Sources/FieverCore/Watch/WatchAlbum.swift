// The pictures Fiever keeps while it watches along. In memory only: never on disk, never logged, and
// gone the moment watching stops.
//
//   WatchJudge says keep ──▶ add() ──▶ too many? the ones that are missed least go first
//   the user asks        ──▶ latest(3): the last few things that were on
//   "what was on at 4?"  ──▶ between(3:30, 4:30): one picture, or several for a sheet (WatchSheet.swift)
//
// All times are seconds since watching began. What is heard will use the same clock, so words and
// pictures can be put side by side (docs/watching.md).

import Foundation

public struct WatchTime: Codable, Equatable, Sendable {
  public var from: Double
  public var to: Double

  public init(from: Double, to: Double) {
    self.from = from
    self.to = to
  }
}

public struct WatchPicture: Equatable, Sendable {
  public enum Kind: Equatable, Sendable {
    /// Something that held still, such as a slide, by its number in WatchJudge.
    case page(Int)
    /// A moment of a film.
    case shot
  }

  public let kind: Kind
  public let jpeg: Data
  /// When it was on. A page can come back, so there may be several.
  public let times: [WatchTime]

  /// When it was last on.
  public var until: Double { times.last?.to ?? 0 }

  /// The last time it came on before `end`, or the first time if it only came on later.
  public func time(before end: Double) -> WatchTime? { times.last { $0.from <= end } ?? times.first }
}

public struct WatchAlbum: Sendable {
  /// Enough for hours of lectures, or for a film with the last half hour in detail.
  static let most = 200
  static let mostBytes = 60_000_000

  public private(set) var pictures: [WatchPicture] = []
  private var bytes: Int { pictures.reduce(0) { $0 + $1.jpeg.count } }

  public init() {}

  /// Whether add() needs a picture for this page. A page that came back unchanged has one already.
  public func needsPicture(for page: WatchJudge.KeptPage) -> Bool {
    if case .again(let number) = page.keep { return !pictures.contains { $0.kind == .page(number) } }
    return true
  }

  /// A page was on the screen until now. `jpeg` is nil when needsPicture said so.
  public mutating func add(_ page: WatchJudge.KeptPage, until: Double, jpeg: Data?) {
    let number =
      switch page.keep {
      case .new(let number), .replace(let number), .again(let number): number
      }
    // It goes to the end, because `pictures` is in the order things were last on.
    let old = pictures.firstIndex { $0.kind == .page(number) }.map { pictures.remove(at: $0) }
    guard let data = jpeg ?? old?.jpeg else { return }
    let time = WatchTime(from: page.since, to: max(page.since, until))
    pictures.append(WatchPicture(kind: .page(number), jpeg: data, times: (old?.times ?? []) + [time]))
    trim(now: until)
  }

  public mutating func addShot(_ jpeg: Data, at now: Double) {
    pictures.append(WatchPicture(kind: .shot, jpeg: jpeg, times: [WatchTime(from: now, to: now)]))
    trim(now: now)
  }

  /// The last few things that were on, oldest first.
  public func latest(_ count: Int) -> [WatchPicture] { Array(pictures.suffix(count)) }

  /// Everything that was on between these times, in the order it was on then. When nothing was kept there, the one before it, because
  /// that is what was still on.
  public func between(_ from: Double, _ to: Double) -> [WatchPicture] {
    // One second of the clock, such as the one under a picture on a sheet: what came on in it.
    if to - from < 1, let new = pictures.last(where: { $0.times.contains { (from...to).contains($0.from) } }) { return [new] }
    let found = pictures.filter { $0.times.contains { $0.from <= to && $0.to >= from } }
    func isEarlier(_ a: WatchPicture, _ b: WatchPicture, before end: Double) -> Bool {
      (a.time(before: end)?.from ?? 0) < (b.time(before: end)?.from ?? 0)
    }
    if !found.isEmpty { return found.sorted { isEarlier($0, $1, before: to) } }
    let before = pictures.filter { ($0.times.first?.from ?? 0) <= from }.max { isEarlier($0, $1, before: from) }
    return (before ?? pictures.first).map { [$0] } ?? []
  }

  // ---- when it is full ----

  /// Take out what is missed least: a film's moment before a page, one with close neighbours before one
  /// that stands alone, and an old one before a new one. So the last minutes stay detailed, and the
  /// start of a long film is still there in broad strokes. The first and the last always stay.
  private mutating func trim(now: Double) {
    while pictures.count > Self.most || (bytes > Self.mostBytes && pictures.count > 2) {
      var least = 1
      var leastWorth = Double.infinity
      for i in pictures.indices.dropFirst().dropLast() {
        let gap = pictures[i + 1].until - pictures[i - 1].until
        let age = max(0, now - pictures[i].until)
        let isPage = if case .page = pictures[i].kind { true } else { false }
        let worth = max(1, gap) * (isPage ? 6 : 1) / (1 + age / 300)
        if worth < leastWorth { (least, leastWorth) = (i, worth) }
      }
      pictures.remove(at: least)
    }
  }
}
