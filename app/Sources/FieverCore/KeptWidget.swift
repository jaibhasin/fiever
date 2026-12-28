// A widget that the AI wrote for the user and Fiever keeps: a to-do list, a game, a calculator.
//
// Where it fits: the helper writes, checks and saves them (helper/src/widgets), one web page runs any of them
// (panel/src/widget/page.ts), and KeptWidgets.swift gives each its own window. Here is what a window has to know
// and decide, without any window in it. The app knows nothing about what is in a widget: `program` and `state` are
// text that only passes through.

import CoreGraphics
import Foundation

public struct KeptWidget: Equatable, Sendable {
  public var id: String
  /// What the user calls it, such as "Shopping list".
  public var name: String
  /// How it looks and works, in OpenUI Lang.
  public var program: String
  /// JSON: values to put into it. Nil leaves what is in it alone.
  public var state: String?
  /// The AI is still writing it, so it can be seen but not used.
  public var writing: Bool
  /// It asked Fiever something, and that isn't over. Nil: it can be used.
  public var waiting: Waiting?
  public var reset: Bool

  public struct Waiting: Codable, Equatable, Sendable {
    /// Nothing in it can be pressed.
    public var locked: Bool
    /// Why it didn't work. Nil while Fiever is thinking.
    public var failed: String?

    public init(locked: Bool, failed: String? = nil) {
      self.locked = locked
      self.failed = failed
    }
  }

  public init(id: String, name: String, program: String, state: String? = nil, writing: Bool, waiting: Waiting? = nil, reset: Bool = false) {
    self.id = id
    self.name = name
    self.program = program
    self.state = state
    self.writing = writing
    self.waiting = waiting
    self.reset = reset
  }

  /// This widget after another message about it. A change by voice brings only the values that changed.
  public func updated(with new: KeptWidget) -> KeptWidget {
    var next = new
    if !new.reset { next.state = mergedState(state, new.state) }
    return next
  }
}

/// One line in the notch's list of the user's widgets.
public struct WidgetName: Codable, Equatable, Identifiable, Sendable {
  public var id: String
  public var name: String
  public var pinned: Bool

  public init(id: String, name: String, pinned: Bool = false) {
    self.id = id
    self.name = name
    self.pinned = pinned
  }

  private enum CodingKeys: String, CodingKey { case id, name, pinned }

  public init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    self.init(
      id: try box.decode(String.self, forKey: .id), name: try box.decode(String.self, forKey: .name),
      pinned: try box.decodeIfPresent(Bool.self, forKey: .pinned) ?? false)
  }

  public func encode(to encoder: any Encoder) throws {
    var box = encoder.container(keyedBy: CodingKeys.self)
    try box.encode(id, forKey: .id)
    try box.encode(name, forKey: .name)
    if pinned { try box.encode(true, forKey: .pinned) }
  }
}

/// Two JSON objects as one. The values in `new` win.
func mergedState(_ old: String?, _ new: String?) -> String? {
  guard let old, let new else { return new ?? old }
  let read = { (text: String) in (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any] }
  guard let before = read(old), let change = read(new),
    let both = try? JSONSerialization.data(withJSONObject: before.merging(change) { $1 }, options: .sortedKeys)
  else { return new }
  return String(decoding: both, as: UTF8.self)
}

/// How wide the window of a kept widget is. The page's card is 36 points narrower, for its shadow.
public func keptWidgetWidth(_ size: WidgetSize) -> CGFloat {
  switch size {
  case .small: 356
  case .medium: 416
  case .large: 556
  }
}

/// Where the window opens: with its top left corner where the user last had it, if that is still on a display,
/// and otherwise in the corner of `screen` that covers the least of `taken`.
public func keptWidgetFrame(
  size: CGSize, last: CGPoint?, screens: [CGRect], screen: CGRect, taken: [CGRect]
) -> (frame: CGRect, corner: WidgetCorner?) {
  if let last {
    let there = CGRect(x: last.x, y: last.y - size.height, width: size.width, height: size.height)
    // Enough of its top must show, or nobody could drag it back.
    let top = CGRect(x: there.minX, y: there.maxY - 40, width: there.width, height: 40)
    if let on = screens.first(where: { $0.intersection(top).width >= size.width / 2 && $0.intersects(top) }) {
      return (CGRect(x: there.minX, y: max(there.minY, on.minY), width: size.width, height: size.height), nil)
    }
  }
  let corner = orderedCorners(avoiding: taken, widgetSize: size, in: screen).first ?? .topRight
  return (widgetFrame(corner: corner, size: size, in: screen), corner)
}

/// What a widget wants from Fiever. The window keeps it until the helper has it, so a helper that stops at that very
/// moment hears it from the next one.
public enum WidgetRequest: Equatable, Sendable {
  /// The program asks, in its own words.
  case asked(String)
  /// The user pressed "Try again".
  case retry
}
