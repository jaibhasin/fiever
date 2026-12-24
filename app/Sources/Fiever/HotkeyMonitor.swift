// Watches the keyboard, in every app, for Ctrl+Option and Esc. What the keys mean is decided by
// HotkeyTracker; this file only passes key events on.
//
// macOS allows this only after the user turns on Accessibility for Fiever in System Settings.

import AppKit
import ApplicationServices
import FieverCore

@MainActor
final class HotkeyMonitor {
  var onAction: (HotkeyAction) -> Void = { _ in }
  var onEscape: () -> Void = {}

  private var tracker = HotkeyTracker()
  private var monitors: [Any] = []
  private var waitingForPermission: Timer?
  private var releaseCheck: Timer?

  /// `asks`: show macOS's own request if Accessibility is off. The first run asks in its own time.
  func start(asks: Bool = true) {
    // "Local" sees keys typed in our own windows. It needs no permission.
    if let local = NSEvent.addLocalMonitorForEvents(
      matching: [.flagsChanged, .keyDown],
      handler: { [weak self] event in
        self?.handle(event)
        return event
      })
    {
      monitors.append(local)
    }
    // With `asks`, this shows macOS's own request the first time. The text is the value of Apple's
    // kAXTrustedCheckOptionPrompt constant.
    let options = ["AXTrustedCheckOptionPrompt": asks] as CFDictionary
    if AXIsProcessTrustedWithOptions(options) {
      watchOtherApps()
      return
    }
    waitingForPermission = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated {
        guard let self, AXIsProcessTrusted() else { return }
        self.waitingForPermission?.invalidate()
        self.waitingForPermission = nil
        self.watchOtherApps()
      }
    }
  }

  /// "Global" sees keys typed in every other app, and can never change or block them.
  private func watchOtherApps() {
    if let global = NSEvent.addGlobalMonitorForEvents(
      matching: [.flagsChanged, .keyDown], handler: { [weak self] event in self?.handle(event) })
    {
      monitors.append(global)
    }
  }

  private func handle(_ event: NSEvent) {
    if event.type == .flagsChanged {
      modifiersChanged(event.modifierFlags, at: event.timestamp)
      return
    }
    let escapeKey: UInt16 = 53
    if event.keyCode == escapeKey { onEscape() }
    // Esc counts as a pressed key too, so letting go afterwards doesn't send anything.
    if let action = tracker.keyPressed() { report(action) }
  }

  private func modifiersChanged(_ flags: NSEvent.ModifierFlags, at time: TimeInterval) {
    var held: Modifiers = []
    if flags.contains(.control) { held.insert(.control) }
    if flags.contains(.option) { held.insert(.option) }
    if flags.contains(.command) { held.insert(.command) }
    if flags.contains(.shift) { held.insert(.shift) }
    if let action = tracker.modifiersChanged(held, at: time) { report(action) }
  }

  private func report(_ action: HotkeyAction) {
    releaseCheck?.invalidate()
    releaseCheck = nil
    if action == .start { watchForMissedRelease() }
    onAction(action)
  }

  /// macOS sends us no key events while one of our own menus is open, so we could miss the moment
  /// the keys are let go and leave the microphone on. While listening, also look for ourselves.
  private func watchForMissedRelease() {
    let timer = Timer(timeInterval: 0.25, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated {
        let flags = NSEvent.modifierFlags
        guard !flags.contains([.control, .option]) else { return }
        // Key events count time from when the Mac started, and so does systemUptime.
        self?.modifiersChanged(flags, at: ProcessInfo.processInfo.systemUptime)
      }
    }
    // "common" keeps the timer running while a menu is open.
    RunLoop.main.add(timer, forMode: .common)
    releaseCheck = timer
  }
}
