// Sets everything up at launch: the controller, the notch, the menu bar icon and the Settings window.

import AppKit
import ApplicationServices
import FieverCore
import SwiftUI

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
  private let settings = SettingsStore()
  private lazy var controller = AppController(settings: settings)
  private var notch: NotchPanel?
  private var statusItem: NSStatusItem?
  private lazy var settingsWindow = SettingsWindow(model: controller.settingsModel)
  private lazy var setupWindow = SetupWindow(settings: controller.settingsModel)
  /// False while a downloaded copy asks to be moved. It starts nothing until that is settled.
  private var hasStarted = false

  func applicationDidFinishLaunching(_ notification: Notification) {
    guard Mover.shouldOffer else { return start() }
    Task { if await !Mover.offer() { start() } }
  }

  private func start() {
    hasStarted = true
    // An app that hangs would otherwise hold each Accessibility question for 6 seconds, freezing the
    // notch just as the user starts to talk.
    AXUIElementSetMessagingTimeout(AXUIElementCreateSystemWide(), 0.5)
    notch = NotchPanel(controller: controller)
    makeMenu()
    controller.onSettings = { [weak self] in self?.openSettings() }
    let isFirstRun = settings.needsSetup || settings.setupIsOpen
    controller.start(asksPermissions: !isFirstRun)
    if isFirstRun {
      setupWindow.show()
    } else if controller.settingsModel.usage != nil, settings.sharesUsage == nil {
      setupWindow.show(onlyEmail: true)  // built from the code: the keys are in .env, so there is no first run
    }
  }

  func applicationWillTerminate(_ notification: Notification) {
    if hasStarted { controller.shutDown() }
  }

  /// Opened again while it runs. Without a Dock icon that would seem to do nothing, so show a window.
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
    if hasStarted { openSettings() }
    return false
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
    menu.addItem(.separator())
    menu.addItem(withTitle: "Settings…", action: #selector(openSettings), keyEquivalent: ",").target = self
    menu.addItem(.separator())
    menu.addItem(withTitle: "About Fiever", action: #selector(showAbout), keyEquivalent: "").target = self
    if AppCopy.current.site != nil {
      menu.addItem(withTitle: "Get the Newest Version…", action: #selector(openSite), keyEquivalent: "").target = self
    }
    menu.addItem(withTitle: "Report a Problem…", action: #selector(reportProblem), keyEquivalent: "").target = self
    menu.addItem(.separator())
    menu.addItem(withTitle: "Quit Fiever", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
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
    // Seen only during the first run, when Fiever is an ordinary app with a menu bar.
    let own = NSMenu()
    own.addItem(withTitle: "Quit Fiever", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    let ownItem = NSMenuItem()
    ownItem.submenu = own
    let main = NSMenu()
    main.addItem(ownItem)
    main.addItem(editItem)
    main.addItem(windowsItem)
    NSApp.mainMenu = main
  }

  /// While the first run is open, it is the place for keys and permissions.
  @objc private func openSettings() {
    if setupWindow.isOpen { setupWindow.show() } else { settingsWindow.show() }
  }

  /// macOS's own About window: the icon, the version, and the licences from Credits.rtf in the app.
  @objc private func showAbout() {
    NSApp.activate()
    NSApp.orderFrontStandardAboutPanel(nil)
  }

  @objc private func openSite() {
    if let site = AppCopy.current.site { NSWorkspace.shared.open(site) }
  }

  @objc private func reportProblem() {
    let copy = AppCopy.current
    let system = ProcessInfo.processInfo.operatingSystemVersion
    NSWorkspace.shared.activateFileViewerSelecting([copy.log])
    NSWorkspace.shared.open(problemReport(copy, system: "\(system.majorVersion).\(system.minorVersion).\(system.patchVersion)"))
  }
}
