// Coordinates up to four transparent, auto-sized floating widget windows placed in screen corners.
//
// Each WidgetWindow hosts our offline panel/index.html with NO grey NSGlassEffectView backdrop:
// individual cards, Paper sketches and 3D Figures supply their own crisp surface and shadow, so
// they float directly over the desktop. WidgetSplitter decides whether an answer stays in one
// window (top-right) or splits standalone top-level containers across separate screen corners.

import AppKit
import FieverCore
import WebKit

@MainActor
final class DrawingPanel {
  /// Called when every visible widget window has been closed by the user.
  var onClosed: () -> Void = {}
  /// Called when the user clicks a card. Only its number comes from the page.
  var onOpen: (Int) -> Void = { _ in }
  /// The user tapped a part of the drawing. note: which one. did: what Fiever should answer, once they ask.
  var onPlay: (_ note: String, _ did: String?) -> Void = { _, _ in }
  /// A named part of a widget moved, appeared or went (the page said so, or a window moved).
  var onAnchorsChanged: () -> Void = {}

  private var splitter = WidgetSplitter()
  private var windows: [WidgetWindow] = []
  private var activeSlots: Set<Int> = []
  private var turnStarted = false
  private var lastLine = 0
  private var revealedLines: [(line: Int, seconds: Double)] = []
  private var turnPhotos: [(number: Int, mime: String, data: Data)] = []
  private var avoidanceRects: [CGRect] = []
  /// What the AI asked to keep in view (Keep) and what its pen marks on the screen. Widgets that
  /// can still move step round these.
  private var keepRects: [CGRect] = []
  /// Where the AI wants this answer's widgets: beside this spot (screen coordinates), at this size.
  private var anchor: CGRect?
  private var size: WidgetSize = .medium
  private var magnifyMonitor: Any?

  init() {
    windows = WidgetCorner.allCases.map { corner in
      let window = WidgetWindow(corner: corner)
      window.onClosed = { [weak self] in self?.slotClosed(corner.rawValue) }
      window.onOpen = { [weak self] in self?.onOpen($0) }
      window.onPlay = { [weak self] in self?.onPlay($0, $1) }
      window.onAnchorsChanged = { [weak self] in self?.onAnchorsChanged() }
      return window
    }
    for (slot, window) in windows.enumerated() {
      // Earlier slots of the same answer, the user's marks and highlights: never cover them.
      window.taken = { [weak self] in
        guard let self else { return [] }
        let earlier = self.activeSlots.filter { $0 < slot }.sorted().map { self.windows[$0].home }
        return earlier + self.avoidanceRects + self.keepRects
      }
      window.kept = { [weak self] in self?.keepRects ?? [] }
      // A widget beside the anchor that grows can push the ones stacked under it further down.
      window.onResized = { [weak self] in
        guard let self else { return }
        for later in self.activeSlots.sorted() where later > slot { self.windows[later].restack() }
      }
    }
    // Fiever is a non-activating panel, so macOS routes trackpad pinch gestures to the active app
    // instead of the floating 3D window. Watch magnify events globally and forward them when the
    // pointer is over a visible widget window.
    magnifyMonitor = NSEvent.addGlobalMonitorForEvents(matching: .magnify) { [weak self] event in
      MainActor.assumeIsolated {
        self?.handleGlobalMagnify(event)
      }
    }
  }

  private func handleGlobalMagnify(_ event: NSEvent) {
    guard isVisible else { return }
    let mouse = NSEvent.mouseLocation
    guard let window = windows.first(where: { $0.isVisible && $0.frame.contains(mouse) }) else { return }
    window.handlePinchZoom(magnification: Double(event.magnification), atScreenPoint: mouse)
  }

  var isVisible: Bool {
    windows.contains(where: \.isVisible)
  }

  /// Every widget window on screen, so all of them can stay in the user's snapshots.
  var visibleWindowNumbers: [Int] {
    windows.filter(\.isVisible).map(\.windowNumber)
  }

  /// Where each named part of the widgets is now, in global AppKit coordinates. When two windows
  /// have a part of the same name, the later one counts.
  var anchors: [String: CGRect] {
    var all: [String: CGRect] = [:]
    for slot in activeSlots.sorted() where windows[slot].isVisible {
      all.merge(windows[slot].screenAnchors) { _, later in later }
    }
    return all
  }

