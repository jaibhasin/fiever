// The pages of the first run, and which one to open. Setup/SetupView.swift draws them.
//
//   welcome ──▶ keys ──▶ permissions ──▶ ready
//
// macOS lets an app see the screen only after it is reopened, so the first run can stop in the middle.
// The page to come back to is worked out from what is already done, never saved.

import Foundation

public enum SetupPage: Int, CaseIterable, Comparable, Sendable {
  case welcome, keys, permissions, ready

  public static func < (a: SetupPage, b: SetupPage) -> Bool { a.rawValue < b.rawValue }

  /// Where to begin. `keysAreIn`: the two needed keys are saved.
  public static func first(keysAreIn: Bool, microphone: Bool, accessibility: Bool, screen: Bool) -> SetupPage {
    guard keysAreIn else { return .welcome }
    return microphone && accessibility && screen ? .ready : .permissions
  }

  public var next: SetupPage { SetupPage(rawValue: rawValue + 1) ?? self }
  public var previous: SetupPage? { SetupPage(rawValue: rawValue - 1) }

  /// Whether this page has what it needs. Seeing the screen is useful, but Fiever talks without it.
  public func isDone(keysAreIn: Bool, microphone: Bool, accessibility: Bool) -> Bool {
    switch self {
    case .welcome, .ready: true
    case .keys: keysAreIn
    case .permissions: microphone && accessibility
    }
  }
}
