// The middle of the app. Everything that happens becomes a TurnEvent, TurnMachine decides what to
// do about it, and this file carries out the answer. It makes no decisions of its own.
//
//   keys, microphone, screen, helper, speaker ── TurnEvent ──▶ TurnMachine
//   microphone, screen, helper, speaker, notch, drawing panel ◀── TurnEffect ──┘

import AppKit
import CoreGraphics
import FieverCore
import Foundation
import Observation

@MainActor @Observable
final class AppController {
  /// The notch watches these four.
  private(set) var state: AgentState = .idle
  /// The state as the notch draws it. The same, except that a long pause in the middle of an answer
  /// looks like thinking, because voice bars that move with no voice look broken.
  private(set) var shownState: AgentState = .idle
  private(set) var message: String?
  private(set) var micLevel: Float = 0
  /// The robot that waits for the user, if any. The notch glows for it while Fiever is idle.
  private(set) var waitingRobot: JobView?
  /// Robots at work right now. While Fiever itself is quiet, the island shows them.
  private(set) var busyRobots: [JobView] = []
  /// Something is drawn on the screen (widgets or pen marks), so the Clear pill can wipe it.
  private(set) var canClear = false
  /// The walkthrough step circled now, for "Step 2 · Stop" under the notch. Nil when none is on.
  private(set) var walk: WalkStep?
  /// Fiever watches the screen along with the user, for "Watching & listening · Stop" under the notch.
  private(set) var isWatching = false
  /// What the logo's eyes in the notch show while it watches along. Nil when it doesn't.
  private(set) var watchFace: WatchFace?
  private(set) var eyes = EyesMotion(began: 0, seed: 0)
  let watchSound = WatchSound()
  /// The eyes are in the notch now, because nothing else needs it.
  var showsEyes: Bool {
    watchFace != nil
      && WatchFace.isShown(
        state: state, hasMessage: message != nil, robotWaits: waitingRobot != nil, robotsWork: !busyRobots.isEmpty, stage: stage)
  }
  var watchLabel: String? { isWatching ? watchFace?.label : nil }

  /// What hangs from the notch as a card: the home, a question, a robot (Robots/DockPanel.swift).
  private(set) var stage: NotchStage = .hidden

  /// Called when the keys go down, so the notch can move to the display in use.
  @ObservationIgnored var onTurnStarted: () -> Void = {}
  /// The gear in the notch's home.
  @ObservationIgnored var onSettings: () -> Void = {}

  @ObservationIgnored private let settings: SettingsStore
  /// What the Settings window looks at. It lives here because its key checks and voice samples go
  /// through the helper.
  @ObservationIgnored let settingsModel: SettingsModel
  @ObservationIgnored private var machine = TurnMachine(makeId: { UUID().uuidString })
  @ObservationIgnored private let hotkey = HotkeyMonitor()
  @ObservationIgnored private let mic = MicRecorder()
  @ObservationIgnored private let voice = VoicePlayer()
  @ObservationIgnored private let screen: ScreenWatcher
  /// "Watch with me": keeps the pictures that matter while a video plays.
  @ObservationIgnored private let watcher: WatchTogether
  /// While watching along, so the microphone hears the user and not the video.
  @ObservationIgnored private let speakers = QuietSpeakers()
  @ObservationIgnored private let panel = DrawingPanel()
  /// Fiever's pen over the whole display: circles, lines, notes and the spotlight.
  @ObservationIgnored private let canvas = CanvasPanel()
  /// The user's own widgets, which the AI wrote and Fiever keeps.
  @ObservationIgnored private let kept = KeptWidgets()
  @ObservationIgnored private let video = VideoPanel()
  /// Live cards such as a GitHub build, under the menu bar.
  @ObservationIgnored private let live = WidgetPanel()
  /// All four kinds of widgets above as one list, for the AI.
  @ObservationIgnored private let desk: WidgetDesk
  /// Background robots, in the dock that opens from the notch.
  @ObservationIgnored private let dock = DockPanel()
  @ObservationIgnored private var robots = JobList()
  /// Fiever's own question, until the user replies or closes it.
  @ObservationIgnored private var question: OpenQuestion?
  /// Robots whose question shows in full. The ✕ takes one out: then only "Nova needs you" stays.
  @ObservationIgnored private var askingRobots: Set<String> = []
  /// Robots that just started or finished, each shown for a few seconds, one after another.
  @ObservationIgnored private var moments: [JobView] = []
  @ObservationIgnored private var momentClock: Task<Void, Never>?
  @ObservationIgnored private let helper = HelperProcess()
  @ObservationIgnored private let places = PlaceFinder()
  /// Typing and controlling apps, when the helper asks. ActionPolicy decides what needs a click.
  @ObservationIgnored private let actions = ActionRunner()
  /// Card number → link for the whole run. Cards of an earlier answer can still be on the panel while
  /// a new question is asked, so this is never cleared when a turn starts.
  @ObservationIgnored private var links = LinkBook()
  /// Listens to each answer, and keeps the ones in 3D so they can be saved as clips from the home.
  @ObservationIgnored private var recorder = TakeRecorder()
  @ObservationIgnored private let clips = ClipLibrary()

