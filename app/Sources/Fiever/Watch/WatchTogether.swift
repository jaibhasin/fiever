// Watches the screen along with the user, so they can ask about a video at any moment.
//
//   "watch with me" ──▶ start() ──▶ once a second: one screenshot ──▶ a tiny look ──▶ WatchJudge
//                                                       │                                 │
//                                                       └── kept only when it says so ◀───┘
//                                                                     │
//   a question ──▶ shown(): the last three things that were on        ▼
//   "what was on earlier?" ──▶ lookBack(from:to:) ◀──────────── WatchAlbum, in memory
//                                      ▲
//   the Mac's sound ──▶ WatchEar ──▶ onSound ──▶ text comes back in heard() ──▶ WatchWords, in memory
//
// No picture is sent anywhere until the user asks. Sound with a voice in it is, to become text. Nothing is
// written to disk or logged. stop() forgets it all.
//
// It takes single screenshots, not a video stream, because each one asks macOS again which apps are open:
// an app under "Never show these apps" that was opened a second ago is already left out.

import AppKit
import Carbon.HIToolbox
import FieverCore

@MainActor
final class WatchTogether {
  enum StopReason: Equatable {
    case asked, stillness, longEnough, notAllowed, lostScreen, switchedOff, quitting
  }

  /// Watching began or ended. AppController shows it under the notch.
  var onChanged: (StopReason?) -> Void = { _ in }
  /// The window of Fiever's own video, which is worth watching too. Its other windows are left out.
  var ownVideo: () -> CGWindowID? = { nil }

  /// What it takes in right now, whenever that changes.
  var onFace: (WatchFace) -> Void = { _ in }
  /// How loud the Mac's sound is, 0 to 1.
  var onLevel: (Double) -> Void = { _ in }
  /// A picture was kept.
  var onKept: () -> Void = {}

  /// Turn this sound into text. The answer comes to heard() with the same id. False: nobody is there to do it.
  var onSound: (String, Data) -> Bool = { _, _ in false }

  private(set) var display: CGDirectDisplayID?
  var isOn: Bool { loop != nil }

  private static let pace = Duration.seconds(1)
  /// Nothing has moved for half a minute: look half as often, to save the battery.
  private static let restingPace = Duration.seconds(2)
  private static let restingAfter = 30.0
  /// Nothing has moved for this long: the user has gone, so stop.
  private static let stillnessLimit = 600.0
  /// Longer than any film. Text costs money by the minute, so it doesn't go on all night.
  private static let longest = 5.0 * 3600
  /// How long a question waits for the text of the last words, and when text is given up on. The helper waits
  /// 2 seconds for the screen (SCREEN_WAIT_MS), and that comes in the same message.
  private static let patience = 1.0
  private static let mostPatience = 20.0
  private static let mostFailures = 10
  /// A black gap between two scenes is shorter than this.
  private static let blackAfter = 8.0
  /// A film's moment needn't be readable to the last letter.
  private static let shotSide = 1280.0

  private let settings: SettingsStore
  private var loop: Task<Void, Never>?
  private var began = ContinuousClock.now
  private var judge = WatchJudge()
  private var album = WatchAlbum()
  /// The newest screenshot, and the one of the page that is on hold. Not compressed yet, so keeping them costs nothing.
  private var newest: (image: CGImage, at: Double)?
  private var held: CGImage?
  private let ear = WatchEar()
  private var words = WatchWords()
  /// The stretches whose text hasn't come back yet.
  private var unheard: [String: WatchTime] = [:]
  private var pieces = 0
  private var failures = 0
  private var face: WatchFace?
  /// Since when most of the screen has been pure black.
  private var blackSince: Double?
  /// The moment the keys went down, while its picture is being made.
  private var pinning: Task<Void, Never>?
  private var handing: Task<Void, Never>?
  /// Every start has its own number, so a screenshot that comes late can't land in the next session.
  private var session = 0

  init(settings: SettingsStore) {
    self.settings = settings
    ear.onPiece = { [weak self] in self?.send($0) }
    ear.onLevel = { [weak self] in self?.onLevel($0) }
  }

  private var now: Double { began.duration(to: .now) / .seconds(1) }