  /// The widget windows on screen, in global AppKit coordinates.
  var visibleFrames: [CGRect] {
    windows.filter(\.isVisible).map(\.frame)
  }

  /// One open window of the drawing: what the AI is told about it, and where it is.
  struct OpenPart {
    let slot: Int
    let widget: OpenWidget
    let frame: CGRect
  }

  /// The drawing's windows on screen, for the list the AI gets (WidgetDesk). They count from 1.
  var openParts: [OpenPart] {
    windows.indices.filter { windows[$0].isVisible }.map { slot in
      let names = splitter.partNames(in: slot).joined(separator: ", ")
      return OpenPart(
        slot: slot, widget: OpenWidget(id: "drawing:\(slot + 1)", title: names, size: windows[slot].widgetSize),
        frame: windows[slot].frame)
    }
  }

  var effectiveAppearance: NSAppearance {
    windows.first(where: \.isVisible)?.effectiveAppearance ?? windows[0].effectiveAppearance
  }

  func orderOut(_ sender: Any?) {
    for window in windows { window.orderOut(sender) }
    activeSlots = []
  }

  // ---- what the app can ask for ----

  func setAvoidanceRects(_ rects: [CGRect]) {
    avoidanceRects = rects
  }

  func addAvoidanceRects(_ rects: [CGRect]) {
    avoidanceRects.append(contentsOf: rects)
  }

  /// The AI asked to keep these in view, or its pen marked them. Widgets the user hasn't moved step
  /// out of their way, if there is room.
  func keepClear(_ rects: [CGRect]) {
    guard rects != keepRects else { return }
    keepRects = rects
    guard isVisible else { return }
    let targetScreen = currentScreen()
    let corners = targetScreen.map {
      orderedCorners(
        avoiding: avoidanceRects + keepRects + (anchor.map { [$0] } ?? []),
        widgetSize: CGSize(width: widgetWidth(size, compact: activeSlots.count > 1, in: $0.visibleFrame), height: 320),
        in: $0.visibleFrame)
    } ?? WidgetCorner.allCases
    for slot in activeSlots.sorted() where windows[slot].isVisible {
      placeSlot(windows[slot], slot: slot, corners: corners)
      windows[slot].reposition()
    }
  }

  /// The AI said where this answer's widgets belong. Windows already waiting to open move there too.
  func place(anchor: CGRect?, size: WidgetSize) {
    self.anchor = anchor
    self.size = size
    for slot in activeSlots.sorted() {
      windows[slot].setPlacement(anchor: anchor, size: size)
    }
  }

  /// A new question: back to the usual corners and size until the AI says otherwise.
  func resetPlacement() {
    anchor = nil
    size = .medium
  }

  func startDrawing() {
    turnStarted = true
    lastLine = 0
    revealedLines = []
    turnPhotos = []
    for slot in activeSlots {
      windows[slot].startDrawing()
    }
  }

  func draw(line: Int, code: String) {
    lastLine = line
    let updates = splitter.ingest(code)
    updateWidths()
    apply(updates, line: line)
  }

  func revealLine(_ line: Int, seconds: Double) {
    revealedLines.append((line: line, seconds: seconds))
    for slot in activeSlots {
      windows[slot].revealLine(line, seconds: seconds)
    }
  }

  func finishDrawing() {
    let updates = splitter.finish()
    apply(updates, line: lastLine)
    for slot in activeSlots {
      windows[slot].finishDrawing()
    }
    turnStarted = false
  }

  func showPhoto(number: Int, mime: String, data: Data) {
    turnPhotos.append((number: number, mime: mime, data: data))
    for slot in activeSlots {
      windows[slot].showPhoto(number: number, mime: mime, data: data)
    }
  }

  // ---- internal routing ----

