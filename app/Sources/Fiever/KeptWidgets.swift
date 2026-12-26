// The windows of the user's own widgets: things the AI wrote that Fiever keeps, such as a to-do list or a game.
//
// Where it fits: the helper writes, checks and saves a widget, and says what to show (helper/src/widgets/keeper.ts).
// Here each one gets a small window with the page that runs it (panel/widget.html). The app never looks inside:
//
//   helper ── widget.show ──▶ KeptWidgets ──▶ KeptWindow ── show(program, state, writing) ──▶ the page
//   helper ◀─ widget.changed ─────────────────────────────── { state } ◀── a tap, a typed word, a tick
//   helper ◀─ widget.asked ───────────────────────────────── { asked } ◀── its program wants Fiever to think
//   helper ── widget.show with `waiting` ──▶ the page says "Fiever is thinking", or "Try again"
//
// Drawings (DrawingPanel) come and go with an answer. These stay until the user puts them away, take typing, and
// come back later where they were, with everything still in them.

import AppKit
import FieverCore
import WebKit

@MainActor
final class KeptWidgets {
  var onChanged: (_ id: String, _ state: String) -> Void = { _, _ in }
  /// Its program asks Fiever something, or the user wants that tried again.
  var onRequest: (_ id: String, WidgetRequest) -> Void = { _, _ in }
  /// Its microphone was clicked: begin listening for it, or stop.
  var onMicrophone: (_ id: String) -> Void = { _ in }
  var onClosed: (_ id: String) -> Void = { _ in }
  /// What a new window should not cover: other widgets, the user's marks.
  var taken: () -> [CGRect] = { [] }

  /// In the order they were opened.
  private var windows: [KeptWindow] = []
  private let places = WidgetPlaces()

  // ---- what the helper asks for ----

  func show(_ widget: KeptWidget) {
    if let open = window(widget.id) { return open.show(widget) }
    let new = KeptWindow(widget)
    new.onChanged = { [weak self] in self?.onChanged(widget.id, $0) }
    new.onRequest = { [weak self] in self?.onRequest(widget.id, $0) }
    new.onMicrophone = { [weak self] in self?.onMicrophone(widget.id) }
    new.onMoved = { [weak self] in self?.places[widget.id] = $0 }
    new.onClosePressed = { [weak self] in self?.close(widget.id) }
    let screen = NSScreen.screens.first { NSMouseInRect(NSEvent.mouseLocation, $0.frame, false) } ?? NSScreen.main
    new.open(last: places[widget.id], on: screen, taken: taken() + visibleFrames)
    windows.append(new)
  }

  /// Put it away. What is in it is on its way to the helper before anyone hears that it closed.
  func close(_ id: String) {
    guard let window = window(id) else { return }
    windows.removeAll { $0 === window }
    window.putAway { [weak self] in self?.onClosed(id) }
  }

  /// These are all that exist now, so places of deleted ones can go.
  func know(_ ids: [String]) { places.keep(only: Set(ids)) }

  /// The helper started again, and may have missed something.
  func tellAgain() {
    for window in windows {
      if let state = window.widget.state { onChanged(window.widget.id, state) }
      if let request = window.request { onRequest(window.widget.id, request) }
    }
  }

  /// The microphone of this one is on. Nil: none of them.
  func listening(_ id: String?) {
    for window in windows { window.isListening = window.widget.id == id }
  }

  func closeAll() {
    for window in windows { window.putAway {} }
    windows = []
  }

  // ---- for WidgetDesk ----

  static func windowId(_ id: String) -> String { "kept:\(id)" }

  var visibleFrames: [CGRect] { windows.map(\.frame) }
  var windowNumbers: [Int] { windows.map(\.windowNumber) }
  var open: [(widget: OpenWidget, window: KeptWindow)] {
    windows.map { (OpenWidget(id: Self.windowId($0.widget.id), title: $0.widget.name, size: $0.widgetSize), $0) }
  }

  private func window(_ id: String) -> KeptWindow? { windows.first { $0.widget.id == id } }
}

