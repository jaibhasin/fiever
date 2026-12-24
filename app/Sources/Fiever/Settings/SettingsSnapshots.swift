// Photographs the Settings window, every pane in light and dark, for Snapshots.swift. The window is a
// real one on a real screen, because its glass, switches and menus can't be drawn any other way.
// The keys in the pictures are made up. Nothing here runs in normal use.

import AppKit
import FieverCore
import SwiftUI

@MainActor
enum SettingsSnapshots {
  static func render(to folder: URL) {
    let app = NSApplication.shared
    app.setActivationPolicy(.regular)
    app.finishLaunching()
    // `swift run` has no app bundle to find the icon in.
    if let icon = NSImage(contentsOfFile: "Resources/AppIcon.icns") { app.applicationIconImage = icon }
    for (look, name) in [("light", NSAppearance.Name.aqua), ("dark", .darkAqua)] {
      for (shot, model) in shots {
        let window = SettingsWindow.make(model)
        photograph(window, "settings-\(shot)-\(look)", appearance: name, in: folder) { SettingsWindow.bringUp(window, model) }
      }
      for (shot, model) in firstRun {
        let window = SetupWindow.make(model)
        photograph(window, "first-run-\(shot)-\(look)", appearance: name, in: folder) { window.makeKeyAndOrderFront(nil) }
      }
      // The real window of "How was that?", as NotchPanel shows it.
      let pill = RatingPill(rate: { _ in })
      photograph(pill, "rating-window-\(look)", appearance: name, in: folder) {
        pill.show(.asks, below: CGRect(x: 400, y: 600, width: 180, height: 32), gap: 8)
      }
      // It opens as a sheet, which can't be photographed without its window, so it gets one of its own.
      for (shot, open) in [("usage-list", nil), ("usage-list-open", "Answers")] {
        let list = NSWindow(contentViewController: NSHostingController(rootView: UsageDetails(open: open)))
        list.title = "What's shared"
        photograph(list, "first-run-9-\(shot)-\(look)", appearance: name, in: folder) { list.makeKeyAndOrderFront(nil) }
      }
    }
  }

  private static let keys = ApiKeys(
    sarvam: "made-up-sarvam-key-3f9a", openai: "made-up-openai-key-k2Qd", brave: "made-up-brave-key-T81c")
  private static let fine: [KeyService: KeyResult] = [
    .sarvam: .works, .openai: .works, .brave: .works, .anthropic: .missing, .fish: .missing,
  ]
  private static let nothing = Dictionary(uniqueKeysWithValues: KeyService.allCases.map { ($0, KeyResult.missing) })
  private static let second = nothing.merging([.sarvam: .works]) { $1 }

  private static func model(
    _ keys: ApiKeys, _ results: [KeyService: KeyResult], _ change: (SettingsModel) -> Void
  ) -> SettingsModel {
    // Preferences of its own, so a picture never reads or changes the real ones.
    let name = "app.fiever.snapshots"
    let defaults = UserDefaults(suiteName: name)!
    defaults.removePersistentDomain(forName: name)
    let model = SettingsModel(store: SettingsStore(defaults: defaults, sampleKeys: keys))
    model.keys.showForSnapshot(results)
    model.permissions.showForSnapshot()
    change(model)
    return model
  }

  /// Every page of the first run (Setup/SetupView.swift), and the moments between them.
  private static var firstRun: [(String, SetupModel)] {
    func page(
      _ page: SetupPage, _ added: ApiKeys = keys, _ results: [KeyService: KeyResult] = fine, editing: KeyService? = nil,
      _ change: (SettingsModel) -> Void = { _ in }
    ) -> SetupModel {
      SetupModel(
        settings: model(added, results) {
          $0.showForSnapshot(pane: .accounts, gmail: false, settingUp: true, editing: editing)
          change($0)
        }, page: page)
    }
    return [
      ("1-welcome", page(.welcome, ApiKeys(), nothing)),
      ("2-first-key", page(.keys, ApiKeys(), nothing, editing: .sarvam)),
      ("3-second-key", page(.keys, ApiKeys(sarvam: keys.sarvam), second, editing: .openai)),
      ("4-both-keys", page(.keys)),
      ("5-permissions", page(.permissions) {
        $0.permissions.showForSnapshot(microphone: false, accessibility: false, screenRecording: false)
      }),
      ("6-screen-last", page(.permissions) { $0.permissions.showForSnapshot(screenRecording: false, asked: true) }),
      ("7-ready", page(.ready)),
      ("8-usage-question", SetupModel(settings: withUsage, page: .ready, asksAboutUsage: true)),
    ]
  }