  private func apply(_ updates: [WidgetUpdate], line: Int) {
    let targetScreen = currentScreen()
    let corners = targetScreen.map {
      orderedCorners(
        avoiding: avoidanceRects + keepRects + (anchor.map { [$0] } ?? []),
        widgetSize: CGSize(width: widgetWidth(size, compact: false, in: $0.visibleFrame), height: 320),
        in: $0.visibleFrame)
    } ?? WidgetCorner.allCases
    for update in updates {
      switch update {
      case .closeExtraSlots:
        for slot in activeSlots where slot != 0 {
          windows[slot].orderOut(nil)
          activeSlots.remove(slot)
        }

      case .openSlot(let slot, let root, let replay):
        guard slot >= 0, slot < windows.count else { continue }
        let window = windows[slot]
        activeSlots.insert(slot)
        placeSlot(window, slot: slot, corners: corners)
        window.setPlacement(anchor: anchor, size: size, replace: false)
        window.prepareForNewRoot(on: targetScreen, compact: isSplit)
        window.startDrawing()
        // These are only its frame and what the other windows show. Its own first part opens the window.
        window.draw(line: 0, code: root, opens: false)
        for statement in replay {
          window.draw(line: 0, code: statement, opens: false)
        }
        for photo in turnPhotos {
          window.showPhoto(number: photo.number, mime: photo.mime, data: photo.data)
        }
        for revealed in revealedLines {
          window.revealLine(revealed.line, seconds: revealed.seconds)
        }

      case .draw(let slot, let code):
        guard slot >= 0, slot < windows.count else { continue }
        let window = windows[slot]
        if !activeSlots.contains(slot) {
          activeSlots.insert(slot)
          placeSlot(window, slot: slot, corners: corners)
          window.setPlacement(anchor: anchor, size: size, replace: false)
          window.prepareForNewRoot(on: targetScreen, compact: isSplit)
          if turnStarted { window.startDrawing() }
        }
        window.draw(line: line, code: code)
        for revealed in revealedLines where !window.hasRevealed(line: revealed.line) {
          window.revealLine(revealed.line, seconds: revealed.seconds)
        }
      }
    }
  }

  /// A corner for up to four parts, or a column from the right for more (WidgetSplitter.usesColumns).
  private func placeSlot(_ window: WidgetWindow, slot: Int, corners: [WidgetCorner]) {
    if splitter.usesColumns {
      window.setColumn(readingColumn(slot: slot, of: splitter.slotCount))
    } else {
      window.setColumn(nil)
      let reading = readingCorners(corners, count: splitter.slotCount)
      if slot < reading.count { window.setCorner(reading[slot]) }
    }
  }

  /// Several windows share the screen, so each is a little narrower. The root says how many there will be
  /// before the first one opens, so none has to get narrower when the next one comes.
  private var isSplit: Bool { splitter.slotCount > 1 }

  private func updateWidths() {
    for slot in activeSlots {
      windows[slot].setCompact(isSplit)
    }
  }

  /// Close every widget at once, for the Clear pill.
  func closeAll() {
    guard isVisible else { return }
    for window in windows where window.isVisible { window.orderOut(nil) }
    activeSlots.removeAll()
    onClosed()
  }

  // ---- changes by voice, asked for by WidgetDesk ----

  func close(slot: Int) {
    windows[slot].orderOut(nil)
    slotClosed(slot)
  }

  func resize(slot: Int, to size: WidgetSize) { windows[slot].resize(to: size) }

  func window(slot: Int) -> any VoiceMovable { windows[slot] }

  private func slotClosed(_ slot: Int) {
    activeSlots.remove(slot)
    splitter.slotClosed(slot)
    if !windows.contains(where: \.isVisible) {
      onClosed()
    }
  }

  private func currentScreen() -> NSScreen? {
    let mouse = NSEvent.mouseLocation
    return NSScreen.screens.first(where: { NSMouseInRect(mouse, $0.frame, false) }) ?? NSScreen.main
  }
}

/// One transparent, auto-sized floating widget window pinned to a screen corner.
@MainActor
private final class WidgetWindow: NSPanel {
  var onClosed: () -> Void = {}
  var onOpen: (Int) -> Void = { _ in }
  var onPlay: (_ note: String, _ did: String?) -> Void = { _, _ in }

  /// Frames this window must not cover, given by DrawingPanel.
  var taken: () -> [CGRect] = { [] }
  /// Called after this window changed its size.
  var onResized: () -> Void = {}
  /// What the AI wants kept in view. A column steps round it.
  var kept: () -> [CGRect] = { [] }
  /// A named part moved on the page, or this window moved on the screen.
  var onAnchorsChanged: () -> Void = {}

