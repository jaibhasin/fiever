// The first run: a window with four short pages that gets a new user from nothing to their first question.
//
//   welcome ──▶ keys ──▶ permissions ──▶ ready        (SetupPage in FieverCore says which one opens)
//
// It uses the same key boxes, checks and permission looks as Settings, through SettingsModel. Closed
// halfway, it comes back at the next launch until the last page was reached.
//
// After it comes one question, for an email (UsageQuestion). Someone who built Fiever from the code has
// their keys in .env and never sees the pages, so for them the window opens with only that question.

import AppKit
import FieverCore
import Observation
import SwiftUI

@MainActor @Observable
final class SetupModel {
  let settings: SettingsModel
  private(set) var page: SetupPage
  /// Setup is over and Fiever works. One question is left, and either answer closes the window.
  private(set) var asksAboutUsage = false
  /// The last page's button was pressed.
  @ObservationIgnored var onFinished: () -> Void = {}

  init(settings: SettingsModel, page: SetupPage? = nil, asksAboutUsage: Bool = false) {
    self.settings = settings
    self.asksAboutUsage = asksAboutUsage
    let allowed = settings.permissions
    self.page =
      page
      ?? .first(
        keysAreIn: settings.keysAreIn, microphone: allowed.microphone, accessibility: allowed.accessibility,
        screen: allowed.screenRecording)
    noteTime()
  }

  var canGoOn: Bool {
    page.isDone(
      keysAreIn: settings.keysAreIn, microphone: settings.permissions.microphone,
      accessibility: settings.permissions.accessibility)
  }

  func goOn() {
    guard canGoOn else { return }
    guard page == .ready else {
      page = page.next
      return noteTime()
    }
    settings.usage?.changeSetup { $0.left() }
    settings.store.setupIsOpen = false  // closing the window at the question must not bring setup back
    if settings.usage != nil, settings.store.sharesUsage == nil { asksAboutUsage = true } else { onFinished() }
  }

  /// An email and "Continue", or nil for "Skip". It is asked once. Settings > General has the switch.
  func answerAboutUsage(_ email: String?) {
    settings.usage?.allow(email != nil, email: email)
    if email != nil { settings.usage?.countSetup(service: settings.chosenModel.service, seesScreen: settings.permissions.screenRecording) }
    onFinished()
  }

  func goBack() {
    page = page.previous ?? page
    noteTime()
  }

  /// How long each page takes, kept on this Mac until the question at the end (UsageSetup).
  private func noteTime() { settings.usage?.changeSetup { $0.opened(page) } }

  /// The window closed. Closed at the question without an answer, that is a "Skip".
  func closed() {
    guard asksAboutUsage else { settings.usage?.changeSetup { $0.left() }; return }
    if settings.store.sharesUsage == nil { settings.usage?.allow(false) }
  }
}

@MainActor
final class SetupWindow: NSObject, NSWindowDelegate {
  private let settings: SettingsModel
  private var window: NSWindow?
  private var model: SetupModel?

  init(settings: SettingsModel) { self.settings = settings }

  /// `onlyEmail`: everything is set up already, so ask only for the email.
  func show(onlyEmail: Bool = false) {
    if window == nil {
      if !onlyEmail { settings.startFirstRun() }
      let model = SetupModel(settings: settings, page: onlyEmail ? .ready : nil, asksAboutUsage: onlyEmail)
      model.onFinished = { [weak self] in self?.finish() }
      self.model = model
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
    window?.close()
  }

  func windowWillClose(_ notification: Notification) {
    settings.closed()
    model?.closed()
    (window, model) = (nil, nil)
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
