// "Step 2 · Stop" under the notch while a walkthrough is on, and "Watching · Stop" while Fiever watches
// along. So the user always knows that Fiever is following them, and can end it with one click. Like the
// Clear pill, it takes a click without making Fiever the active app, so the app in front stays in front.

import AppKit
import SwiftUI

@MainActor
final class StopPill: NSPanel {
  static let size = CGSize(width: 132, height: 26)

  private let name: String
  private let stop: @MainActor () -> Void
  private let hosting: StopPillHostingView

  /// `name`: what is on, for VoiceOver, such as "walkthrough".
  init(_ name: String, stop: @escaping @MainActor () -> Void) {
    self.name = name
    self.stop = stop
    hosting = StopPillHostingView(rootView: StopPillView(label: "", name: name, stop: stop))
    super.init(
      contentRect: CGRect(origin: .zero, size: Self.size), styleMask: [.borderless, .nonactivatingPanel],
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
    show(label, at: CGPoint(x: notch.midX - Self.size.width / 2, y: notch.minY - gap - Self.size.height), notch)
  }

  /// To the right of the notch, while a card hangs under it.
  func show(_ label: String, beside notch: CGRect) {
    show(label, at: CGPoint(x: notch.maxX + 10, y: notch.midY - Self.size.height / 2), notch)
  }

  private func show(_ label: String, at origin: CGPoint, _ notch: CGRect) {
    guard notch.width > 0 else { return }
    hosting.rootView = StopPillView(label: label, name: name, stop: stop)
    setFrame(CGRect(origin: origin, size: Self.size), display: true)
    guard !isVisible else { return }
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
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .onHover { hovering = $0 }
      .accessibilityLabel("Stop \(name)")
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(.black, in: Capsule())
    .overlay(Capsule().strokeBorder(.white.opacity(hovering ? 0.22 : 0.12), lineWidth: 1))
    .animation(.easeOut(duration: 0.15), value: hovering)
    .animation(.spring(response: 0.35, dampingFraction: 0.8), value: label)
  }
}
