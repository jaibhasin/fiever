// The first run: a window with four short pages that gets a new user from nothing to their first question.
//
//   welcome ──▶ keys ──▶ permissions ──▶ ready        (SetupPage in FieverCore says which one opens)
//
// It uses the same key boxes, checks and permission looks as Settings, through SettingsModel. Closed
// halfway, it comes back at the next launch until the last page was reached.

import AppKit
import FieverCore
import Observation
import SwiftUI

@MainActor @Observable
final class SetupModel {
  let settings: SettingsModel
  private(set) var page: SetupPage
  /// The last page's button was pressed.
  @ObservationIgnored var onFinished: () -> Void = {}

  init(settings: SettingsModel, page: SetupPage? = nil) {
    self.settings = settings
    let allowed = settings.permissions
    self.page =
      page
      ?? .first(
        keysAreIn: settings.keysAreIn, microphone: allowed.microphone, accessibility: allowed.accessibility,
        screen: allowed.screenRecording)
  }

  var canGoOn: Bool {
    page.isDone(
      keysAreIn: settings.keysAreIn, microphone: settings.permissions.microphone,
      accessibility: settings.permissions.accessibility)
  }

  func goOn() {
    guard canGoOn else { return }
    if page == .ready { onFinished() } else { page = page.next }
  }

  func goBack() { page = page.previous ?? page }
}

@MainActor
final class SetupWindow: NSObject, NSWindowDelegate {
  private let settings: SettingsModel
  private var window: NSWindow?

  init(settings: SettingsModel) { self.settings = settings }

  func show() {
    if window == nil {
      settings.startFirstRun()
      let model = SetupModel(settings: settings)
      model.onFinished = { [weak self] in self?.finish() }
      let new = Self.make(model)
      new.delegate = self
      window = new
    }
    // Fiever has no Dock icon. While System Settings is in front, this one is the way back here.
    NSApp.setActivationPolicy(.regular)
    NSApp.activate()
    window?.makeKeyAndOrderFront(nil)
  }

  var isOpen: Bool { window != nil }

  private func finish() {
    settings.store.setupIsOpen = false
    window?.close()
  }

  func windowWillClose(_ notification: Notification) {
    settings.closed()
    window = nil
    NSApp.setActivationPolicy(.accessory)
  }

  static func make(_ model: SetupModel) -> NSWindow {
    let window = NSWindow()
    window.contentViewController = NSHostingController(rootView: SetupView(model: model))
    window.title = "Welcome to \(AppCopy.current.name)"  // for VoiceOver and the Window list; it isn't shown
    window.titleVisibility = .hidden
    window.styleMask = [.titled, .closable, .miniaturizable, .fullSizeContentView]
    window.titlebarAppearsTransparent = true
    window.isMovableByWindowBackground = true
    window.isReleasedWhenClosed = false
    window.setContentSize(SetupView.size)
    window.center()
    return window
  }
}