  private static let barHeight: CGFloat = 28
  private static let margin: CGFloat = 20
  private static let initialCardHeight: CGFloat = 220
  private static let minCardHeight: CGFloat = 110

  private var corner: WidgetCorner
  /// Set while this window is one column of an answer with many parts. Columns win over an anchor,
  /// because stacking many parts beside one spot is what made them scroll.
  private var column: Int?
  private let web: PanelWebView
  private let page = Bundle.main.resourceURL?.appending(path: "panel/index.html")
  private var calls: [Call] = []
  private var pageIsReady = false
  private var firstLine: Int?
  private var spokenLine = -1
  private var opened = false
  private var crashed = false
  private var movedByUser = false
  /// It was put there by voice, so only until it closes. See VoiceMovable (WidgetDesk.swift).
  private var movedByVoice = false
  private var compact = false
  private var lastLoneFigure = false
  private var lastMeasuredHeight: CGFloat = initialCardHeight
  private var preferredScreen: NSScreen?
  private var anchor: CGRect?
  /// On its way to where it belongs. See WindowGlide.
  private var glide: WindowGlide?
  private var ticker: CADisplayLink?
  /// The last answer's drawing is still up while the next one is being written. Until the new one takes
  /// over, the window stays exactly as it is.
  private var holdsOldDrawing = false
  /// Its place or size was changed meanwhile, for the new drawing.
  private var placeIsNew = false
  private let oldDrawing = OldDrawing()
  private(set) var widgetSize: WidgetSize = .medium
  /// Where the page says its named parts are, in its own points from its top left.
  private var pageAnchors: [String: CGRect] = [:]
  private var moveWatch: [NSObjectProtocol] = []
  /// On the screen, but with nothing in it to look at yet.
  private var isUnseen = false
  /// Shows the window after three seconds, also when its page never says anything.
  private var showFallback: Task<Void, Never>?
  /// Tells the page where the pointer is, so 3D parts can light up under it.
  private var pointer: PointerWatcher?

  private struct Call {
    let script: String
    let values: [String: Any]
  }

  init(corner: WidgetCorner) {
    self.corner = corner
    let settings = WKWebViewConfiguration()
    settings.websiteDataStore = .nonPersistent()
    settings.preferences.javaScriptCanOpenWindowsAutomatically = false
    web = PanelWebView(frame: .zero, configuration: settings)
    web.forwardPinchZoom = true
    super.init(
      contentRect: CGRect(x: 0, y: 0, width: 540, height: Self.initialCardHeight),
      styleMask: [.borderless, .nonactivatingPanel],
      backing: .buffered, defer: false)
    level = .floating
    collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
    isOpaque = false
    backgroundColor = .clear
    hasShadow = false
    hidesOnDeactivate = false
    isReleasedWhenClosed = false
    animationBehavior = .utilityWindow
    title = "Fiever widget"

    buildContent()
    settings.userContentController.add(self, name: "fiever")
    web.navigationDelegate = self
    loadPage()
    // The pen follows a widget the user drags or that grows.
    for name in [NSWindow.didMoveNotification, NSWindow.didResizeNotification] {
      moveWatch.append(
        NotificationCenter.default.addObserver(forName: name, object: self, queue: .main) { [weak self] _ in
          MainActor.assumeIsolated { if self?.pageAnchors.isEmpty == false { self?.onAnchorsChanged() } }
        })
    }
  }

  /// The page's named parts on the screen, in global AppKit coordinates.
  var screenAnchors: [String: CGRect] {
    let page = web.frame
    return pageAnchors.mapValues { part in
      CGRect(
        x: frame.minX + page.minX + part.minX, y: frame.minY + page.maxY - part.maxY,
        width: part.width, height: part.height)
    }
  }

  override var canBecomeKey: Bool { false }
  override var canBecomeMain: Bool { false }

  /// macOS pushes windows back onto the screen. One that glides in over the screen's edge has to stay free.
  override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect {
    glide == nil ? super.constrainFrameRect(frameRect, to: screen) : frameRect
  }

  func hasRevealed(line: Int) -> Bool {
    line <= spokenLine
  }

