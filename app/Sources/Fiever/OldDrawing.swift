// The last answer's drawing, fading out where it stood while the new one comes in.
//
//   the new answer is being written   take a picture of the old drawing
//   its first sentence starts         put the picture exactly behind the old drawing: nothing changes to the eye
//   the page shows the new drawing    the old one is gone from the page, and its picture fades out
//
// The page can't do this by itself, because the new drawing often stands somewhere else on the screen, and
// a window is in only one place. A web view also draws a moment after its window has moved, so without the
// picture the old drawing would be seen in the new place first.

import AppKit
import WebKit

@MainActor
final class OldDrawing: NSPanel {
  private let picture = NSImageView()
  /// Counts the pictures asked for, so one that comes too late is never shown for the next drawing.
  private var asked = 0
  /// Where to show the picture as soon as it arrives, if `stand` was called first.
  private var pending: (frame: CGRect, behind: Int)?

  init() {
    super.init(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
    level = .floating
    collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
    isOpaque = false
    backgroundColor = .clear
    hasShadow = false
    hidesOnDeactivate = false
    isReleasedWhenClosed = false
    ignoresMouseEvents = true
    animationBehavior = .none
    picture.imageScaling = .scaleAxesIndependently
    contentView = picture
  }

  override var canBecomeKey: Bool { false }
  override var canBecomeMain: Bool { false }

  /// Take the picture. `size` is the window's: the page is taller than what can be seen of it.
  func remember(_ web: WKWebView, size: CGSize) {
    let part = WKSnapshotConfiguration()
    part.rect = CGRect(origin: .zero, size: size)
    part.afterScreenUpdates = false
    picture.image = nil
    pending = nil
    asked += 1
    web.takeSnapshot(with: part) { [weak self, asked] image, _ in
      guard let self, asked == self.asked else { return }
      self.picture.image = image
      if let pending = self.pending, image != nil {
        self.pending = nil
        self.show(at: pending.frame, behind: pending.behind)
      }
    }
  }

  /// Show it where the drawing in it is, behind its window.
  func stand(at frame: CGRect, behind windowNumber: Int) {
    guard picture.image != nil else {
      pending = (frame, windowNumber)
      return
    }
    pending = nil
    show(at: frame, behind: windowNumber)
  }

  private func show(at frame: CGRect, behind windowNumber: Int) {
    setFrame(frame, display: true)
    alphaValue = 1
    order(.below, relativeTo: windowNumber)
  }

  func fadeOut() {
    pending = nil
    guard isVisible else { return forget() }
    let current = asked
    NSAnimationContext.runAnimationGroup { context in
      context.duration = 0.22
      context.timingFunction = CAMediaTimingFunction(name: .easeOut)
      animator().alphaValue = 0
    } completionHandler: { [weak self] in
      MainActor.assumeIsolated {
        if current == self?.asked { self?.forget() }
      }
    }
  }

  func forget() {
    orderOut(nil)
    picture.image = nil
    pending = nil
    asked += 1
  }
}