  /// Watches what the user does while a walkthrough step is circled.
  @ObservationIgnored private let walker = WalkWatcher()
  /// The display the walkthrough's circles are on, for its pictures.
  @ObservationIgnored private var walkScreen: NSScreen?
  /// Finding the button for the circle, while the screen is being read.
  @ObservationIgnored private var circling: Task<Void, Never>?
  /// The last thing the user did was click the circle, so the next page may still be loading.
  @ObservationIgnored private var walkClicked = false
  /// The circled words weren't on the screen and the helper was asked to look again. Only once in a row.
  @ObservationIgnored private var walkLookedAgain = false
  /// The step's circle has been on its button, so when it goes missing the user only scrolled away.
  @ObservationIgnored private var walkPlaced = false
  /// The pen marks on screen are the walkthrough's, so ending it may clear them.
  @ObservationIgnored private var walkOwnsMarks = false

  @ObservationIgnored private var events: [TurnEvent] = []
  @ObservationIgnored private var working = false
  @ObservationIgnored private var lastWords: Task<Void, Never>?
  @ObservationIgnored private var hideMessage: Task<Void, Never>?

  init(settings: SettingsStore) {
    self.settings = settings
    settingsModel = SettingsModel(store: settings)
    screen = ScreenWatcher(settings: settings)
    watcher = WatchTogether(settings: settings)
    desk = WidgetDesk(drawing: panel, kept: kept, video: video, live: live)
  }

