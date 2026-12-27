// Uses a kept widget in its real window, without a microphone, a model or a key. The GitHub build runs it on a Mac,
// because only a Mac can show that the window, the page and the keyboard work together. Nothing here runs in normal
// use. The program is a list with a field and an Add button, written by hand (helper/dev/widgets/todo.txt).
//
//   FIEVER_WIDGET=out FIEVER_PANEL=../panel/dist FIEVER_PROGRAM=todo.txt swift run Fiever

import AppKit
import FieverCore
import WebKit

@MainActor
enum WidgetSample {
  static func run(to folder: URL) async -> Bool {
    let env = ProcessInfo.processInfo.environment
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    KeptWindow.page = URL(filePath: env["FIEVER_PANEL"] ?? "../panel/dist").appending(path: "widget.html").absoluteURL
    do {
      try await use(String(contentsOfFile: env["FIEVER_PROGRAM"] ?? "todo.txt", encoding: .utf8), pictures: folder)
      return true
    } catch {
      print("WIDGET-FAILED \(error)")
      return false
    }
  }

  private static func use(_ program: String, pictures: URL) async throws {
    let desk = KeptWidgets()
    var saved: String?
    var closed = false
    desk.onChanged = { saved = $1 }
    desk.onClosed = { _ in closed = true }
    let widget = { KeptWidget(id: "sample", name: "To-do", program: program, state: $0, writing: $1) }

    // The AI writes it, and then it is ready.
    desk.show(KeptWidget(id: "sample", name: "To-do", program: String(program.prefix(program.count / 2)), writing: true))
    desk.show(widget(nil, false))
    var window = try opened(desk)
    try await wait("the page") { try await window.text().contains("Add") }

    // Click into the field, and type with real key events.
    let appBefore = NSApp.isActive
    try await window.run(
      "const f = document.querySelector('input.oui3-input'); f.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})); f.focus();")
    try await wait("the keyboard") { window.isKeyWindow }
    for letter in "Call Mom" { window.press(String(letter)) }
    window.press("\r", code: 36)
    try await wait("the new item") { try await window.text().contains("Call Mom") }
    try await wait("the change to be saved") { saved?.contains("Call Mom") == true }
    try await Snapshots.write(window.picture(), "widget-todo.png", in: pictures)
    window.press("\u{1b}", code: 53)
    try await wait("the keyboard to be given back") { !window.isKeyWindow }
    guard window.isVisible, NSApp.isActive == appBefore else { throw Problem(what: "the window or the app in front changed") }

    // Put it away, and bring it back with everything in it. Fiever may finish in that very moment: what the helper
    // sends then has only what is new, so a window opened with it would be empty.
    desk.close("sample")
    desk.show(widget(nil, false))
    try await wait("it to close") { closed }
    guard desk.open.isEmpty, NSApp.windows.allSatisfy({ !($0 is KeptWindow) || !$0.isVisible }) else { throw Problem(what: "still open") }
    desk.show(widget(saved, false))
    window = try opened(desk)
    try await wait("it to come back with what was in it") { try await window.text().contains("Call Mom") }
    try await Snapshots.write(window.picture(), "widget-todo-back.png", in: pictures)
    print("WIDGET ok: typed with real keys, kept \(saved?.count ?? 0) characters, came back \(Int(window.frame.width))x\(Int(window.frame.height))")
  }

  private struct Problem: Error { let what: String }

  private static func opened(_ desk: KeptWidgets) throws -> KeptWindow {
    guard let window = desk.open.first?.window else { throw Problem(what: "no window") }
    return window
  }

  private static func wait(_ what: String, _ done: @MainActor () async throws -> Bool) async throws {
    for _ in 0..<150 {
      if try await done() { return }
      try await Task.sleep(for: .milliseconds(100))
    }
    throw Problem(what: "waited too long for \(what)")
  }
}

extension KeptWindow {
  fileprivate func run(_ script: String) async throws {
    _ = try await web.callAsyncJavaScript(script, arguments: [:], in: nil, contentWorld: .page)
  }

  fileprivate func text() async throws -> String {
    try await web.callAsyncJavaScript("return document.body.innerText", arguments: [:], in: nil, contentWorld: .page) as? String ?? ""
  }

  fileprivate func press(_ letter: String, code: UInt16 = 0) {
    for type in [NSEvent.EventType.keyDown, .keyUp] {
      let event = NSEvent.keyEvent(
        with: type, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: windowNumber,
        context: nil, characters: letter, charactersIgnoringModifiers: letter, isARepeat: false, keyCode: code)
      if let event { sendEvent(event) }
    }
  }

  /// The page with the buttons over it, on a plain desktop. macOS doesn't let an app photograph its own web views.
  fileprivate func picture() async throws -> Data {
    let page = try await web.takeSnapshot(configuration: nil)
    guard let content = contentView, let bar = content.subviews.last, let buttons = NSImage(data: bar.dataWithPDF(inside: bar.bounds))
    else { throw CancellationError() }
    let size = content.bounds.size
    let whole = NSImage(size: size, flipped: false) { area in
      NSGradient(starting: NSColor(white: 0.82, alpha: 1), ending: NSColor(red: 0.62, green: 0.7, blue: 0.84, alpha: 1))?.draw(in: area, angle: 60)
      page.draw(in: area)
      buttons.draw(in: bar.frame)
      return true
    }
    guard let tiff = whole.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:])
    else { throw CancellationError() }
    return png
  }
}
