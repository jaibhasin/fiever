// Where the app starts. It has no Dock icon: it lives in the menu bar and around the notch.

import AppKit

// If the helper stops while we are writing to it, macOS would end our app with the SIGPIPE signal.
// Ignoring the signal turns that into an ordinary error, and HelperProcess restarts the helper.
signal(SIGPIPE, SIG_IGN)

// FIEVER_SNAPSHOTS=folder draws the notch, the dock and a build card into PNG files, then quits.
// The GitHub build uses it to show what these look like without anyone at the Mac.
if let folder = ProcessInfo.processInfo.environment["FIEVER_SNAPSHOTS"] {
  Snapshots.render(to: URL(filePath: folder))
  exit(0)
}

// FIEVER_CLIP=folder makes a real clip from a saved reply, then quits. Only for the GitHub build too.
if let folder = ProcessInfo.processInfo.environment["FIEVER_CLIP"] {
  NSApplication.shared.setActivationPolicy(.accessory)
  Task { @MainActor in exit(await ClipSample.run(to: URL(filePath: folder)) ? 0 : 1) }
  NSApplication.shared.run()
}

// FIEVER_WATCH=folder watches a made-up lecture on this screen and shows what it kept, then quits.
if let folder = ProcessInfo.processInfo.environment["FIEVER_WATCH"] {
  NSApplication.shared.setActivationPolicy(.accessory)
  Task { @MainActor in exit(await WatchSample.run(to: URL(filePath: folder)) ? 0 : 1) }
  NSApplication.shared.run()
}

// FIEVER_EYES=folder films the eyes in the notch and measures what they cost, then quits.
if let folder = ProcessInfo.processInfo.environment["FIEVER_EYES"] {
  NSApplication.shared.setActivationPolicy(.accessory)
  Task { @MainActor in exit(await EyesSample.run(to: URL(filePath: folder)) ? 0 : 1) }
  NSApplication.shared.run()
}

// FIEVER_WIDGET=folder runs a kept widget in its real window, then quits. Only for the GitHub build too.
if let folder = ProcessInfo.processInfo.environment["FIEVER_WIDGET"] {
  NSApplication.shared.setActivationPolicy(.accessory)
  Task { @MainActor in exit(await WidgetSample.run(to: URL(filePath: folder)) ? 0 : 1) }
  NSApplication.shared.run()
}

// Before anything reads a setting: bring over what the app saved when it was called Fievur.
OldName.moveOver()

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
