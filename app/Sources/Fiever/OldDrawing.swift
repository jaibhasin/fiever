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
    asked += 1
    web.takeSnapshot(with: part) { [weak self, asked] image, _ in
      if asked == self?.asked { self?.picture.image = image }
    }
  }

  /// Show it where the drawing in it is.
  func stand(at frame: CGRect) {
    guard picture.image != nil else { return }
    setFrame(frame, display: true)
    alphaValue = 1
    orderFrontRegardless()
  }

  func fadeOut() {
    guard isVisible else { return forget() }
    NSAnimationContext.runAnimationGroup { context in
      context.duration = 0.22
      context.timingFunction = CAMediaTimingFunction(name: .easeOut)
      animator().alphaValue = 0
    } completionHandler: { [weak self] in
      MainActor.assumeIsolated { self?.forget() }
    }
  }

  func forget() {
    orderOut(nil)
    picture.image = nil
    asked += 1
  }
}
