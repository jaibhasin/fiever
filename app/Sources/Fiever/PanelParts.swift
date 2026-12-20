// Small window parts that DrawingPanel and VideoPanel share.
//
// Fiever is never the active app, and macOS normally uses up the first click on such a window just
// to select it. These small classes make the first click count.

import AppKit
import WebKit

final class PanelWebView: WKWebView {
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

final class FirstClickButton: NSButton {
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

/// The strip along the top that moves the window.
final class DragBar: NSView {
  var onMoved: () -> Void = {}

  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

  override func mouseDown(with event: NSEvent) {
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
