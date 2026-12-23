// Guided walkthroughs: the helper circles one step of a how-to, the app watches what the user does,
// and reports it once the screen has settled. The helper then shows the next step.
//
//   walk.step ──▶ circle it, "Step 2 · Stop" under the notch, start watching
//   a click, typing, a menu, another app ──▶ WalkTracker waits for the screen to settle
//   settled ──▶ walk.next (a new turn) ──▶ the helper may ask walk.look for one picture ──▶ next walk.step
//   a click while the helper still chooses ──▶ walk.next again, because its picture is out of date
//   walk.end, Esc, the Stop pill, ten minutes away from the Mac ──▶ circles go, watching stops
//
// Only something the user does can finish a step. A window or page that changes by itself can't: a
// browser opens a small window each time the pointer rests on a link.
//
// This file holds the values and the timing rules, with no windows or events, so they can be tested.
// Fiever never clicks: it only watches that something happened. It never reads what was typed.

import CoreGraphics
import Foundation

/// What the user did after a step was circled. Several can come together: a click that opens a menu.
public enum WalkHappening: String, Codable, Equatable, Sendable, CaseIterable {
  case clickedTarget = "clicked_target"
  case clickedElsewhere = "clicked_elsewhere"
  case typed, scrolled, menu, window, page, app
  /// Not something the user did: the step's words aren't on the screen, so it couldn't be circled.
  case missing
}

/// What a step waits for. "type": a click into the circled box alone isn't the step, typing is.
/// The scroll ones: the next button isn't on the screen yet, so the user scrolls the marked area.
public enum WalkWait: String, Codable, Equatable, Sendable {
  case click, type
  case scrollDown = "scroll_down"
  case scrollUp = "scroll_up"

  public var isScroll: Bool { self == .scrollDown || self == .scrollUp }
}

public enum WalkEndReason: String, Codable, Equatable, Sendable {
  case done, stopped
}

/// Why the user ended a walkthrough on the Mac.
public enum WalkStopReason: String, Codable, Equatable, Sendable {
  case esc, button, idle
}

/// A spot on the captured display, 0..1000 from the top left.
public struct WalkPoint: Codable, Equatable, Sendable {
  public var x: Double
  public var y: Double

  public init(x: Double, y: Double) {
    self.x = x
    self.y = y
  }
}

/// A window's frame in points, from the top left of the main display.
public struct WalkFrame: Codable, Equatable, Sendable {
  public var x: Double
  public var y: Double
  public var width: Double
  public var height: Double

  public init(x: Double, y: Double, width: Double, height: Double) {
    self.x = x
    self.y = y
    self.width = width
    self.height = height
  }
}

/// The window in front. The helper uses it only to tell whether a remembered step still fits.
public struct WalkFront: Codable, Equatable, Sendable {
  /// Nil when the user hid that app from Fiever: then the title and frame are left out too.
  public var app: String?
  public var title: String?
  public var frame: WalkFrame?

  public init(app: String? = nil, title: String? = nil, frame: WalkFrame? = nil) {
    self.app = app
    self.title = title
    self.frame = frame
  }
}

/// One step the helper wants circled.
public struct WalkStep: Equatable, Sendable {
  public var walkId: String
  public var step: Int
  public var goal: String
  public var marks: [ScreenMark]
  public var waitFor: WalkWait
  /// What is written on the thing to click, to find it on the screen (WordFinder.swift).
  public var words: String?

  public init(
    walkId: String, step: Int, goal: String, marks: [ScreenMark], waitFor: WalkWait, words: String? = nil
  ) {
    self.walkId = walkId
    self.step = step
    self.goal = goal
    self.marks = marks
    self.waitFor = waitFor
    self.words = words
  }

  /// What the pen draws. A scroll step gets one arrow in the middle of the area to scroll, because a
  /// circle would point at whatever happens to be there.
  public var shownMarks: [ScreenMark] {
    guard waitFor.isScroll else { return marks }
    let area = marks.first ?? ScreenMark(x: 0, y: 0, width: 1000, height: 1000)
    let down = waitFor == .scrollDown
    // A box that runs off the screen means the AI gave its middle, not its corner.
    let middle = { (start: Double, size: Double) in start + size > 1000 ? start : start + size / 2 }
    return [
      ScreenMark(
        x: min(max(middle(area.x, area.width) - 30, 0), 940), y: min(max(middle(area.y, area.height) - 80, 0), 840),
        width: 60, height: 160,
        style: down ? .scrollDown : .scrollUp, label: down ? "Scroll down" : "Scroll up")
    ]
  }
}

/// What the app tells the helper once the screen has settled after the user did something.
public struct WalkReport: Equatable, Sendable {
  public var walkId: String
  public var step: Int
  public var happened: [WalkHappening]
  /// Where a click that missed the circle landed.
  public var at: WalkPoint?
  public var front: WalkFront?

  public init(walkId: String, step: Int, happened: [WalkHappening], at: WalkPoint? = nil, front: WalkFront? = nil) {
    self.walkId = walkId
    self.step = step
    self.happened = happened
    self.at = at
    self.front = front
  }
}

