// Sets everything up at launch: the controller, the notch, the menu bar icon and the Settings window.

import AppKit
import ApplicationServices
import SwiftUI

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
  private let settings = SettingsStore()
  private lazy var controller = AppController(settings: settings)
  private var notch: NotchPanel?
  private var statusItem: NSStatusItem?
  private let stopWatchingItem = NSMenuItem(title: "Stop Watching", action: #selector(stopWatching), keyEquivalent: "")
  private lazy var settingsWindow = SettingsWindow(model: controller.settingsModel)

  func applicationDidFinishLaunching(_ notification: Notification) {
    // An app that hangs would otherwise hold each Accessibility question for 6 seconds, freezing the
    // notch just as the user starts to talk.
    AXUIElementSetMessagingTimeout(AXUIElementCreateSystemWide(), 0.5)
    notch = NotchPanel(controller: controller)
    makeMenu()
    controller.onSettings = { [weak self] in self?.openSettings() }
    controller.start()
    if settings.needsSetup { openSettings() }
  }

  func applicationWillTerminate(_ notification: Notification) {
    controller.shutDown()
  }

  /// The logo's black shape, which macOS turns white on a dark menu bar. `swift run` has no app
  /// bundle to find it in, so that falls back to a system symbol.
  private var menuBarImage: NSImage? {
    guard let logo = Bundle.main.image(forResource: "MenuBarTemplate") else {
      return NSImage(systemSymbolName: "waveform", accessibilityDescription: "Fiever")
    }
    logo.isTemplate = true
    logo.accessibilityDescription = "Fiever"
    return logo
  }

  private func makeMenu() {
    let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    item.button?.image = menuBarImage
    let menu = NSMenu()
    let hint = NSMenuItem(title: "Hold ⌃⌥ to talk", action: nil, keyEquivalent: "")
    hint.isEnabled = false
    menu.addItem(hint)
    stopWatchingItem.target = self
    stopWatchingItem.isHidden = true
    menu.addItem(stopWatchingItem)
    menu.addItem(.separator())
    menu.addItem(withTitle: "Settings…", action: #selector(openSettings), keyEquivalent: ",").target = self
    menu.addItem(withTitle: "Quit Fiever", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    menu.delegate = self
    item.menu = menu
    statusItem = item

    // An app without a visible menu bar still needs an Edit menu, or Cmd+V won't paste API keys.
    let edit = NSMenu(title: "Edit")
    edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    let editItem = NSMenuItem()
    editItem.submenu = edit
    // The same goes for Cmd+W and Cmd+M in the Settings window.
    let windows = NSMenu(title: "Window")
    windows.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    windows.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
    let windowsItem = NSMenuItem()
    windowsItem.submenu = windows
    let main = NSMenu()
    main.addItem(NSMenuItem())
    main.addItem(editItem)
    main.addItem(windowsItem)
    NSApp.mainMenu = main
  }

  func menuNeedsUpdate(_ menu: NSMenu) { stopWatchingItem.isHidden = !controller.isWatching }

  @objc private func openSettings() { settingsWindow.show() }
  @objc private func stopWatching() { controller.stopWatching() }
}