  func start() {
    hotkey.onAction = { [weak self] in self?.hotkeyAction($0) }
    hotkey.onEscape = { [weak self] in
      guard let self else { return }
      // Esc is watched in every app, so it only means "stop" while Fiever is plainly doing something
      // the user can see: listening, speaking, showing a card, asking a question, or showing a widget.
      // While it only thinks, Esc in the user's own app (Vim, a dialog) is theirs.
      if self.actions.hasCard { self.actions.escape() }
      // While a walkthrough is on, Esc is the plain way out of it.
      if self.walk != nil { return self.stopWalk(.esc) }
      guard self.machine.state != .thinking else { return }
      if case .question = self.stage { self.closeQuestion() }
      if self.panel.isVisible { self.panel.closeAll() }
      self.lastWords?.cancel()
      self.handle(.escape)
    }
    mic.onAudio = { [weak self] in self?.handle(.micAudio($0)) }
    mic.onLevel = { [weak self] in self?.micLevel = $0 }
    mic.onFailed = { [weak self] in self?.handle(.micFailed($0)) }
    voice.onStarted = { [weak self] in self?.handle(.playbackStarted) }
    voice.onLineStarted = { [weak self] in
      self?.recorder.lineStarted($0)
      self?.handle(.lineStarted($0, seconds: $1))
    }
    voice.onLinePlayed = { [weak self] in self?.handle(.linePlayed($0)) }
    voice.onFinished = { [weak self] in self?.handle(.playbackFinished) }
    voice.onFailed = { [weak self] in self?.handle(.playbackFailed($0)) }
    screen.ownWidgets = { [weak self] in
      Set(self?.desk.windowNumbers.map { CGWindowID($0) } ?? [])
    }
    panel.onClosed = { [weak self] in
      self?.handle(.drawingClosed)
      // Every way of closing it (✕, Esc, Clear, voice) ends here, so the helper always hears of it.
      _ = self?.helper.send(.widgetClosed(id: "drawing"))
      self?.refreshClear()
    }
    canvas.onChanged = { [weak self] in self?.refreshClear() }
    // The pen points at parts of the widgets by name, and follows them when they move.
    canvas.widgetAnchors = { [weak self] in self?.panel.anchors ?? [:] }
    canvas.widgetFrames = { [weak self] in self?.panel.visibleFrames ?? [] }
    panel.onAnchorsChanged = { [weak self] in self?.canvas.anchorsMoved() }
    // What the AI asked to keep in view, and what its pen marks: widgets step out of the way.
    canvas.onKeepChanged = { [weak self] in
      guard let self else { return }
      self.panel.keepClear(self.canvas.keepClearRects)
    }
    walker.onReport = { [weak self] in
      self?.circling?.cancel()  // or a search still going would circle something for the step before
      self?.walkClicked = $0.happened.contains(.clickedTarget)
      self?.handle(.walk($0))
    }
    // The page scrolled under the circle: take it off at once, and put it back on the button.
    walker.onPageMoving = { [weak self] moving in
      guard let self, let step = self.walker.step, step.words != nil, let target = self.walkScreen else { return }
      if moving {
        self.circling?.cancel()
        self.canvas.show([], on: target)
      } else {
        // Scrolled before it was ever found: look for it properly, as for a new step.
        self.circle(step, on: target, pageMoved: self.walkPlaced)
      }
    }
    // A page that finished loading late, say. The circle moves with its button, or a new one is chosen.
    walker.onPageChanged = { [weak self] in
      guard let self, let step = self.walker.step, step.words != nil, let target = self.walkScreen else { return }
      self.circle(step, on: target, pageMoved: false)
    }
    walker.onIdle = { [weak self] in self?.stopWalk(.idle) }
    walker.hiddenApps = { [weak self] in self?.settings.blockedIDs ?? [] }
    // A click on one of Fiever's own windows that take clicks (the Stop pill, a widget) isn't a step.
    // The notch's window is bigger than its card, and clicks beside the card reach the app below, so
    // only the card itself counts.
    walker.isOwnWindow = { [weak self] point in
      if self?.dock.cardContains(point) == true { return true }
      return NSApp.windows.contains {
        $0.isVisible && !$0.ignoresMouseEvents && !($0 is DockPanel) && $0.frame.contains(point)
      }
    }
    panel.onOpen = { [weak self] in self?.openCard($0) }
    panel.onPlay = { [weak self] note, did in
      guard let self else { return }
      if did != nil { self.helper.wakeIfStopped() }
      _ = self.helper.send(.playChanged(note: note))  // first, so the answer already knows how things stand
      guard let did else { return }
      self.message = nil
      self.handle(.played(did))
    }
    kept.taken = { [weak self] in
      guard let self else { return [] }
      return self.panel.visibleFrames + self.canvas.keepClearRects + (self.live.shownFrame.map { [$0] } ?? [])
    }
    kept.onChanged = { [weak self] id, state in _ = self?.helper.send(.widgetChanged(id: id, state: state)) }
    kept.onClosed = { [weak self] id in _ = self?.helper.send(.widgetClosed(id: KeptWidgets.windowId(id))) }
    // Not a turn: Fiever thinks about it beside the conversation, and the widget itself shows that.
    kept.onRequest = { [weak self] id, request in
      guard let self else { return }
      self.helper.wakeIfStopped()
      switch request {
      case .asked(let words): _ = self.helper.send(.widgetAsked(id: id, words: words))
      case .retry: _ = self.helper.send(.widgetRetry(id: id))
      }
    }
    video.onMessage = { [weak self] in self?.show($0) }
    live.onClosed = { [weak self] id in _ = self?.helper.send(.widgetClosed(id: id)) }
    dock.actions.press = { [weak self] id, button in _ = self?.helper.send(.jobDo(id: id, button: button)) }
    dock.actions.answerRobot = { [weak self] id, text in _ = self?.helper.send(.jobAnswer(id: id, text: text)) }
    dock.actions.reply = { [weak self] words in
      guard let self else { return }
      self.helper.wakeIfStopped()
      self.walker.stop()  // as when the keys go down: the answer may carry a walkthrough on, or end it
      self.dock.closeHome()
      self.message = nil
      self.panel.resetPlacement()
      self.handle(.reply(words))
    }
    dock.actions.closeQuestion = { [weak self] in self?.closeQuestion() }
    dock.actions.clearHistory = { [weak self] in
      _ = self?.helper.send(.historyClear)
      self?.clips.clear()
    }
    dock.actions.openWidget = { [weak self] id in
      guard let self else { return }
      self.helper.wakeIfStopped()
      self.dock.closeHome()
      _ = self.helper.send(.widgetOpen(id: id))
    }
    dock.actions.renameWidget = { [weak self] id, name in
      self?.manageWidget(.widgetRename(id: id, name: name))
    }
    dock.actions.pinWidget = { [weak self] id, pinned in
      self?.manageWidget(.widgetPin(id: id, pinned: pinned))
    }
    dock.actions.resetWidget = { [weak self] id in
      self?.manageWidget(.widgetReset(id: id))
    }
    dock.actions.deleteWidget = { [weak self] id in
      self?.manageWidget(.widgetDelete(id: id))
    }
    dock.actions.newSession = { [weak self] in
      _ = self?.helper.send(.sessionReset)
    }
    dock.actions.stopWatching = { [weak self] in self?.stopWatching() }
    dock.actions.openSettings = { [weak self] in
      self?.dock.closeHome()
      self?.onSettings()
    }
    dock.model.clips = clips
    clips.isBusy = { [weak self] in self?.machine.state != .idle }
    clips.start()
    dock.onHomeChanged = { [weak self] in
      guard let self else { return }
      self.refreshStage()
      if self.dock.homeIsOpen { self.clips.homeOpened() } else { self.clips.homeClosed() }
    }
    dock.ignoresHover = { [weak self] in self?.machine.state == .listening }
    actions.changeWidgets = { [weak self] change in
      guard let self else { return ActionResult(.failed) }
      return self.desk.change(change, display: self.screen.lastCapturedScreen)
    }
    actions.watch = { [weak self] in self?.watch(on: $0) ?? ActionResult(.failed) }
    watcher.ownVideo = { [weak self] in self?.desk.videoWindow.map { CGWindowID($0) } }
    watcher.onSound = { [weak self] in self?.helper.send(.watchSound(id: $0, pcm: $1)) ?? false }
    watcher.onChanged = { [weak self] in self?.watchingChanged($0) }
    watcher.onFace = { [weak self] in self?.showEyes($0) }
    watcher.onLevel = { [weak self] in self?.watchSound.heard($0) }
    watcher.onKept = { [weak self] in self?.eyes.widen(at: Date.timeIntervalSinceReferenceDate) }
    actions.onCardsChanged = { [weak self] in self?.refreshStage() }
    actions.onOutcome = { [weak self] summary, status, text in
      _ = self?.helper.send(.appOutcome(summary: summary, status: status, text: text))
      // The user already knows about a card they cancelled or left alone.
      if status == .done || status == .failed { self?.handle(.cardFinished) }
    }
    settings.onChanged = { [weak self] in self?.settingsChanged() }
    settingsModel.keys.send = { [weak self] in self?.helper.send($0) ?? false }
    settingsModel.preview.send = { [weak self] in self?.helper.send($0) ?? false }
    settingsModel.disconnectGmail = { [weak self] in _ = self?.helper.send(.googleDisconnect) }
    // The settings must be the helper's first message, or a quick question would miss the keys.
    helper.onStarted = { [weak self] in
      self?.settingsChanged()
      self?.kept.tellAgain()
    }
    helper.onMessage = { [weak self] in self?.received($0) }
    helper.onStopped = { [weak self] givingUp in
      self?.actions.reset()
      self?.dropWalk()  // the new helper won't know about it
      self?.handle(.helperStopped)
      if givingUp { self?.show("Fiever's helper keeps stopping. It will try again in a moment, or when you press the keys.") }
    }
    helper.start()
    speakers.putBackAfterCrash()
    mic.askPermission()
    hotkey.start()
  }