  /// Begin on this display. Starting again moves it there and forgets what was seen on the other one.
  func start(on display: CGDirectDisplayID) {
    if isOn, self.display == display { return }
    forget()
    self.display = display
    began = .now
    session += 1
    let mine = session
    loop = Task { [weak self] in
      while !Task.isCancelled {
        guard let self, self.session == mine else { return }
        await self.look(mine)
        try? await Task.sleep(for: self.now - self.lastNews > Self.restingAfter ? Self.restingPace : Self.pace)
      }
    }
    onChanged(nil)
  }

  func stop(_ why: StopReason) {
    guard isOn else { return }
    forget()
    onChanged(why)
  }

  private func forget() {
    loop?.cancel()
    loop = nil
    session += 1
    judge = WatchJudge()
    album = WatchAlbum()
    newest = nil
    held = nil
    ear.stop()
    words = WatchWords()
    unheard = [:]
    failures = 0
    face = nil
    blackSince = nil
    pinning = nil
    handing = nil
    display = nil
  }

  // ---- one look ----

  private func look(_ mine: Int) async {
    guard settings.sharesScreen else { return stop(.switchedOff) }
    if now - lastNews > Self.stillnessLimit { return stop(.stillness) }
    if now > Self.longest { return stop(.longEnough) }
    // macOS says when a password field has the keyboard. Nothing is looked at or heard until that is over.
    if IsSecureEventInputEnabled() || Self.screenIsLocked {
      ear.stop()
      return show(looks: false, hears: settings.hearsWatching)
    }
    // An unplugged display: carry on with the main one.
    if let current = display, CGDisplayIsOnline(current) == 0 { display = CGMainDisplayID() }
    guard let display else { return }
    var hears = false
    if settings.hearsWatching {
      let works = await ear.listen(on: display, hiding: settings.blockedIDs, since: began)
      guard session == mine else { return }
      hears = works
      if !works { words.miss(WatchTime(from: now, to: now)) }
    } else {
      ear.stop()
    }

    let at = now
    let shot = await Self.take(display, hiding: settings.blockedIDs, showing: Set([ownVideo()].compactMap { $0 }))
    guard session == mine else { return }
    switch shot {
    case .failure(.notAllowed): return stop(.notAllowed)
    case .failure(.failed):
      failures += 1
      if failures >= Self.mostFailures { return stop(.lostScreen) }
      // One that fails is soon followed by one that works.
      if failures > 1 { show(looks: false, hears: hears) }
    case .success(let (image, look)):
      failures = 0
      show(looks: true, hears: hears)
      blackSince = look.blackShare >= 0.5 ? blackSince ?? at : nil
      let before = newest?.at ?? at
      let verdict = judge.see(look, at: at)
      let gone = held
      if verdict.letGo { held = nil }
      if verdict.hold { held = image }
      newest = (image, at)
      if let page = verdict.keepHeld, let gone {
        let jpeg = album.needsPicture(for: page) ? await Self.compress(gone) : nil
        guard session == mine else { return }
        album.add(page, until: before, jpeg: jpeg)
        if jpeg != nil { onKept() }
      }
      if verdict.keepShot { await keepShot(image, at: at) }
    }
  }

  private func keepShot(_ image: CGImage, at time: Double) async {
    let mine = session
    guard let jpeg = await Self.compress(image, longSide: Self.shotSide), session == mine else { return }
    album.addShot(jpeg, at: time)
    onKept()
  }

  private func show(looks: Bool, hears: Bool) {
    let new = WatchFace.pick(looks: looks, hears: hears)
    guard new != face else { return }
    face = new
    onFace(new)
  }

  /// When something last moved or was said. A slide can stay on for a quarter of an hour of talking.
  private var lastNews: Double { max(judge.lastChange, words.all.last?.to ?? 0) }

  // ---- the sound ----

  private func send(_ piece: WatchCutter.Piece) {
    guard isOn, settings.sharesScreen, settings.hearsWatching, ear.leavesOutAll(settings.blockedIDs) else { return }
    pieces += 1
    let id = "s\(pieces)"
    if onSound(id, piece.samples.withUnsafeBytes { Data($0) }) { unheard[id] = piece.time } else { words.miss(piece.time) }
  }

  /// The text of a stretch of sound, "" when it held no words, nil when that failed. One from before a stop
  /// is ignored: its id is forgotten.
  func heard(_ id: String, _ text: String?) {
    guard let time = unheard.removeValue(forKey: id) else { return }
    guard let text else { return words.miss(time) }
    if !text.isEmpty { words.add(text, at: time) }
  }

