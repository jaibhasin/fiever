// Everything Fiever has on the screen, as one list.
//
// Where it fits: drawings, the video and build cards are three classes, because they work very
// differently inside. To the user they are all just "widgets". This class is the one place that treats
// them the same, so nothing else has to know that there are three kinds.
//
//   DrawingPanel ─┐
//   VideoPanel   ─┼──▶ WidgetDesk ──▶ windowNumbers   they may be in the AI's snapshots
//   WidgetPanel  ─┘               └─▶ list(on:)       ids, titles and places, sent with each question

import AppKit
import FieverCore

@MainActor
final class WidgetDesk {
  private let drawing: DrawingPanel
  private let video: VideoPanel
  private let live: WidgetPanel

  init(drawing: DrawingPanel, video: VideoPanel, live: WidgetPanel) {
    self.drawing = drawing
    self.video = video
    self.live = live
  }

  /// The windows of every open widget, as macOS numbers them.
  var windowNumbers: [Int] {
    drawing.visibleWindowNumbers + [video, live].filter(\.isVisible).map(\.windowNumber)
  }

  /// Every open widget, with its place on `display` (a screen's frame) if it is there.
  func list(on display: CGRect?) -> [OpenWidget] {
    var all = drawing.openParts.map { ($0.widget, $0.frame) }
    if let open = video.open { all.append((open, video.frame)) }
    all += live.open.map { ($0, live.frame) }  // the cards share one window
    return all.map { widget, frame in
      var placed = widget
      placed.box = display.flatMap { boxOnDisplay(frame, $0) }
      return placed
    }
  }
}