  /// As in a download that can count, with a made-up key. Pictures never send anything.
  private static var withUsage: SettingsModel {
    let name = "app.fiever.snapshots"
    let store = SettingsStore(defaults: UserDefaults(suiteName: name)!, sampleKeys: keys)
    let model = SettingsModel(store: store, usage: UsageReporter(settings: store, info: ["FieverUsageKey": "phc_made_up"]))
    model.keys.showForSnapshot(fine)
    model.permissions.showForSnapshot()
    model.showForSnapshot(pane: .general)
    return model
  }

  private static var shots: [(String, SettingsModel)] {
    var refused = fine
    refused[.openai] = .refused
    refused[.brave] = .unsure
    return [
      ("general", model(keys, fine) { $0.showForSnapshot(pane: .general) }),
      ("general-usage-scrolled", withUsage),
      ("voice", model(keys, fine) {
        $0.showForSnapshot(pane: .voice)
        $0.preview.showForSnapshot(playing: "ishita_en_social")
      }),
      ("voice-scrolled", model(keys, fine) { $0.showForSnapshot(pane: .voice) }),
      ("screen", model(keys, fine) { $0.showForSnapshot(pane: .screen) }),
      ("memory", model(keys, fine) { $0.showForSnapshot(pane: .memory) }),
      ("accounts", model(keys, fine) { $0.showForSnapshot(pane: .accounts) }),
      // The first run: nothing yet, then with the first key in.
      ("setup-1", model(ApiKeys(), nothing) { $0.showForSnapshot(pane: .accounts, gmail: false, settingUp: true, editing: .sarvam) }),
      ("setup-2", model(ApiKeys(sarvam: keys.sarvam), second) {
        $0.showForSnapshot(pane: .accounts, gmail: false, settingUp: true, editing: .openai)
      }),
      // Things in the way: a model without its key, a key that stopped working, a permission.
      ("general-claude", model(keys, fine) {
        $0.showForSnapshot(pane: .general)
        $0.store.model = "claude-sonnet-5-5"
      }),
      ("general-allow", model(keys, fine) {
        $0.showForSnapshot(pane: .general)
        $0.permissions.showForSnapshot(accessibility: false)
      }),
      ("accounts-refused", model(keys, refused) { $0.showForSnapshot(pane: .accounts) }),
      ("screen-blocked", model(keys, fine) {
        $0.showForSnapshot(pane: .screen)
        $0.permissions.showForSnapshot(screenRecording: false)
      }),
    ]
  }

  private static func photograph(
    _ window: NSWindow, _ name: String, appearance: NSAppearance.Name, in folder: URL, show: () -> Void
  ) {
    window.appearance = NSAppearance(named: appearance)
    if let sharpest = NSScreen.screens.max(by: { $0.backingScaleFactor < $1.backingScaleFactor }) {
      window.setFrameOrigin(NSPoint(x: sharpest.frame.midX - window.frame.width / 2, y: sharpest.frame.midY - window.frame.height / 2))
    }
    NSApp.activate(ignoringOtherApps: true)
    show()
    settle(0.9)
    if name.contains("scrolled"), let pane = window.contentView.flatMap(longestPane) {
      pane.contentView.scroll(to: NSPoint(x: 0, y: pane.contentView.bounds.minY + 90))
      pane.reflectScrolledClipView(pane.contentView)
      settle(0.5)
    }
    let file = folder.appending(path: "\(name).png")
    let camera = Process()
    camera.executableURL = URL(filePath: "/usr/sbin/screencapture")
    camera.arguments = ["-x", "-l", "\(window.windowNumber)", file.path]
    try? camera.run()
    camera.waitUntilExit()
    window.orderOut(nil)
    guard let png = try? Data(contentsOf: file) else { return print("SNAPSHOT-FAILED \(name)") }
    Snapshots.write(png, "\(name).png", in: folder)
  }

  private static func longestPane(in view: NSView) -> NSScrollView? {
    if let scroll = view as? NSScrollView { return scroll }
    return view.subviews.compactMap(longestPane).max { ($0.documentView?.frame.height ?? 0) < ($1.documentView?.frame.height ?? 0) }
  }

  /// Lets the window lay itself out. macOS's own events, such as "you are in front now", count too.
  static func settle(_ seconds: Double) {
    let end = Date().addingTimeInterval(seconds)
    while let event = NSApp.nextEvent(matching: .any, until: end, inMode: .default, dequeue: true) { NSApp.sendEvent(event) }
  }
}
