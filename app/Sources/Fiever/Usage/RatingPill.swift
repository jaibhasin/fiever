// "How was that?" under the notch, once in a while and only for people who share counts
// (UsageBook.mayAskRating has the rhythm). It says which button was pressed and the kind of answer, and
// nothing about the question.
//
//        ▐████ notch ████▌
//   ( How was that?  Bad  Fine  Good )   ──▶  ( Thanks )  ──▶  gone. Ignored, it goes by itself.
//
// Like the Clear pill, it takes a click without making Fiever the active app, so the keyboard stays in
// the app in front.

import AppKit
import SwiftUI

/// What the pill shows now.
enum RatingAsk: Equatable { case asks, thanks }

@MainActor
final class RatingPill: NSPanel {
  static let size = CGSize(width: 268, height: 30)

  private let rate: @MainActor (String) -> Void
  private let hosting: FirstClickHostingView<RatingPillView>

  init(rate: @escaping @MainActor (String) -> Void) {
    self.rate = rate
    hosting = FirstClickHostingView(rootView: RatingPillView(ask: .asks, rate: rate))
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
    title = "How was that?"  // for VoiceOver; it isn't shown
    contentView = hosting
  }

  override var canBecomeKey: Bool { false }
  override var canBecomeMain: Bool { false }
  override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }

  /// The pointer is on it, so it must not go away now.
  var isPointedAt: Bool { isVisible && frame.contains(NSEvent.mouseLocation) }

  func show(_ ask: RatingAsk, below notch: CGRect, gap: CGFloat) {
    guard notch.width > 0 else { return }
    hosting.rootView = RatingPillView(ask: ask, rate: rate)
    setFrame(
      CGRect(
        x: notch.midX - Self.size.width / 2, y: notch.minY - gap - Self.size.height,
        width: Self.size.width, height: Self.size.height),
      display: true)
    guard !isVisible || alphaValue < 1 else { return }
    if !isVisible { alphaValue = 0 }
    orderFrontRegardless()
    NSAnimationContext.runAnimationGroup { context in
      context.duration = 0.3
      animator().alphaValue = 1
    }
  }

  func hide() {
    guard isVisible else { return }
    NSAnimationContext.runAnimationGroup { context in
      context.duration = 0.25
      animator().alphaValue = 0
    } completionHandler: { [weak self] in
      Task { @MainActor in
        guard let self, self.alphaValue == 0 else { return }
        self.orderOut(nil)
      }
    }
  }
}

/// Internal, not private, only so Snapshots.swift can draw it.
struct RatingPillView: View {
  let ask: RatingAsk
  let rate: @MainActor (String) -> Void
  /// For the snapshot pictures: the button the pointer is on.
  var pointedAt: String?
  @State private var hovered: String?

  var body: some View {
    ZStack {
      if ask == .thanks {
        Text("Thanks").font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.82))
          .padding(.horizontal, 16).frame(maxHeight: .infinity).background(.black, in: Capsule()).overlay(edge)
          .transition(.opacity)
      } else {
        HStack(spacing: 0) {
          Text("How was that?").font(.system(size: 12)).foregroundStyle(.white.opacity(0.6)).padding(.trailing, 6)
          ForEach(["Bad", "Fine", "Good"], id: \.self) { button($0) }
        }
        .padding(.leading, 14)
        .padding(.trailing, 4)
        .frame(maxHeight: .infinity)
        .background(.black, in: Capsule())
        .overlay(edge)
        .transition(.opacity)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .animation(.easeOut(duration: 0.2), value: ask)
  }

  private var edge: some View { Capsule().strokeBorder(.white.opacity(0.12), lineWidth: 1).allowsHitTesting(false) }

  private func button(_ word: String) -> some View {
    let isPointed = (hovered ?? pointedAt) == word
    return Button { rate(word) } label: {
      Text(word)
        .font(.system(size: 12, weight: .semibold))
        .foregroundStyle(.white.opacity(isPointed ? 1 : 0.85))
        .padding(.horizontal, 11)
        .frame(height: 22)
        .background(.white.opacity(isPointed ? 0.18 : 0), in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(.plain)
    .onHover { hovered = $0 ? word : (hovered == word ? nil : hovered) }
    .animation(.easeOut(duration: 0.12), value: isPointed)
    .accessibilityLabel("The answer was \(word.lowercased())")
  }
}
