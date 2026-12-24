// Watches the screen along with the user, so they can ask about a video at any moment.
//
//   "watch with me" ──▶ start() ──▶ once a second: one screenshot ──▶ a tiny look ──▶ WatchJudge
//                                                       │                                 │
//                                                       └── kept only when it says so ◀───┘
//                                                                     │
//   a question ──▶ shown(): the last three things that were on        ▼
//   "what was on earlier?" ──▶ lookBack(from:to:) ◀──────────── WatchAlbum, in memory
//
// Nothing is sent anywhere until the user asks. Nothing is written to disk or logged. stop() forgets it all.
//
// It takes single screenshots, not a video stream, because each one asks macOS again which apps are open:
// an app under "Never show these apps" that was opened a second ago is already left out.

import AppKit
import Carbon.HIToolbox
import FieverCore

@MainActor
final class WatchTogether {
  enum StopReason: Equatable {
    case asked, stillness, notAllowed, lostScreen, switchedOff, quitting
  }

  /// Watching began or ended. AppController shows it under the notch.
  var onChanged: (StopReason?) -> Void = { _ in }
  /// The window of Fiever's own video, which is worth watching too. Its other windows are left out.
  var ownVideo: () -> CGWindowID? = { nil }

  private(set) var display: CGDirectDisplayID?
  var isOn: Bool { loop != nil }

  private static let pace = Duration.seconds(1)
  /// Nothing has moved for half a minute: look half as often, to save the battery.
  private static let restingPace = Duration.seconds(2)
  private static let restingAfter = 30.0
  /// Nothing has moved for this long: the user has gone, so stop.
  private static let stillnessLimit = 600.0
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
  private var failures = 0
  /// Since when most of the screen has been pure black.
  private var blackSince: Double?
  /// The moment the keys went down, while its picture is being made.
  private var pinning: Task<Void, Never>?
  /// Every start has its own number, so a screenshot that comes late can't land in the next session.
  private var session = 0

  init(settings: SettingsStore) {
    self.settings = settings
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
        try? await Task.sleep(for: self.now - self.judge.lastChange > Self.restingAfter ? Self.restingPace : Self.pace)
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
    failures = 0
    blackSince = nil
    pinning = nil
    display = nil
  }

  // ---- one look ----

  private func look(_ mine: Int) async {
    guard settings.sharesScreen else { return stop(.switchedOff) }
    if now - judge.lastChange > Self.stillnessLimit { return stop(.stillness) }
    // macOS says when a password field has the keyboard. Nothing is looked at until that is over.
    if IsSecureEventInputEnabled() || Self.screenIsLocked { return }
    // An unplugged display: carry on with the main one.
    if let current = display, CGDisplayIsOnline(current) == 0 { display = CGMainDisplayID() }
    guard let display else { return }

    let at = now
    let shot = await Self.take(display, hiding: settings.blockedIDs, showing: Set([ownVideo()].compactMap { $0 }))
    guard session == mine else { return }
    switch shot {
    case .failure(.notAllowed): return stop(.notAllowed)
    case .failure(.failed):
      failures += 1
      if failures >= Self.mostFailures { stop(.lostScreen) }
    case .success(let (image, look)):
      failures = 0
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
      }
      if verdict.keepShot { await keepShot(image, at: at) }
    }
  }

  private func keepShot(_ image: CGImage, at time: Double) async {
    let mine = session
    guard let jpeg = await Self.compress(image, longSide: Self.shotSide), session == mine else { return }
    album.addShot(jpeg, at: time)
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

  /// The keys went down. By the time the user has asked, a film is somewhere else, so keep this moment.
  func questionBegins() {
    guard isOn, judge.isFilm, let newest else { return }
    judge.keptLast(at: newest.at)
    pinning = Task { await keepShot(newest.image, at: newest.at) }
  }

  /// What goes with a question: how long it has been watching, and the last few things that were on.
  /// The screen as it is now comes separately, as with every question.
  func shown() async -> WatchNews? {
    guard isOn else { return nil }
    await pinning?.value
    let isBlack = blackSince.map { now - $0 >= Self.blackAfter } ?? false
    let news = WatchNews(seconds: now, kept: album.pictures.count, black: isBlack ? true : nil)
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

  /// What was on between these times: one picture in full size, or up to twelve on one sheet.
  func lookBack(from: Double, to: Double) async -> WatchedPicture? {
    let pictures = watchSheetPick(album.between(min(from, to), max(from, to)))
    return await Self.sheet(pictures, until: max(from, to))
  }

  @concurrent
  private nonisolated static func sheet(_ pictures: [WatchPicture], until: Double) async -> WatchedPicture? {
    // Of a page that came back, the last time in the part that was asked about.
    let times = pictures.compactMap { picture in picture.times.last { $0.from <= until } ?? picture.times.first }
    if pictures.count == 1 { return WatchedPicture(jpeg: pictures[0].jpeg, times: times) }
    return makeWatchSheet(zip(pictures, times).map { ($0.jpeg, watchClock($1.from)) }).map { WatchedPicture(jpeg: $0, times: times) }
  }
}
