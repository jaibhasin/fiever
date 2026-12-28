// Moves a downloaded Fiever into Applications, and reopens the app.
//
// People often open an app right in the window of the disk image, or in Downloads. There macOS runs it
// from a hidden, read-only place and it is gone once the image is ejected. So a downloaded copy that is
// open from anywhere else offers to move, before it asks for keys or permissions. Opening a newer
// version from its disk image updates the old one the same way.

import AppKit
import FieverCore

@MainActor
enum Mover {
  static var shouldOffer: Bool {
    AppCopy.current.isDownload
      && shouldMoveToApplications(Bundle.main.bundleURL, home: FileManager.default.homeDirectoryForCurrentUser)
  }

  /// Asks, moves, and opens the moved app. Returns false if this copy should carry on where it is.
  static func offer() async -> Bool {
    let name = AppCopy.current.name
    let target = URL(filePath: "/Applications/\(name).app")
    let isUpdate = FileManager.default.fileExists(atPath: target.path)
    let alert = NSAlert()
    alert.messageText = isUpdate ? "Replace the \(name) in Applications?" : "Move \(name) to Applications?"
    alert.informativeText =
      isUpdate
      ? "The one there goes to the Trash. Your keys and everything \(name) remembers stay."
      : "It works best from there, and you can eject the download afterwards."
    alert.addButton(withTitle: isUpdate ? "Replace" : "Move to Applications")
    alert.addButton(withTitle: "Not Now")
    // An app without a Dock icon can end up behind the others, and nobody would see the question.
    NSApp.setActivationPolicy(.regular)
    defer { NSApp.setActivationPolicy(.accessory) }
    NSApp.activate()
    guard alert.runModal() == .alertFirstButtonReturn else { return false }

    await quitOthers()
    let source = Bundle.main.bundleURL
    let moved = await Task.detached { (try? Self.copy(source, to: target)) != nil }.value
    if moved, await open(target) { return true }
    let sorry = NSAlert()
    sorry.messageText = "\(name) couldn't move itself"
    sorry.informativeText = "Drag it into Applications in Finder, then open it from there."
    sorry.runModal()
    return false
  }

  /// Opens the app again and quits this one. macOS shows an app the screen only after this.
  static func reopen() {
    Task { _ = await open(Bundle.main.bundleURL) }
  }

  /// An older version may be running. It has to let go of its files first.
  private static func quitOthers() async {
    let others = NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? "")
      .filter { $0 != .current }
    for other in others { other.terminate() }
    for _ in 0..<30 where others.contains(where: { !$0.isTerminated }) { try? await Task.sleep(for: .milliseconds(100)) }
  }

  /// Copied beside its place first, so a full disk never leaves half an app or none.
  private nonisolated static func copy(_ source: URL, to target: URL) throws {
    let files = FileManager.default
    let new = target.deletingLastPathComponent().appending(path: ".\(target.lastPathComponent).new")
    try? files.removeItem(at: new)
    defer { try? files.removeItem(at: new) }
    try files.copyItem(at: source, to: new)
    // The mark that says "downloaded" would make macOS run this copy from the hidden place again. The
    // user has already said yes to macOS's question about it, or this code wouldn't be running.
    removeDownloadMark(new)
    if files.fileExists(atPath: target.path) { try files.trashItem(at: target, resultingItemURL: nil) }
    try files.moveItem(at: new, to: target)
  }

  private nonisolated static func removeDownloadMark(_ app: URL) {
    let inside = FileManager.default.enumerator(at: app, includingPropertiesForKeys: nil)?.compactMap { $0 as? URL } ?? []
    for file in [app] + inside { removexattr(file.path, "com.apple.quarantine", XATTR_NOFOLLOW) }
  }

  private static func open(_ app: URL) async -> Bool {
    let how = NSWorkspace.OpenConfiguration()
    how.createsNewApplicationInstance = true
    guard (try? await NSWorkspace.shared.openApplication(at: app, configuration: how)) != nil else { return false }
    NSApp.terminate(nil)
    return true
  }
}