  func handlePinchZoom(magnification: Double, atScreenPoint screenPoint: CGPoint) {
    let inWindow = convertPoint(fromScreen: screenPoint)
    let inWeb = web.convert(inWindow, from: nil)
    web.handlePinchZoom(magnification: magnification, at: inWeb)
  }

  func setCorner(_ corner: WidgetCorner) {
    guard !movedByUser else { return }
    self.corner = corner
  }

  /// Stand in this column from the right, for an answer of many parts. Nil goes back to the corner.
  func setColumn(_ column: Int?) {
    guard !movedByUser else { return }
    self.column = column
  }

  /// Where to stand and how big to be. With `replace`, a window that is already placed moves now.
  func setPlacement(anchor: CGRect?, size: WidgetSize, replace: Bool = true) {
    let changed = anchor != self.anchor || size != widgetSize
    self.anchor = anchor
    widgetSize = size
    guard replace, changed, !movedByUser else { return }
    placeIsNew = true
    if !holdsOldDrawing { settle() }
  }

  /// A new size, asked for by voice. Cards get a new width, and the page then says how tall that makes
  /// them. A lone 3D figure has no height of its own, so it gets both here.
  func resize(to size: WidgetSize) {
    widgetSize = size
    settle()
  }

  /// Find its place beside the anchor again, keeping its size, because a widget above it grew.
  func restack() {
    guard anchor != nil, !movedByUser, let screen = activeScreen(), let beside = besideAnchor(home.size, on: screen)
    else { return }
    if beside != home { move(to: beside, smoothly: true) }
  }

  private func cardWidth(on screen: NSScreen) -> CGFloat {
    widgetWidth(widgetSize, compact: compact, in: screen.visibleFrame, margin: Self.margin)
  }

  /// Beside the anchor if there is one and it fits, else the corner.
  private func besideAnchor(_ newSize: CGSize, on screen: NSScreen) -> CGRect? {
    guard let anchor, column == nil else { return nil }
    return anchoredWidgetFrame(anchor: anchor, size: newSize, taken: taken(), in: screen.visibleFrame, margin: Self.margin)
  }

  func prepareForNewRoot(on screen: NSScreen?, compact: Bool) {
    self.preferredScreen = screen
    self.compact = compact
    self.crashed = false
    self.placeIsNew = true
    guard !isVisible else { return }  // it moves when the new drawing takes over from the old one
    self.lastLoneFigure = false
    self.lastMeasuredHeight = Self.initialCardHeight
    if !movedByUser { placeInitial() }
  }

  /// Once something can be seen in it, a window keeps its width until the next answer.
  func setCompact(_ compact: Bool) {
    guard self.compact != compact, !opened else { return }
    self.compact = compact
    placeIsNew = true
    if !isVisible { placeInitial() }
  }

  func startDrawing() {
    if !pageAnchors.isEmpty {
      pageAnchors = [:]
      onAnchorsChanged()
    }
    firstLine = nil
    spokenLine = -1
    opened = false
    holdsOldDrawing = isVisible
    call("window.fiever.start()")
  }

  /// `opens`: the window opens for this part, as soon as its sentence is spoken.
  func draw(line: Int, code: String, opens: Bool = true) {
    if code.hasPrefix("root") {
      crashed = false
      if holdsOldDrawing, !opened { oldDrawing.remember(web, size: home.size) }
      // Closed since: what the page still holds must not flash up when the window opens again.
      if !isVisible { call("window.fiever.forget()") }
    }
    if opens { firstLine = min(firstLine ?? line, line) }
    openIfNeeded()
    call("window.fiever.draw(line, code)", ["line": line, "code": code])
  }

  func revealLine(_ line: Int, seconds: Double) {
    spokenLine = max(spokenLine, line)
    openIfNeeded()
    call("window.fiever.lineStarted(line, seconds)", ["line": line, "seconds": seconds])
  }

  func finishDrawing() {
    call("window.fiever.finish()")
    oldDrawing.fadeOut()
    guard opened else { return }  // nothing came of it: the old drawing stays where it is
    holdsOldDrawing = false
    if placeIsNew { settle() }
  }