  /// Only for the snapshot pictures (Snapshots.swift): show one look without a real turn.
  func showForSnapshot(
    state: AgentState, message: String? = nil, waiting: JobView? = nil, busy: [JobView] = [], canClear: Bool = false,
    watching face: WatchFace? = nil, eyes: EyesMotion? = nil
  ) {
    watchFace = face
    if let eyes { self.eyes = eyes }
    self.state = state
    shownState = state
    self.message = message
    waitingRobot = waiting
    busyRobots = busy
    self.canClear = canClear
  }

  /// The Clear pill under the notch: every drawing and every pen mark goes. The user's own widgets, videos and
  /// live build cards stay, because each has its own close button and the user may still be using it.
  func clearScreen() {
    panel.closeAll()
    canvas.clear()
    refreshClear()
  }

  /// Draw a walkthrough step's circle on the button itself. The AI only estimates where it is, so the
  /// button's words are looked for on the screen as it is now.
  ///
  ///   found           ──▶ circle them
  ///   not there yet   ──▶ look a few more times, the page may still be loading
  ///   still not there ──▶ ask the helper to look at the page again, once, instead of circling a guess
  ///   scrolled away   ──▶ no circle until the user scrolls back to it
  private func circle(_ step: WalkStep, on target: NSScreen, pageMoved: Bool) {
    circling?.cancel()
    guard let words = step.words else {
      walkLookedAgain = false
      if !pageMoved { canvas.show(step.shownMarks, on: target) }
      return
    }
    circling = Task { [weak self] in
      var found: [FoundWords] = []
      for attempt in 0..<(pageMoved ? 1 : 4) {
        if attempt > 0 { try? await Task.sleep(for: .milliseconds(300)) }
        guard let reading = self?.screen.find(words, on: target) else { return }
        found = await reading.value
        // The user may have clicked, scrolled, spoken or stopped while the screen was being read.
        guard !Task.isCancelled, self?.walker.step == step else { return }
        if !found.isEmpty { break }
      }
      guard let self else { return }
      if found.isEmpty {
        if pageMoved { return }
        if !self.walkLookedAgain {
          self.walkLookedAgain = true
          return self.walker.lookAgain()
        }
      }
      self.walkLookedAgain = false
      self.walkPlaced = !found.isEmpty
      let placed = step.placed(on: found, display: target.frame.size)
      self.canvas.show(placed.shownMarks, on: target)
      self.walker.move(to: placed.marks.map { screenRect(for: $0, in: target.frame) })
    }
  }

  /// Circle `step` and wait for the user to do it.
  private func watchStep(_ step: WalkStep, on target: NSScreen) {
    walker.watch(step, targets: step.marks.map { screenRect(for: $0, in: target.frame) }, on: target)
    walk = step
    walkScreen = target
    walkOwnsMarks = true
    walkPlaced = false
    circle(step, on: target, pageMoved: false)
  }