/// Collects what happens during one step and says when the screen has settled enough to look.
///
///   a click        wait 0.8 s for the page to react
///   a menu opens   0.4 s, so the picture shows it open
///   a new window, a new page title, another app   0.9 s
///   typing        1.5 s after the last key, so a whole word or title is in
///   scrolling     0.8 s after the page stops moving. Only on a scroll step
///
/// A new window or page only makes the wait longer after the user did something. It never starts one.
///
/// Each new thing starts the wait again, so a click that opens a page that then loads is seen once,
/// after it has all happened. A wait never goes past 5 s after the first thing, unless the user is
/// still typing or scrolling.
public struct WalkTracker: Equatable, Sendable {
  public static let settle: [WalkHappening: Double] = [
    .clickedTarget: 0.8, .clickedElsewhere: 0.8, .menu: 0.4, .window: 0.9, .page: 0.9, .app: 0.9, .typed: 1.5,
    .scrolled: 0.8,
  ]
  public static let longest = 5.0
  /// The Mac left alone for this long ends the walkthrough. Reading, or moving the mouse, keeps it on.
  public static let idle = 600.0

  public let waitFor: WalkWait
  /// The step was reported and the helper is choosing the next one. Only clicks and keys count now:
  /// the page is still changing because of the step before.
  public let betweenSteps: Bool
  /// Points scrolled before it counts, so a finger resting on the trackpad isn't a scroll.
  public static let leastScroll = 40.0
  /// What happened, in the order it first happened.
  public private(set) var seen: [WalkHappening] = []
  public private(set) var at: WalkPoint?
  private var first: Double?
  private var last: Double?
  /// The last key or scroll, and how long to wait after it. Both go on for as long as the user likes.
  private var ongoing: (at: Double, wait: Double)? { ongoingAt.map { ($0, ongoingWait) } }
  private var ongoingAt: Double?
  private var ongoingWait = 0.0
  private var scrolledSoFar = 0.0
  /// When the user last did anything at all on the Mac.
  private var lastActive: Double

  public init(waitFor: WalkWait, startedAt: Double, betweenSteps: Bool = false) {
    self.waitFor = waitFor
    self.betweenSteps = betweenSteps
    lastActive = startedAt
  }

  /// The user touched the mouse, trackpad or keyboard, for anything.
  public mutating func active(at time: Double) {
    lastActive = max(lastActive, time)
  }

  /// Whether this alone means the user did the step, or went off the path.
  private func finishesStep(_ what: WalkHappening) -> Bool {
    switch what {
    case .clickedElsewhere, .typed: true
    // Into the box they are about to type in, or the page they are about to scroll: not yet.
    case .clickedTarget: waitFor == .click
    // On a typing step it is the box's own list of suggestions.
    case .menu: waitFor == .click && !betweenSteps
    case .scrolled: waitFor.isScroll && !betweenSteps
    case .app: !betweenSteps
    case .window, .page, .missing: false
    }
  }

  /// Something happened at `time` seconds. `at` is where a missed click landed.
  public mutating func note(_ what: WalkHappening, at time: Double, point: WalkPoint? = nil) {
    // What came before the user did anything isn't their doing, so it is forgotten.
    guard first != nil || finishesStep(what) else { return }
    if !seen.contains(what) { seen.append(what) }
    if what == .clickedElsewhere, let point { at = point }
    if what == .typed || what == .scrolled {
      ongoingAt = time
      ongoingWait = Self.settle[what] ?? 0.8
    }
    first = first ?? time
    last = time
  }

  /// The page was scrolled by `points`. It only means something on a scroll step: while looking for a
  /// button to click, people scroll a little all the time.
  public mutating func scroll(by points: Double, at time: Double) {
    guard waitFor.isScroll else { return }
    scrolledSoFar += abs(points)
    if scrolledSoFar >= Self.leastScroll { note(.scrolled, at: time) }
  }

  /// Whether what happened is the step done, or the user going off the path.
  public var counts: Bool { first != nil }

  /// When to report, in the same seconds as note(), or nil while nothing counts yet.
  public var due: Double? {
    guard let first, let last else { return nil }
    let wait = seen.map { Self.settle[$0] ?? 0.8 }.max() ?? 0.8
    let settled = last + wait
    if let ongoing, settled > first + Self.longest {
      // Still typing or scrolling: wait for the pause, however long the title or the page.
      return max(first + Self.longest, ongoing.at + ongoing.wait)
    }
    return min(settled, first + Self.longest)
  }

  /// Nobody has touched the Mac for ten minutes: the user has left the walkthrough.
  public func isIdle(at time: Double) -> Bool {
    first == nil && time - lastActive >= Self.idle
  }

  public func report(walkId: String, step: Int, front: WalkFront?) -> WalkReport {
    WalkReport(walkId: walkId, step: step, happened: seen, at: seen.contains(.clickedElsewhere) ? at : nil, front: front)
  }
}

/// Whether a click lands on one of the circled spots. Both in AppKit's global screen points.
/// A good deal of room around each circle counts: the loop is bigger than its button, and the
/// AI places it from a picture, so it can sit a little off.
public func walkClickHits(_ point: CGPoint, targets: [CGRect], padding: Double = 40) -> Bool {
  targets.contains { $0.insetBy(dx: -padding, dy: -padding).contains(point) }
}