  func showPhoto(number: Int, mime: String, data: Data) {
    guard Self.photoTypes.contains(mime) else { return }
    let address = "data:\(mime);base64,\(data.base64EncodedString())"
    call("if (window.fiever.photo) window.fiever.photo(number, address)", ["number": number, "address": address])
  }

  private static let photoTypes: Set<String> = ["image/jpeg", "image/png", "image/webp", "image/gif"]

  private func openIfNeeded() {
    guard !opened, !crashed, let firstLine, firstLine <= spokenLine else { return }
    opened = true
    if isVisible {
      oldDrawing.stand(at: home, behind: windowNumber)
    } else {
      placeInitial()
      // It opens unseen, and shows itself once its page has something to show: see resizeTo.
      hide()
      animationBehavior = .none
      showFallback = Task { [weak self] in
        try? await Task.sleep(for: .seconds(3))
        guard !Task.isCancelled else { return }
        self?.showOnceDrawn()  // also when the page never says anything
      }
    }
    orderFrontRegardless()
  }

  private func call(_ script: String, _ values: [String: Any] = [:]) {
    guard !crashed else { return }
    let call = Call(script: script, values: values)
    if pageIsReady { run(call) } else { calls.append(call) }
  }

  private func run(_ call: Call) {
    web.callAsyncJavaScript(call.script, arguments: call.values, in: nil, in: .page)
  }

  private func loadPage() {
    pageIsReady = false
    guard let page else { return }
    web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
  }