  /// The last words may still be on their way. They were sent when the keys went down. False: some of them
  /// didn't come in time for this question.
  private func waitForWords() async -> Bool {
    for (id, time) in unheard where now - time.to >= Self.mostPatience {
      unheard[id] = nil
      words.miss(time)
    }
    let waiting = Set(unheard.keys)
    let start = now
    while !waiting.isDisjoint(with: unheard.keys), now - start < Self.patience { try? await Task.sleep(for: .milliseconds(50)) }
    return waiting.isDisjoint(with: unheard.keys)
  }

  /// Off the main thread, so a screenshot never makes the notch stutter.
  @concurrent
  private nonisolated static func take(
    _ display: CGDirectDisplayID, hiding hidden: Set<String>, showing own: Set<CGWindowID>
  ) async -> Result<(CGImage, WatchLook), ScreenCapturer.Failure> {
    do throws(ScreenCapturer.Failure) {
      let image = try await ScreenCapturer().capture(display: display, hiding: hidden, showing: own)
      guard let look = WatchLook(image) else { return .failure(.failed) }
      return .success((image, look))
    } catch {
      return .failure(error)
    }
  }

  private static var screenIsLocked: Bool {
    let session = CGSessionCopyCurrentDictionary() as? [String: Any]
    return session?["CGSSessionScreenIsLocked"] as? Bool == true || CGDisplayIsAsleep(CGMainDisplayID()) != 0
  }

  @concurrent
  private nonisolated static func compress(_ image: CGImage, longSide: Double = snapshotMaxSide) async -> Data? {
    makeSnapshot(image, mark: nil, displaySize: .zero, longSide: longSide)
  }

  // ---- what the AI gets ----

  /// The keys went down. By the time the user has asked, a film is somewhere else, so keep this moment and
  /// have the last words turned into text.
  func questionBegins() {
    guard isOn else { return }
    handing = Task { await ear.handOver() }
    guard judge.isFilm, let newest else { return }
    judge.keptLast(at: newest.at)
    pinning = Task { await keepShot(newest.image, at: newest.at) }
  }

  /// What goes with a question: how long it has been watching, the last few things that were on, and what was
  /// said just now.
  /// The screen as it is now comes separately, as with every question.
  func shown() async -> WatchNews? {
    guard isOn else { return nil }
    let mine = session
    await pinning?.value
    await handing?.value
    let isComplete = await waitForWords()
    guard session == mine else { return nil }
    let isBlack = blackSince.map { now - $0 >= Self.blackAfter } ?? false
    let hears = !settings.hearsWatching ? WatchHearing.off : isComplete && !words.areMissing(at: now) ? .on : .failed
    let news = WatchNews(
      seconds: now, kept: album.pictures.count, black: isBlack ? true : nil, hears: hears, said: words.latest(at: now))
    return await Self.with(album.latest(WatchNews.most), news)
  }

  @concurrent
  private nonisolated static func with(_ pictures: [WatchPicture], _ news: WatchNews) async -> WatchNews {
    var news = news
    news.recent = pictures.compactMap { picture in
      shrinkWatchPicture(picture.jpeg).map { WatchedPicture(jpeg: $0, times: Array(picture.times.suffix(3))) }
    }
    return news
  }

  /// What was on between these times, one picture in full size or up to twelve on one sheet, and what was said.
  func lookBack(from: Double, to: Double) async -> (WatchedPicture?, [WatchedWords]) {
    // The AI asks in whole seconds, as the clock shows them, and means all of the last one.
    let (from, to) = (min(from, to).rounded(.down), max(from, to).rounded(.down) + 0.999)
    let said = words.between(from, to)
    return (await Self.sheet(watchSheetPick(album.between(from, to)), until: to), said)
  }

  @concurrent
  private nonisolated static func sheet(_ pictures: [WatchPicture], until: Double) async -> WatchedPicture? {
    // Of a page that came back, the last time in the part that was asked about.
    let times = pictures.compactMap { $0.time(before: until) }
    if pictures.count == 1 { return WatchedPicture(jpeg: pictures[0].jpeg, times: times) }
    return makeWatchSheet(zip(pictures, times).map { ($0.jpeg, watchClock($1.from)) }).map { WatchedPicture(jpeg: $0, times: times) }
  }
}