  /// While a walkthrough is on, either Fiever is busy with it or a circle waits for the user. Many
  /// things can end an answer without a next step (no internet, a short press of the keys, words nobody
  /// could hear), and each used to leave "Step 3" under the notch with nothing behind it. So whenever
  /// Fiever goes quiet with nothing waiting, the current step comes back. If its button is gone by now,
  /// circle() asks the helper to look again.
  private func resumeWalk() {
    guard machine.state == .idle, let step = walk, !walker.isWatching, let target = walkScreen else { return }
    watchStep(step, on: target)
  }

  /// Forget the walkthrough and take its circles off, without telling the helper.
  private func dropWalk() {
    circling?.cancel()
    walker.stop()
    walk = nil
    walkLookedAgain = false
    if walkOwnsMarks { perform(.clearHighlights) }
    walkOwnsMarks = false
  }

  /// The user ends the walkthrough: Esc, the Stop pill, or ten minutes away from the Mac. An answer
  /// still going for it stops too, and its circles go.
  func stopWalk(_ why: WalkStopReason) {
    guard let step = walk else { return }
    dropWalk()
    helper.send(.walkStop(walkId: step.walkId, why: why))
    if machine.state == .thinking || machine.state == .speaking { handle(.escape) }
    refreshClear()
  }

  // ---- watching along ----

  /// "Watch with me" and "stop watching", asked by voice.
  private func watch(on: Bool) -> ActionResult {
    guard on else {
      guard watcher.isOn else { return ActionResult(.notFound, "Fiever wasn't watching.") }
      watcher.stop(.asked)
      return ActionResult(.done)
    }
    guard settings.sharesScreen else {
      return ActionResult(.refused, "The user has switched off Let Fiever see my screen, in Settings > Screen.")
    }
    guard ScreenCapturer.isAllowed else {
      Task.detached { ScreenCapturer.askOnce() }
      return ActionResult(.notAllowed, "It needs Screen Recording.")
    }
    // The display the user was on when they asked.
    watcher.start(on: screen.lastCapturedDisplay ?? CGMainDisplayID())
    return ActionResult(.done, settings.hearsWatching ? "You see the screen and hear its sound from now on." : "You see the screen from now on, without sound: that is off in Settings > Screen.")
  }

  /// The Stop pill under the notch.
  func stopWatching() { watcher.stop(.asked) }

  /// Nil: watching began. Otherwise it ended, and when the user didn't ask for that, the notch says why.
  private func watchingChanged(_ ended: WatchTogether.StopReason?) {
    isWatching = ended == nil
    if ended == nil { openEyes() } else { closeEyes() }
    dock.model.watching = watchLabel
    if ended != nil { speakers.putBack() }
    switch ended {
    case nil, .asked, .quitting: break
    case .stillness: show("Stopped watching. Nothing moved for 10 minutes.")
    case .longEnough: show("Stopped watching. That was 5 hours.")
    case .switchedOff: show("Stopped watching. Snapshots are off.")
    case .notAllowed: show("Stopped watching. Allow Screen Recording in System Settings.")
    case .lostScreen: show("Stopped watching. The screen can't be captured.")
    }
  }

  @ObservationIgnored private var eyesClosing: Task<Void, Never>?

  /// The island opens first, and then the logo draws itself in it.
  private func openEyes() {
    eyesClosing?.cancel()
    eyes = EyesMotion(began: Date.timeIntervalSinceReferenceDate + 0.2, seed: .random(in: 0...UInt64.max))
    eyes.isStill = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    watchFace = .pick(looks: true, hears: settings.hearsWatching)
  }

  private func showEyes(_ face: WatchFace) {
    guard isWatching else { return }
    eyes.open(face.eyesAreOpen, at: Date.timeIntervalSinceReferenceDate)
    if face.bars != .moving { watchSound.stop() }
    if watchFace != face { watchFace = face }
    if dock.model.watching != watchLabel { dock.model.watching = watchLabel }
  }