/// Where the user left each widget: its top left corner, because the height changes with what is in it.
@MainActor
private final class WidgetPlaces {
  private static let key = "widgetPlaces"

  subscript(id: String) -> CGPoint? {
    get { all[id].flatMap { $0.count == 2 ? CGPoint(x: $0[0], y: $0[1]) : nil } }
    set {
      var places = all
      places[id] = newValue.map { [$0.x, $0.y] }
      all = places
    }
  }

  func keep(only ids: Set<String>) {
    let left = all.filter { ids.contains($0.key) }
    if left.count != all.count { all = left }
  }

  private var all: [String: [Double]] {
    get { UserDefaults.standard.dictionary(forKey: Self.key) as? [String: [Double]] ?? [:] }
    set { UserDefaults.standard.set(newValue, forKey: Self.key) }
  }
}

/// One widget's window. It floats over everything, and never takes the keyboard from the app in front until the
/// user clicks into one of its text fields.
@MainActor
final class KeptWindow: NSPanel {
  var onChanged: (String) -> Void = { _ in }
  var onRequest: (WidgetRequest) -> Void = { _ in }
  var onMicrophone: () -> Void = {}
  var onMoved: (CGPoint) -> Void = { _ in }
  var onClosePressed: () -> Void = {}

  /// As it is now, with all that is in it. A page that has to load again starts from here.
  private(set) var widget: KeptWidget
  /// What the page asked and the helper hasn't answered with a word yet.
  private(set) var request: WidgetRequest?
  private(set) var widgetSize: WidgetSize = .medium
  var isListening = false {
    didSet { if isListening != oldValue { refreshMicrophone() } }
  }

  /// The room around the page's card for its shadow (#stage in panel/widget.css).
  private static let room = NSEdgeInsets(top: 14, left: 18, bottom: 26, right: 18)
  private static let barHeight: CGFloat = 34
  private static let heights: ClosedRange<CGFloat> = 110...2000

  /// The page for widgets. Only the GitHub build's try-out takes it from somewhere else (WidgetSample.swift).
  static var page = Bundle.main.resourceURL?.appending(path: "panel/widget.html")

  let web: PanelWebView
  private let microphone: FirstClickButton
  private var pointer: PointerWatcher?
  private var pageIsReady = false
  private var takesKeys = false
  /// There is a text field in it now, so the user may want to say what goes in. The page tells us.
  private var takesWords = false {
    didSet { if takesWords != oldValue { refreshMicrophone() } }
  }
  /// The corner it grows from. Nil once the user has moved it: then its top left corner stays.
  private var corner: WidgetCorner? = .topRight
  private var height: CGFloat = 180
  private(set) var isPutAway = false
  /// When the page last broke down, so one that always does isn't loaded for ever.
  private var lastCrash = Date.distantPast

