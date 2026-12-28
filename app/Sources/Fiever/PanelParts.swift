// Small window parts that DrawingPanel and VideoPanel share.
//
// Fiever is never the active app, and macOS normally uses up the first click on such a window just
// to select it. These small classes make the first click count.

import AppKit
import WebKit

final class PanelWebView: WKWebView {
  /// Forward macOS trackpad pinch gestures as wheel events so 3D figures zoom smoothly.
  var forwardPinchZoom = false

  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

  override func magnify(with event: NSEvent) {
    guard forwardPinchZoom else {
      super.magnify(with: event)
      return
    }
    let point = convert(event.locationInWindow, from: nil)
    handlePinchZoom(magnification: Double(event.magnification), at: point)
  }

  /// Hands a pinch to the page as a wheel event over the 3D figure, at this point of the web view.
  ///
  /// `magnification` is how much the fingers spread since the last event: 0.03 means 3% bigger. The
  /// page gets it as percent with `ctrlKey` on, which is how browsers report a pinch, and turns it
  /// into a zoom with limits (panel/src/zoom.ts). Up is negative, as with every wheel event.
  func handlePinchZoom(magnification: Double, at point: CGPoint) {
    guard forwardPinchZoom else { return }
    let deltaY = -magnification * 100
    guard deltaY.isFinite, deltaY != 0 else { return }
    guard bounds.contains(point) else { return }
    let clientX = Double(point.x)
    let clientY = Double(isFlipped ? point.y : bounds.height - point.y)
    let script = """
      const target = document.elementFromPoint(x, y);
      const viewport = (target && target.closest ? target.closest('.oui3-figure-viewport') : null)
        || document.querySelector('.oui3-figure-viewport');
      if (viewport) {
        viewport.dispatchEvent(new WheelEvent('wheel', {
          clientX: x,
          clientY: y,
          deltaY: dy,
          deltaMode: 0,
          ctrlKey: true,
          bubbles: true,
          cancelable: true
        }));
      }
      """
    callAsyncJavaScript(script, arguments: ["x": clientX, "y": clientY, "dy": deltaY], in: nil, in: .page)
  }
}

/// Says where the pointer is over a view, also while another app is in front, and one always is. A web view
/// by itself only hears of the pointer when its window is the one being typed in.
final class PointerWatcher: NSResponder {
  private weak var view: NSView?
  private let report: (CGPoint?) -> Void
  private var last = 0.0

  /// `report` gets points from the view's top left, about 30 times a second at most, and nil when it leaves.
  init(over view: NSView, report: @escaping (CGPoint?) -> Void) {
    self.view = view
    self.report = report
    super.init()
    let options: NSTrackingArea.Options = [.mouseMoved, .mouseEnteredAndExited, .activeAlways, .inVisibleRect]
    view.addTrackingArea(NSTrackingArea(rect: .zero, options: options, owner: self))
  }

  required init?(coder: NSCoder) { return nil }

  override func mouseMoved(with event: NSEvent) {
    guard let view, event.timestamp - last > 0.03 else { return }
    last = event.timestamp
    let point = view.convert(event.locationInWindow, from: nil)
    report(CGPoint(x: point.x, y: view.isFlipped ? point.y : view.bounds.height - point.y))
  }

  override func mouseExited(with event: NSEvent) { report(nil) }
}

final class FirstClickButton: NSButton {
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

/// The strip along the top that moves the window.
final class DragBar: NSView {
  /// The user takes hold of the bar. Whatever moves the window has to let go of it.
  var onGrabbed: () -> Void = {}
  var onMoved: () -> Void = {}

  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

  override func mouseDown(with event: NSEvent) {
    onGrabbed()
    let before = window?.frame.origin
    window?.performDrag(with: event)  // returns when the user lets go
    if window?.frame.origin != before { onMoved() }
  }
}

extension FirstClickButton {
  /// The ✕ in the corner of a panel, with a subtle pill backing so it stays readable on any wallpaper.
  static func close(_ label: String, target: AnyObject, action: Selector) -> FirstClickButton {
    let config = NSImage.SymbolConfiguration(pointSize: 16, weight: .semibold)
    let button = FirstClickButton(
      image: NSImage(systemSymbolName: "xmark.circle.fill", accessibilityDescription: label)?
        .withSymbolConfiguration(config) ?? NSImage(),
      target: target, action: action)
    button.isBordered = false
    button.wantsLayer = true
    button.layer?.cornerRadius = 11
    button.layer?.backgroundColor = NSColor.black.withAlphaComponent(0.32).cgColor
    button.contentTintColor = .white.withAlphaComponent(0.92)
    button.toolTip = "Close"
    button.frame = CGRect(x: 6, y: 4, width: 22, height: 22)
    return button
  }
}
