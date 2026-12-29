// "Step 2 · Stop" under the notch while a walkthrough is on, and "Watching & listening · Stop" while
// Fiever watches along. So the user always knows that Fiever is following them, and can end it with one click. Like the
// Clear pill, it takes a click without making Fiever the active app, so the app in front stays in front.

import AppKit
import SwiftUI

@MainActor
final class StopPill: NSPanel {
  static let height: CGFloat = 26
  /// The "Stop" side. The other side is as wide, or wider when its words are longer than "Step 12".
  static let stopWidth: CGFloat = 66

  static func size(for label: String) -> CGSize {
    CGSize(width: stopWidth + (label.count > 8 ? 148 : label.count > 7 ? 86 : stopWidth), height: height)
  }

  private let name: String
  private let stop: @MainActor () -> Void
  private let hosting: StopPillHostingView

  /// `name`: what is on, for VoiceOver, such as "walkthrough".
  init(_ name: String, stop: @escaping @MainActor () -> Void) {
    self.name = name
    self.stop = stop
    hosting = StopPillHostingView(rootView: StopPillView(label: "", name: name, stop: stop))
    super.init(
      contentRect: CGRect(origin: .zero, size: Self.size(for: "")), styleMask: [.borderless, .nonactivatingPanel],
      backing: .buffered, defer: false)
    level = NSWindow.Level(rawValue: NSWindow.Level.mainMenu.rawValue + 2)
    collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
    isOpaque = false
    backgroundColor = .clear
    hasShadow = false
    hidesOnDeactivate = false
    isReleasedWhenClosed = false
    animationBehavior = .none
    title = name.capitalized  // for VoiceOver; it isn't shown
    contentView = hosting
  }

  override var canBecomeKey: Bool { false }
  override var canBecomeMain: Bool { false }
  override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }

  func show(_ label: String, below notch: CGRect, gap: CGFloat) {
    show(label, at: CGPoint(x: notch.midX - Self.size(for: label).width / 2, y: notch.minY - gap - Self.height), notch)
  }

  /// To the right of a question or a robot's card, below the menu bar so it covers no menus.
  func show(_ label: String, besideCardUnder notch: CGRect) {
    show(label, at: CGPoint(x: notch.midX + QuestionCard.width / 2 + 10, y: notch.minY - 8 - Self.height), notch)
  }

  private func show(_ label: String, at origin: CGPoint, _ notch: CGRect) {
    guard notch.width > 0 else { return }
    hosting.rootView = StopPillView(label: label, name: name, stop: stop)
    let new = CGRect(origin: origin, size: Self.size(for: label))
    // Far away it fades in anew instead of jumping there.
    let isNew = !isVisible || alphaValue == 0 || !frame.intersects(new.insetBy(dx: 0, dy: -40))
    setFrame(new, display: true)
    guard isNew else { return }
    alphaValue = 0
    orderFrontRegardless()
    NSAnimationContext.runAnimationGroup { context in
      context.duration = 0.22
      animator().alphaValue = 1
    }
  }

  func hide() {
    guard isVisible else { return }
    NSAnimationContext.runAnimationGroup { context in
      context.duration = 0.18
      animator().alphaValue = 0
    } completionHandler: { [weak self] in
      Task { @MainActor in
        guard let self, self.alphaValue == 0 else { return }
        self.orderOut(nil)
      }
    }
  }
}

private final class StopPillHostingView: NSHostingView<StopPillView> {
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

/// Internal, not private, only so Snapshots.swift can draw it.
struct StopPillView: View {
  let label: String
  var name = "walkthrough"
  let stop: @MainActor () -> Void
  @State private var hovering = false

  var body: some View {
    HStack(spacing: 0) {
      Text(label)
        .font(.system(size: 12, weight: .semibold).monospacedDigit())
        .foregroundStyle(.white.opacity(0.82))
        .contentTransition(.numericText())
        .frame(maxWidth: .infinity)
      Rectangle().fill(.white.opacity(0.16)).frame(width: 1, height: 14)
      Button(action: stop) {
        Text("Stop")
          .font(.system(size: 12, weight: .semibold))
          .foregroundStyle(.white.opacity(hovering ? 1 : 0.82))
          .frame(width: StopPill.stopWidth)
          .frame(maxHeight: .infinity)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .onHover { hovering = $0 }
      .accessibilityLabel("Stop \(name)")
    }
    .frame(width: StopPill.size(for: label).width, height: StopPill.height)
    .background(.black, in: Capsule())
    // The outline would catch the clicks along the middle of the pill, right where people aim.
    .overlay(Capsule().strokeBorder(.white.opacity(hovering ? 0.22 : 0.12), lineWidth: 1).allowsHitTesting(false))
    .animation(.easeOut(duration: 0.15), value: hovering)
    .animation(.spring(response: 0.35, dampingFraction: 0.8), value: label)
  }
}