  init(_ widget: KeptWidget) {
    self.widget = widget
    let settings = WKWebViewConfiguration()
    settings.websiteDataStore = .nonPersistent()
    settings.preferences.javaScriptCanOpenWindowsAutomatically = false
    web = PanelWebView(frame: .zero, configuration: settings)
    web.forwardPinchZoom = true
    microphone = FirstClickButton()
    super.init(
      contentRect: CGRect(x: 0, y: 0, width: keptWidgetWidth(.medium), height: 180),
      styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    level = .floating
    collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
    isOpaque = false
    backgroundColor = .clear
    hasShadow = false
    hidesOnDeactivate = false
    isReleasedWhenClosed = false
    animationBehavior = .none  // giving the keyboard back takes the window away for an instant (giveKeysBack)
    title = widget.name
    settings.userContentController.add(Ears(self), name: "fiever")
    web.navigationDelegate = self
    buildContent()
    loadPage()
  }

  override var canBecomeKey: Bool { takesKeys }
  override var canBecomeMain: Bool { false }

  // ---- showing it ----

  func open(last: CGPoint?, on screen: NSScreen?, taken: [CGRect]) {
    let size = CGSize(width: keptWidgetWidth(widgetSize), height: height)
    let place = keptWidgetFrame(
      size: size, last: last, screens: NSScreen.screens.map(\.visibleFrame), screen: screen?.visibleFrame ?? .zero, taken: taken)
    corner = place.corner
    setFrame(place.frame, display: true)
    orderFrontRegardless()
  }

  func show(_ new: KeptWidget) {
    widget = widget.updated(with: new)
    request = nil  // the helper knows it, and has saved it
    title = widget.name
    refreshMicrophone()
    if pageIsReady { draw(new) }
  }

  private func draw(_ widget: KeptWidget) {
    var waiting: [String: Any]?
    if let now = widget.waiting {
      waiting = ["locked": now.locked]
      waiting?["failed"] = now.failed
    }
    call(
      "window.fiever.show(program, state, writing, waiting)",
      ["program": widget.program, "state": widget.state ?? NSNull(), "writing": widget.writing, "waiting": waiting ?? NSNull()])
  }

  /// The page has locked itself already. A page that has to load again must be locked too.
  private func ask(_ new: WidgetRequest) {
    widget.waiting = KeptWidget.Waiting(locked: true)
    request = new
    onRequest(new)
  }

  /// Take it off the screen, and hand over what is in it. `done` runs once the page has had its say.
  func putAway(_ done: @escaping @MainActor () -> Void) {
    isPutAway = true
    orderOut(nil)
    // The page reports changes a moment late. This asks for the last one now.
    web.callAsyncJavaScript("window.fiever.leave()", arguments: [:], in: nil, in: .page) { [self] _ in
      web.stopLoading()
      web.navigationDelegate = nil
      web.configuration.userContentController.removeAllScriptMessageHandlers()
      done()
    }
  }

  func resize(to size: WidgetSize) {
    widgetSize = size
    fit()  // the page then says how tall that makes it
  }

  private func fit() {
    guard let visible = (screen ?? NSScreen.main)?.visibleFrame else { return }
    let size = CGSize(width: keptWidgetWidth(widgetSize), height: height)
    let next = resizedWidgetFrame(
      current: frame, newSize: size, corner: corner ?? .topLeft, in: visible, movedByUser: corner == nil)
    if next != frame { setFrame(next, display: true) }
  }

  private func call(_ script: String, _ values: [String: Any]) {
    web.callAsyncJavaScript(script, arguments: values, in: nil, in: .page)
  }

  private func loadPage() {
    pageIsReady = false
    takesWords = false  // the new page says so again
    guard let page = Self.page else { return }
    web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
  }

  // ---- the keyboard ----

  /// The user clicked into a text field, so what they type now is for it. Fiever still doesn't become the active
  /// app: the one in front stays in front.
  private func takeKeys() {
    takesKeys = true
    makeKey()
    makeFirstResponder(web)
  }

  /// They left the field. macOS only looks for another window to type in when this one goes away, so it does, for
  /// too short a time to be seen.
  private func giveKeysBack() {
    takesKeys = false
    guard isKeyWindow, !isPutAway else { return }
    orderOut(nil)
    orderFrontRegardless()
  }

  // ---- the parts around the page ----

  private func buildContent() {
    let content = NSView(frame: CGRect(origin: .zero, size: frame.size))
    web.frame = content.bounds
    web.autoresizingMask = [.width, .height]
    web.underPageBackgroundColor = .clear
    web.setValue(false, forKey: "drawsBackground")
    pointer = PointerWatcher(over: web) { [weak self] point in
      guard let self, self.pageIsReady else { return }
      self.call("window.fiever.hover(x, y)", ["x": Double(point?.x ?? -1), "y": Double(point?.y ?? -1)])
    }

    // It lies over the top edge of the card, where the page leaves room.
    let room = Self.room
    let bar = DragBar(
      frame: CGRect(
        x: room.left, y: content.bounds.maxY - room.top - Self.barHeight,
        width: content.bounds.width - room.left - room.right, height: Self.barHeight))
    bar.autoresizingMask = [.width, .minYMargin]
    bar.onMoved = { [weak self] in self?.moved() }

    let close = FirstClickButton()
    style(close, "xmark", "Put it away", #selector(closePressed))
    close.frame.origin = CGPoint(x: 7, y: 4)
    style(microphone, "mic", "", #selector(microphonePressed))
    microphone.frame.origin = CGPoint(x: bar.bounds.width - microphone.frame.width - 7, y: 4)
    microphone.autoresizingMask = [.minXMargin]
    refreshMicrophone()

    bar.addSubview(close)
    bar.addSubview(microphone)
    content.addSubview(web)
    content.addSubview(bar)
    contentView = content
  }

  private func style(_ button: FirstClickButton, _ symbol: String, _ label: String, _ action: Selector) {
    button.isBordered = false
    button.imagePosition = .imageOnly
    button.target = self
    button.action = action
    button.contentTintColor = .secondaryLabelColor
    button.frame.size = CGSize(width: 26, height: 26)
    draw(symbol, label, on: button)
  }

  private func draw(_ symbol: String, _ label: String, on button: FirstClickButton) {
    button.image = NSImage(systemSymbolName: symbol, accessibilityDescription: label)?
      .withSymbolConfiguration(NSImage.SymbolConfiguration(pointSize: 12.5, weight: .semibold))
    button.toolTip = label
    button.setAccessibilityLabel(label)
  }

  /// Only where words go in, such as a list. Everywhere else, such as a stopwatch, it would be one thing too many, and
  /// holding the keys works for every widget. While it listens it stays, because a click on it ends that.
  private func refreshMicrophone() {
    draw(isListening ? "stop.circle.fill" : "mic.fill", isListening ? "Done talking" : "Talk to \(widget.name)", on: microphone)
    microphone.contentTintColor = isListening ? .systemRed : .secondaryLabelColor
    microphone.isHidden = widget.writing || !(takesWords || isListening)
  }

  @objc private func closePressed() { onClosePressed() }
  @objc private func microphonePressed() { onMicrophone() }

  private func moved() {
    corner = nil
    onMoved(CGPoint(x: frame.minX, y: frame.maxY))
  }

  // ---- what the page says ----

  fileprivate func heard(_ body: Any) {
    if body as? String == "ready" {
      pageIsReady = true
      return draw(widget)
    }
    guard let note = body as? [String: Any] else { return }
    if let state = note["state"] as? String {
      widget.state = state
      onChanged(state)
    } else if let words = note["asked"] as? String {
      ask(.asked(words))
    } else if note["retry"] as? Bool == true {
      ask(.retry)
    } else if let typing = note["typing"] as? Bool {
      typing ? takeKeys() : giveKeysBack()
    } else if let writes = note["writes"] as? Bool {
      takesWords = writes
    } else if let tall = note["height"] as? NSNumber {
      height = min(max(CGFloat(tall.doubleValue), Self.heights.lowerBound), Self.heights.upperBound)
      fit()
    }
  }
}

extension KeptWindow: VoiceMovable {
  func moveByVoice(to frame: CGRect, on screen: NSScreen) {
    setFrame(frame, display: true, animate: true)
    moved()
  }
}

/// A web view holds on to whoever listens to it, and the window holds the web view. This lets go.
private final class Ears: NSObject, WKScriptMessageHandler {
  private weak var window: KeptWindow?
  init(_ window: KeptWindow) { self.window = window }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    window?.heard(message.body)
  }
}

extension KeptWindow: WKNavigationDelegate {
  /// Only its own page. A link in a widget goes nowhere.
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
    action.request.url?.standardizedFileURL == Self.page?.standardizedFileURL ? .allow : .cancel
  }

  /// The page ran out of memory, say. It starts again with what was in it, but not over and over.
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    let again = Date().timeIntervalSince(lastCrash) > 10
    lastCrash = Date()
    if again { loadPage() } else { onClosePressed() }
  }
}