  private func buildContent() {
    let content = NSView(frame: CGRect(origin: .zero, size: frame.size))
    content.wantsLayer = true
    content.layer?.backgroundColor = NSColor.clear.cgColor

    web.frame = content.bounds
    web.autoresizingMask = [.width, .minYMargin]  // its height is up to fitPage()
    web.underPageBackgroundColor = .clear
    web.setValue(false, forKey: "drawsBackground")

    pointer = PointerWatcher(over: web) { [weak self] point in
      // Only a 3D figure has anything that lights up.
      guard let self, self.lastLoneFigure, self.pageIsReady, !self.crashed else { return }
      self.run(Call(script: "window.fiever.hover(x, y)", values: ["x": Double(point?.x ?? -1), "y": Double(point?.y ?? -1)]))
    }

    let bar = DragBar(
      frame: CGRect(x: 0, y: content.bounds.maxY - Self.barHeight, width: content.bounds.width, height: Self.barHeight))
    bar.autoresizingMask = [.width, .minYMargin]
    bar.onGrabbed = { [weak self] in self?.stopGliding() }
    bar.onMoved = { [weak self] in
      self?.movedByUser = true
      self?.movedByVoice = false
    }
    bar.addSubview(FirstClickButton.close("Close widget", target: self, action: #selector(closePressed)))

    content.addSubview(web)
    content.addSubview(bar)
    contentView = content
  }

  private func activeScreen() -> NSScreen? {
    if movedByUser, let match = NSScreen.screens.first(where: { $0.visibleFrame.intersects(frame.insetBy(dx: 40, dy: 40)) }) {
      return match
    }
    return preferredScreen ?? NSScreen.main
  }

  // ---- where it stands, and how it gets there ----

  /// Where the window belongs. While it glides, its frame is still on the way there.
  var home: CGRect { glide?.target ?? frame }

  /// The place for a window of this size. `anew` looks for one from scratch. Otherwise it grows or shrinks
  /// from where it is.
  private func place(for size: CGSize, anew: Bool, on screen: NSScreen) -> CGRect {
    let room = screen.visibleFrame
    if !movedByUser {
      if let beside = besideAnchor(size, on: screen) { return beside }
      if let column {
        return keptColumnFrame(column: column, size: size, in: room, avoiding: kept(), margin: Self.margin)
      }
      if anew { return widgetFrame(corner: corner, size: size, in: room, margin: Self.margin) }
    }
    return resizedWidgetFrame(
      current: home, newSize: size, corner: corner, in: room, margin: Self.margin, movedByUser: movedByUser)
  }

  /// A window nobody has seen anything in yet goes straight to its place, at a size to start with.
  private func placeInitial() {
    if movedByUser, NSScreen.screens.contains(where: { $0.visibleFrame.intersects(frame.insetBy(dx: 40, dy: 40)) }) {
      return
    }
    movedByUser = false
    guard let screen = activeScreen() else { return }
    let size = CGSize(width: cardWidth(on: screen), height: Self.initialCardHeight)
    move(to: place(for: size, anew: true, on: screen), smoothly: false)
  }

  /// Find its place again at its present size: something it must keep clear of has changed.
  func reposition() {
    guard !movedByUser, isVisible, let screen = activeScreen() else { return }
    let target = place(for: home.size, anew: true, on: screen)
    if target != home { move(to: target, smoothly: true) }
  }

  private func settle() {
    resizeTo(height: lastMeasuredHeight, loneFigure: lastLoneFigure)
  }

  /// The page says how tall it wants to be. `fresh`: a new drawing has just replaced the old one, so this is
  /// the moment to go to the new one's place.
  private func resizeTo(height: CGFloat, loneFigure: Bool, fresh: Bool = false) {
    guard let screen = activeScreen() else { return }
    if fresh { holdsOldDrawing = false }
    lastLoneFigure = loneFigure
    let room = screen.visibleFrame.insetBy(dx: Self.margin, dy: Self.margin)
    let newSize: CGSize
    if loneFigure {
      let figure = figureSize(widgetSize, in: screen.visibleFrame, margin: Self.margin)
      newSize = CGSize(width: min(figure.width, room.width), height: min(figure.height, room.height))
    } else {
      lastMeasuredHeight = height
      let width = holdsOldDrawing ? home.width : min(cardWidth(on: screen), room.width)
      newSize = CGSize(width: width, height: min(max(ceil(height), Self.minCardHeight), room.height))
    }
    let anew = placeIsNew && !holdsOldDrawing
    if anew { placeIsNew = false }
    let target = place(for: newSize, anew: anew, on: screen)
    if !target.isClose(to: home) {
      // A new drawing somewhere else starts there. It doesn't travel across the screen.
      if fresh, !target.sharesSide(with: home) { hide() }
      move(to: target, smoothly: !isUnseen)
      onResized()
    }
    if fresh { oldDrawing.fadeOut() }
    showOnceDrawn()
  }

  /// The page needs a moment to draw itself for a new size or place. Until then its window would show what was
  /// there before. A page in a window that is quite invisible isn't drawn at all, so this one only nearly is.
  private func hide() {
    isUnseen = true
    ignoresMouseEvents = true
    alphaValue = 0.01
  }

  private func showOnceDrawn() {
    guard isUnseen else { return }
    let drawn = "await Promise.race([new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))), new Promise((done) => setTimeout(done, 250))])"
    web.callAsyncJavaScript(drawn, arguments: [:], in: nil, in: .page) { [weak self] _ in
      guard let self, self.isUnseen else { return }
      self.isUnseen = false
      self.ignoresMouseEvents = false
      NSAnimationContext.runAnimationGroup { context in
        context.duration = 0.15
        self.animator().alphaValue = 1
      }
    }
  }

  private func move(to target: CGRect, smoothly: Bool) {
    ticker?.invalidate()
    let glides = smoothly && isVisible && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    let start = glides ? frameWithRoom(for: target, from: frame) : target
    glide = WindowGlide(from: start, to: target, at: CACurrentMediaTime())
    setFrame(start, display: true)
    fitPage()
    guard glide != nil else { return }
    ticker = contentView?.displayLink(target: self, selector: #selector(glideOn))
    ticker?.add(to: .main, forMode: .common)
  }

  @objc private func glideOn(_ link: CADisplayLink) {
    guard let glide else { return stopGliding() }
    setFrameOrigin(glide.origin(at: link.targetTimestamp))
    if glide.isOver(at: link.targetTimestamp) { stopGliding() }
  }

  /// It stays where it is now.
  private func stopGliding() {
    ticker?.invalidate()
    ticker = nil
    glide = nil
  }

  /// The page is always as tall as the screen allows, and the window shows the top part of it. So a window
  /// that gets taller only uncovers what the page has already drawn, instead of making it draw again. A lone
  /// 3D figure fills its page, so there the page is as big as the window.
  private func fitPage() {
    guard let content = contentView?.bounds, let screen = activeScreen() else { return }
    let height = lastLoneFigure ? content.height : max(content.height, screen.visibleFrame.height - Self.margin * 2)
    web.frame = CGRect(x: 0, y: content.maxY - height, width: content.width, height: height)
  }

  @objc private func closePressed() {
    orderOut(nil)
    onClosed()
  }

  override func orderOut(_ sender: Any?) {
    if let glide { setFrameOrigin(glide.target.origin) }
    stopGliding()
    oldDrawing.forget()
    showFallback?.cancel()  // or it would show the next drawing in this window too early
    animationBehavior = isUnseen ? .none : .utilityWindow  // what can be seen fades away
    alphaValue = 1
    ignoresMouseEvents = false
    (isUnseen, holdsOldDrawing, placeIsNew) = (false, false, false)
    super.orderOut(sender)
    if movedByVoice { (movedByUser, movedByVoice) = (false, false) }
    if !pageAnchors.isEmpty {
      pageAnchors = [:]
      onAnchorsChanged()
    }
  }
}

extension WidgetWindow: VoiceMovable {
  /// From here on it counts as moved by the user, so nothing the AI draws next pushes it away.
  func moveByVoice(to frame: CGRect, on screen: NSScreen) {
    (movedByUser, movedByVoice) = (true, true)
    preferredScreen = screen
    move(to: frame, smoothly: true)
  }
}

extension WidgetWindow: WKScriptMessageHandler {
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    if let note = message.body as? [String: Any] {
      if let number = note["open"] as? Int {
        onOpen(number)
        return
      }
      if let play = note["play"] as? [String: Any], let now = play["note"] as? String {
        let did = (play["did"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        // A last word of a drawing the user has just closed: nobody can see it any more.
        if isVisible { onPlay(now, did) }
        return
      }
      if let parts = note["anchors"] as? [String: Any] {
        anchorsArrived(parts)
        return
      }
      if let resize = note["resize"] as? [String: Any],
        let rawHeight = resize["height"] as? NSNumber
      {
        let loneFigure = (resize["loneFigure"] as? Bool) ?? false
        resizeTo(height: CGFloat(rawHeight.doubleValue), loneFigure: loneFigure, fresh: (resize["fresh"] as? Bool) ?? false)
        return
      }
    }
    guard message.body as? String == "ready" else { return }
    pageIsReady = true
    for call in calls { run(call) }
    calls = []
  }
}

extension WidgetWindow {
  /// Only names the helper would accept, and boxes of four sane numbers, inside the page.
  fileprivate func anchorsArrived(_ parts: [String: Any]) {
    var next: [String: CGRect] = [:]
    let page = web.bounds
    for (name, value) in parts.prefix(80) {
      guard isAnchorName(name), let box = value as? [NSNumber], box.count == 4 else { continue }
      let v = box.map { CGFloat($0.doubleValue) }
      guard v.allSatisfy(\.isFinite), v[2] >= 1, v[3] >= 1 else { continue }
      let rect = CGRect(x: v[0], y: v[1], width: v[2], height: v[3]).intersection(page)
      if !rect.isNull, !rect.isEmpty { next[name] = rect }
    }
    guard next != pageAnchors else { return }
    pageAnchors = next
    onAnchorsChanged()
  }
}

extension WidgetWindow: WKNavigationDelegate {
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
    action.request.url?.standardizedFileURL == page?.standardizedFileURL ? .allow : .cancel
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    calls = []
    crashed = true
    let wasShowing = isVisible
    orderOut(nil)
    loadPage()
    // Counts as closed, so the app stops sending changes to a drawing that is no longer there and
    // the next answer opens a fresh widget.
    if wasShowing { onClosed() }
  }
}

extension CGRect {
  /// The same place and size, give or take what nobody can see.
  fileprivate func isClose(to other: CGRect) -> Bool {
    abs(minX - other.minX) < 1 && abs(maxY - other.maxY) < 1 && abs(width - other.width) < 1 && abs(height - other.height) < 1
  }

  /// As wide and in the same column, hanging from the same top or standing on the same bottom.
  fileprivate func sharesSide(with other: CGRect) -> Bool {
    abs(minX - other.minX) < 1 && abs(width - other.width) < 1 && (abs(maxY - other.maxY) < 1 || abs(minY - other.minY) < 1)
  }
}