  /// The eyes close, and then the island shrinks back into the notch.
  private func closeEyes() {
    watchSound.stop()
    eyes.open(false, at: Date.timeIntervalSinceReferenceDate)
    eyesClosing?.cancel()
    eyesClosing = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(320))
      if !Task.isCancelled { self?.watchFace = nil }
    }
  }

  /// The island is open, so the little robot faces beside the notch step aside for it. `width`: how wide it is
  /// while only the eyes are in it. Clicking those opens the home, like clicking the notch.
  func islandOpened(_ open: Bool, eyesWidth width: CGFloat?) {
    dock.islandOpened(open, eyesWidth: width)
  }

  /// The display the island is on, so questions and robots appear there too.
  func islandMoved(to screen: NSScreen) {
    dock.display = screen
  }

  /// Fiever's open widgets, with their places on the display in the pictures. Nil when there are none.
  private func manageWidget(_ message: AppMessage) {
    helper.wakeIfStopped()
    _ = helper.send(message)
  }

  private func openWidgets() -> [OpenWidget]? {
    let open = desk.list(on: screen.lastCapturedScreen?.frame)
    return open.isEmpty ? nil : open
  }

  private func refreshClear() {
    let drawn = panel.isVisible || canvas.hasDrawing
    if canClear != drawn { canClear = drawn }
  }

  /// Send the current keys, model and voice. The helper keeps the conversation.
  private func settingsChanged() {
    let city = cleanCity(settings.city)
    helper.send(
      .configure(
        keys: settings.keys, model: settings.model, voiceId: settings.voiceId,
        region: cleanRegion(Locale.current.region?.identifier), city: city.isEmpty ? nil : city,
        learn: settings.learnsAboutMe, fast: settings.fast))
  }

  private func received(_ message: HelperMessage) {
    switch message {
    case .placesFind(let id, let queries, let near):
      places.find(id: id, queries: queries, near: near) { [weak self] answer in
        self?.helper.send(.placesFound(id: id, answer: answer))
      }
    case .placesCancel(let id): places.cancel(id: id)
    case .watchLook(let id, let from, let to):
      Task { [weak self] in
        guard let self else { return }
        let (picture, said) = await self.watcher.lookBack(from: from, to: to)
        self.helper.send(.watchLooked(id: id, picture: picture, said: said))
      }
    case .watchHeard(let id, let text): watcher.heard(id, text)
    case .notice(let text): show(text)
    case .appDo(let id, _, let action):
      Task { [weak self] in
        guard let self else { return }
        let result = await self.actions.run(id: id, action)
        self.helper.send(.appDid(id: id, result: result))
      }
    case .appCancel(let id): actions.cancel(id)
    case .keyChecked(let id, let result): settingsModel.keys.received(id: id, result: result)
    case .voiceSample(let id, let pcm): settingsModel.preview.received(id: id, pcm: pcm)
    case .voiceSampleEnd(let id, let message): settingsModel.preview.ended(id: id, message: message)
    case .jobs(let jobs): robotsChanged(jobs)
    case .widgetShow(let widget): kept.show(widget)
    case .widgetHide(let id): kept.close(id)
    case .widgetSay(let did, let text): handle(.toTell(did: did, text: text))
    case .widgets(let names):
      dock.model.widgets = names
      kept.know(names.map(\.id))
    case .history(let entries): if dock.model.entries != entries { dock.model.entries = entries }
    case .widgetUpdate(let widget):
      // A build that just ended says so in the notch, once.
      if live.update(widget) { show("\(widget.title) \(widget.state.rawValue)") }
    default:
      // Before the machine hears it, because the last message of an answer can end it.
      if machine.state != .idle { recorder.hear(message, during: machine.liveTurnId) }
      handle(.helper(message))
    }
  }

  /// The answer that was being listened to is over, or a new one began: keep it if it was in 3D.
  private func keepTake() {
    guard let turn = recorder.listeningTo, machine.state == .idle || machine.liveTurnId != turn else { return }
    let dark = NSApp.effectiveAppearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
    if let (take, sound) = recorder.finish(dark: dark) { clips.keep(take, voice: sound) }
  }

  /// A card was clicked. A video plays in its own window, and anything else opens in the browser.
  /// Unknown numbers and links that aren't plain http(s) do nothing.
  private func openCard(_ number: Int) {
    guard let url = links.link(for: number) else { return }
    if let id = VideoID(link: url) { return video.play(id, title: "") }
    NSWorkspace.shared.open(url)
  }

  func shutDown() {
    mic.stop()
    watcher.stop(.quitting)
    speakers.putBackNow()
    screen.discard()
    canvas.clear()
    voice.stop()
    panel.orderOut(nil)
    kept.closeAll()
    video.closeVideo()
    live.orderOut(nil)
    momentClock?.cancel()
    dock.shutDown()
    actions.reset()
    helper.shutDown()
  }

  private func hotkeyAction(_ action: HotkeyAction) {
    lastWords?.cancel()
    guard action == .commit else {
      guard action == .start else { return handle(.hotkey(action)) }
      settingsModel.preview.stop()  // or the microphone would hear it
      helper.wakeIfStopped()  // it starts with the settings, so this turn's messages come after them
      onTurnStarted()
      // The user is asking something. The walkthrough waits: the answer may carry it on, or end it.
      walker.stop()
      // With a robot's question open in the dock, the words answer that robot.
      let answering = dock.answering
      dock.closeHome()  // the listening island needs the space
      // Listening starts first. Finding the text box asks the front app over Accessibility, which a
      // slow app can stretch out, and the user's first word must not wait for that.
      handle(.hotkey(.start, answering: answering))
      if answering == nil {
        watcher.questionBegins()
        actions.typer.remember(readSelection: settings.sharesScreen, hidden: frontAppIsHidden)
      }
      return
    }
    screen.release()
    // People let go of the keys as they finish their last word, and the microphone hands over
    // sound about a tenth of a second late. Waiting a moment keeps that word.
    lastWords = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(120))
      guard let self, !Task.isCancelled else { return }
      for piece in self.mic.finish() { self.handle(.micAudio(piece)) }
      self.handle(.hotkey(.commit))
    }
  }

  /// Carrying out an effect can cause another event straight away (the microphone fails to start,
  /// say). Events wait in line, so each one is finished before the next begins.
  private func handle(_ event: TurnEvent) {
    events.append(event)
    guard !working else { return }
    working = true
    while !events.isEmpty {
      let effects = machine.handle(events.removeFirst())
      // The new state goes first, so a video that starts with this event already knows Fiever is quiet.
      if state != machine.state {
        state = machine.state
        video.fiever(isBusy: state != .idle)
        // The spotlight lasts while Fiever talks about the thing. The rest of the pen stays.
        if state == .idle { canvas.answerEnded() }
      }
      for effect in effects { perform(effect) }
      // However listening ended, and before Fiever's answer is played.
      if machine.state != .listening { speakers.putBack() }
    }
    working = false
    resumeWalk()
    keepTake()
    refreshShownState()
    refreshClear()
    refreshStage()
    watchForStall()
  }

  @ObservationIgnored private var pauseClock: Task<Void, Never>?

  /// Between two sentences the speaker is often empty for a moment. Only a pause of half a second
  /// changes the look, so the notch doesn't flicker.
  private func refreshShownState() {
    guard machine.isPausedMidAnswer else {
      pauseClock?.cancel()
      pauseClock = nil
      if shownState != machine.state { shownState = machine.state }
      return
    }
    guard pauseClock == nil else { return }  // already counting, or already showing it
    pauseClock = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(500))
      guard let self, !Task.isCancelled else { return }
      self.shownState = .thinking
    }
  }

  @ObservationIgnored private var stallWatch: Task<Void, Never>?

  /// While thinking or speaking, anything that happens restarts a 90-second clock. If it runs out,
  /// the turn is stuck (a helper that hangs without stopping, say) and is ended with a message.
  private func watchForStall() {
    stallWatch?.cancel()
    guard machine.state == .thinking || machine.state == .speaking else { return }
    let turnId = machine.liveTurnId
    stallWatch = Task { [weak self] in
      try? await Task.sleep(for: .seconds(90))
      guard !Task.isCancelled else { return }
      self?.handle(.stalled(turnId: turnId))
    }
  }

  private func perform(_ effect: TurnEffect) {
    switch effect {
    case .startMic:
      message = nil
      panel.resetPlacement()
      if watcher.isOn { speakers.silence() }
      mic.start()
    case .stopMic: mic.stop()
    case .startMarks: screen.start()
    case .discardMarks: screen.discard()
    case .finishMarks(let turnId):
      // Takes a fraction of a second. If the user has moved on by then, TurnMachine ignores it.
      let pictures = screen.finish()
      Task { [weak self] in
        async let watched = self?.watcher.shown()
        var screen = await pictures.value
        screen.watch = await watched ?? nil
        // Where the cursor was when the keys went down, so the agent knows whether it can type.
        screen.textBox = self?.actions.typer.box
        // Also when the screen isn't shared: these are Fiever's own windows, not the user's.
        screen.widgets = self?.openWidgets()
        self?.handle(.screenReady(turnId: turnId, screen))
      }
    case .send(let message):
      // While the helper is restarting nobody can answer. End the turn instead of waiting forever.
      if !helper.send(message) { handle(.helperStopped) }
    case .play(let line, let pcm): voice.play(line: line, pcm: pcm)
    case .endLine(let line): voice.endLine(line)
    case .stopPlayback: voice.stop()
    case .showMessage(let text): show(text)
    case .startDrawing:
      panel.setAvoidanceRects(screen.lastMarkRects + kept.visibleFrames + (live.shownFrame.map { [$0] } ?? []))
      panel.keepClear(canvas.keepClearRects)
      panel.startDrawing()
    case .draw(let line, let code): panel.draw(line: line, code: code)
    case .revealLine(let line, let seconds): panel.revealLine(line, seconds: seconds)
    case .finishDrawing: panel.finishDrawing()
    case .addSource(let number, let url): links.add(number: number, url: url)
    case .drawMap(let turnId, let number, let placeIds):
      // The picture goes back in as a message, so TurnMachine decides whether it still comes in time.
      let appearance = panel.effectiveAppearance
      Task { [weak self] in
        guard let jpeg = await self?.places.picture(of: placeIds, appearance: appearance) else { return }
        self?.handle(.helper(.turnPhoto(turnId: turnId, number: number, mime: "image/jpeg", data: jpeg)))
      }
    case .askQuestion(let new): question = new
    case .endQuestion: question = nil
    case .playVideo(let id, let title): video.play(id, title: title)
    case .watchWalk(let step):
      // The user clicked on while this step was being chosen, so it is for a page that is gone. What
      // they did is reported in a moment, and the helper then takes this step back.
      guard !walker.hasPending, let target = screen.lastCapturedScreen ?? NSScreen.main else { return }
      watchStep(step, on: target)
    case .lookForWalk(let turnId):
      guard let target = walkScreen ?? screen.lastCapturedScreen ?? NSScreen.main else {
        return handle(.screenReady(turnId: turnId, Screen(status: .failed)))
      }
      let picture = screen.snapshot(of: target, afterClick: walkClicked)
      Task { [weak self] in
        let shot = await picture.value
        self?.handle(.screenReady(turnId: turnId, shot))
      }
    case .walkEnded(let walkId, let reason):
      guard walk == nil || walk?.walkId == walkId else { return }
      let wasOn = walk != nil
      dropWalk()
      if reason == .done, wasOn { show("Done") }
    case .drawCanvas(let item):
      // Spots are in the units of the snapshot's display.
      if let targetScreen = screen.lastCapturedScreen ?? NSScreen.main { canvas.draw(item, on: targetScreen) }
    case .revealOrder(let id, let count): canvas.reveal(order: id, count: count)
    case .clearHighlights: canvas.clear()
    case .placeWidgets(let anchor, let besideVideo, let size):
      // Beside the video: where its window is, or where it will open when the answer ends.
      let rect =
        besideVideo
        ? video.placementFrame
        : anchor.flatMap { anchor -> CGRect? in
          guard let target = screen.lastCapturedScreen ?? NSScreen.main else { return nil }
          let mark = ScreenMark(x: anchor.x, y: anchor.y, width: anchor.width, height: anchor.height)
          return screenRect(for: mark, in: target.frame)
        }
      panel.place(anchor: rect, size: size)
    case .showPhoto(let number, let mime, let data): panel.showPhoto(number: number, mime: mime, data: data)
    }
  }

  /// The user has hidden the app in front from Fiever in Settings, so it is never read or typed into.
  private var frontAppIsHidden: Bool {
    let id = NSWorkspace.shared.frontmostApplication?.bundleIdentifier?.lowercased() ?? ""
    return settings.blockedIDs.contains { id == $0.lowercased() || id.hasPrefix($0.lowercased() + ".") }
  }

  /// The helper's newest list of robots. A robot that needs the user taps the trackpad once.
  private func robotsChanged(_ jobs: [JobView]) {
    let pulses = robots.update(jobs)
    dock.update(robots.ordered)
    // Only on a real change: each set wakes the island, and the list comes up to four times a second.
    if waitingRobot != robots.waiting { waitingRobot = robots.waiting }
    let busy = robots.ordered.filter { $0.state == .running }
    if busyRobots != busy { busyRobots = busy }
    for pulse in pulses {
      switch pulse {
      case .needsYou(let job):
        NSHapticFeedbackManager.defaultPerformer.perform(.generic, performanceTime: .now)
        askingRobots.insert(job.id)
      case .started(let job), .finished(let job), .failed(let job): moments.append(job)
      }
    }
    askingRobots.formIntersection(jobs.filter { $0.state == .question }.map(\.id))
    refreshStage()
    runMoments()
  }

  /// Picks the card for right now. Called after anything that could change it.
  private func refreshStage() {
    if dock.model.question != question { dock.model.question = question }
    let robot = robots.ordered.first { askingRobots.contains($0.id) }
    let robotAsks = robot.flatMap { job in job.question.map { OpenQuestion(text: $0.text, options: $0.options, robot: job) } }
    let new = NotchStage.pick(
      homeIsOpen: dock.homeIsOpen, state: machine.state, moment: moments.first, question: question ?? robotAsks,
      cardShowing: actions.hasCard)
    dock.show(new)
    if stage != new { stage = new }
  }

  /// Shows each robot's moment for its few seconds. The clock only runs while the user can see it, and
  /// it waits while the pointer is on the card, so nothing closes under a click.
  private func runMoments() {
    guard momentClock == nil, !moments.isEmpty else { return }
    momentClock = Task { [weak self] in
      var seen = 0.0
      while let self, let job = self.moments.first, !Task.isCancelled {
        // Two robots at once: the first one makes room sooner.
        let length = !job.isWorking ? 9.0 : self.moments.count > 1 ? 3.2 : 5.2
        if self.dock.homeIsOpen { seen = length }  // the home shows every robot already
        if seen < length {
          try? await Task.sleep(for: .milliseconds(100))
          if self.stage == .arrival(job) || self.stage == .news(job), !self.dock.isPointedAt { seen += 0.1 }
          continue
        }
        if self.stage == .arrival(job) {
          self.dock.robotLeaves()
          try? await Task.sleep(for: .milliseconds(520))
        }
        seen = 0
        self.moments.removeAll { $0 == job }
        self.refreshStage()
      }
      self?.momentClock = nil
    }
  }

  /// The ✕ on a question: the one that shows now goes.
  private func closeQuestion() {
    if question != nil { question = nil } else { askingRobots.removeAll() }
    refreshStage()
  }

  private func show(_ text: String) {
    message = text
    hideMessage?.cancel()
    hideMessage = Task { [weak self] in
      try? await Task.sleep(for: .seconds(5))
      if !Task.isCancelled { self?.message = nil }
    }
  }
}
