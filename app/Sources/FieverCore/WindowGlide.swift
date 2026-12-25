// How a widget's window changes its size and place without anything on it jumping.
//
// A widget's window is see-through, so its size can't be seen, only what is drawn in it. That gives a
// simple rule: a new size counts at once, with the top left corner staying put, so nothing drawn moves.
// Then the whole window eases to where it belongs. A window at the bottom of the screen that grows:
//
//      before          room first         then it glides up
//    │        │       │ ┌────┐ │         │ ┌────┐ │
//    │ ┌────┐ │       │ │ a  │ │         │ │ a  │ │
//    │ │ a  │ │       │ │    │ │         │ │ b  │ │
//    └─┴────┴─┘       └─┴────┴─┘         └─┴────┴─┘
//                       └────┘ below the screen's edge for a moment
//
// Moving a window is work for macOS alone. Changing its size makes the web page inside draw again, which
// takes a moment, and in an animation that shows.

import CoreGraphics
import Foundation

/// The frame with `target`'s size that keeps `current`'s top left corner (AppKit coordinates).
public func frameWithRoom(for target: CGRect, from current: CGRect) -> CGRect {
  CGRect(x: current.minX, y: current.maxY - target.height, width: target.width, height: target.height)
}

/// One movement of a window, from where it is to where it belongs. It can start while another is going on.
public struct WindowGlide: Equatable, Sendable {
  public static let seconds = 0.38

  public let target: CGRect
  private let offset: CGVector
  private let began: TimeInterval

  /// Nil when there is no way to go: then the window is already in place.
  public init?(from start: CGRect, to target: CGRect, at time: TimeInterval) {
    offset = CGVector(dx: start.minX - target.minX, dy: start.minY - target.minY)
    guard abs(offset.dx) > 0.5 || abs(offset.dy) > 0.5 else { return nil }
    self.target = target
    began = time
  }

  /// Where the window's corner is at `time`: quick at first, then calm.
  public func origin(at time: TimeInterval) -> CGPoint {
    let done = min(max((time - began) / Self.seconds, 0), 1)
    let left = pow(1 - done, 3)
    return CGPoint(x: target.minX + offset.dx * left, y: target.minY + offset.dy * left)
  }

  public func isOver(at time: TimeInterval) -> Bool { time - began >= Self.seconds }
}
