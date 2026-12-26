// Sends what the user shares, and only after they gave their email: the email, the counts of
// UsageList.swift, and their chats.
//
//   gave an email ──▶ count() or share() ──▶ waits up to half a minute for more ──▶ one request to PostHog
//   closed the window instead ──▶ everything kept for it is deleted, and nothing is ever sent
//   turned chats off in Settings ──▶ chats that haven't left are dropped, the counts go on
//
// They wait only in memory. Without internet they are tried again later, until Fiever quits. Only the
// email is remembered longer, until it has arrived, because it is given just once.

import FieverCore
import Foundation

@MainActor
final class UsageReporter {
  /// The Mac and the settings, for the first count of each day. AppController knows them.
  var dayFacts: () -> [UsageDetail: UsageValue] = { [:] }

  private let settings: SettingsStore
  private let store: UserDefaults
  private let report: UsageReport
  private let network: URLSessionConfiguration
  private let pause: Duration
  private var session: URLSession
  private var waiting: [UsageEntry] = []
  private var sending: Task<Void, Never>?
  /// What the request under way holds.
  private var leaving: [UsageEntry] = []
  /// A whole day of heavy use is far less. More than this means PostHog can't be reached for long.
  private static let most = 500

  /// Nil in a build without a key (packaging/usage-key).
  /// `pause`: how long the first count waits for others to go with it.
  init?(
    settings: SettingsStore, store: UserDefaults = .standard, info: [String: Any] = Bundle.main.infoDictionary ?? [:],
    network: URLSessionConfiguration = .ephemeral, pause: Duration = .seconds(30)
  ) {
    let system = ProcessInfo.processInfo.operatingSystemVersion
    guard let report = UsageReport(
      info: info, version: AppCopy.current.version, system: "\(system.majorVersion).\(system.minorVersion)")
    else { return nil }
    self.settings = settings
    self.store = store
    self.report = report
    (self.network, self.pause, session) = (network, pause, URLSession(configuration: network))
  }

  /// The user gave their email.
  var isOn: Bool { settings.sharesUsage == true }

  /// "Continue" with an email. It turns on everything: the counts and the chats.
  func begin(email: String) {
    settings.sharesUsage = true
    settings.email = email
    changeBook { $0.isRunning = true }
    store.set(true, forKey: Self.emailWaitsKey)
    sendEmail()
  }

  /// The window was closed without an email.
  func decline() {
    settings.sharesUsage = false
    settings.email = nil
    for key in [Self.idKey, Self.bookKey, Self.setupKey, Self.emailWaitsKey] { store.removeObject(forKey: key) }
    stopSending()
    waiting = []
  }

  /// The switch in Settings. Turning it off also takes back chats that are still waiting or on their way.
  func shareChats(_ yes: Bool) {
    settings.sharesChats = yes
    guard !yes, (leaving + waiting).contains(where: \.isChat) else { return }
    let rest = (leaving + waiting).filter { !$0.isChat }
    stopSending()
    waiting = []
    rest.forEach { wait($0) }
  }

  private func stopSending() {
    sending?.cancel()
    (sending, leaving) = (nil, [])
    session.invalidateAndCancel()
    session = URLSession(configuration: network)
  }

  /// Without the usual pause, because someone who is trying Fiever out may quit right after setup.
  private func sendEmail() {
    guard let email = settings.email, store.bool(forKey: Self.emailWaitsKey),
      !(leaving + waiting).contains(where: \.isEmail)
    else { return }
    wait(UsageEntry(email: email, at: .now), pause: .zero)
  }

  // ---- counting ----

  func count(_ count: UsageCount) {
    guard isOn else { return }
    var day: [UsageDetail: UsageValue]?
    changeBook {
      day = $0.newDay(UsageBook.day())
      if count.answeredKind != nil { $0.answered() }
    }
    if let day { wait(UsageEntry(UsageCount(.day, dayFacts().merging(day) { $1 }), at: .now)) }
    wait(UsageEntry(count, at: .now))
  }

  /// One question and its answer.
  func share(_ chat: UsageChat) {
    if isOn, settings.sharesChats { wait(UsageEntry(chat, at: .now)) }
  }

  /// For things that would otherwise be counted all day long.
  func countOnceToday(_ feature: String) {
    guard isOn else { return }
    var isFirst = false
    changeBook { isFirst = $0.isFirstToday(feature) }
    if isFirst { count(UsageCount(.feature, [.feature: .word(feature), .went: "worked"])) }
  }

  /// Taps of the keys that weren't questions. They are told once a day, as one number.
  func slipped(_ times: Int) {
    if isOn, times > 0 { changeBook { $0.slipped(times) } }
  }

  /// Fiever has started. If it is still marked as running, it didn't quit properly last time.
  func started() {
    guard isOn else { return }
    sendEmail()  // if it didn't arrive last time
    let crashed = book?.isRunning == true
    changeBook { $0.isRunning = true }
    count(UsageCount(.opened))
    if crashed { count(UsageCount(.broke, [.broken: "Fiever"])) }
  }

  func quitting() {
    if isOn { changeBook { $0.isRunning = false } }
    changeSetup { $0.left() }
  }

  // ---- "How was that?" ----

  func mayAskRating(_ kind: String) -> Bool {
    isOn && book?.mayAskRating(kind: kind, day: UsageBook.day()) == true
  }

  func askedRating(_ kind: String) { changeBook { $0.askedRating(kind: kind, day: UsageBook.day()) } }

  // ---- the first run, before there is an answer ----

  /// Kept on this Mac only, until the email page at the end of setup has its answer.
  func changeSetup(_ change: (inout UsageSetup) -> Void) {
    guard settings.sharesUsage == nil, settings.setupIsOpen else { return }
    var setup: UsageSetup = load(Self.setupKey) ?? UsageSetup()
    change(&setup)
    save(setup, Self.setupKey)
  }

  /// After an email: how setup went is sent once, and no longer kept.
  func countSetup(service: KeyService, seesScreen: Bool) {
    if let setup: UsageSetup = load(Self.setupKey) { count(setup.count(service: service, seesScreen: seesScreen)) }
    forgetSetup()
  }

  func forgetSetup() { store.removeObject(forKey: Self.setupKey) }

  // ---- sending ----

  private func wait(_ entry: UsageEntry, pause: Duration? = nil) {
    waiting.append(entry)
    if waiting.count > Self.most { waiting.removeFirst(waiting.count - Self.most) }
    guard sending == nil else { return }
    let pause = pause ?? self.pause
    sending = Task { [weak self] in
      try? await Task.sleep(for: pause)
      if !Task.isCancelled { await self?.send() }
    }
  }

  private func send() async {
    let entries = waiting
    (leaving, waiting) = (entries, [])
    var request = URLRequest(url: report.address, timeoutInterval: 20)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = report.body(entries, id: id, isKnown: settings.email != nil)
    let answer = (try? await session.data(for: request))?.1 as? HTTPURLResponse
    guard !Task.isCancelled else { return }  // stopSending() has taken care of them
    (sending, leaving) = (nil, [])
    let status = answer?.statusCode ?? 500
    if (200..<300).contains(status), entries.contains(where: \.isEmail) { store.removeObject(forKey: Self.emailWaitsKey) }
    // No answer, or trouble at PostHog: they go along with the next count. A refusal would only repeat.
    if status >= 500 { waiting = Array((entries + waiting).suffix(Self.most)) }
  }

  // ---- what is kept on this Mac ----

  private static let idKey = "usageID"
  private static let bookKey = "usageBook"
  private static let setupKey = "usageSetup"
  /// The email was given but hasn't arrived yet.
  private static let emailWaitsKey = "usageEmailWaits"

  /// Made the first time something is counted. It says nothing about the user or the Mac.
  private var id: UUID {
    if let saved = store.string(forKey: Self.idKey).flatMap(UUID.init) { return saved }
    let new = UUID()
    store.set(new.uuidString, forKey: Self.idKey)
    return new
  }

  private var book: UsageBook? { load(Self.bookKey) }

  private func changeBook(_ change: (inout UsageBook) -> Void) {
    var new = book ?? UsageBook(day: UsageBook.day())
    let old = new
    change(&new)
    if new != old || book == nil { save(new, Self.bookKey) }
  }

  private func load<Value: Decodable>(_ key: String) -> Value? {
    store.data(forKey: key).flatMap { try? JSONDecoder().decode(Value.self, from: $0) }
  }

  private func save(_ value: some Encodable, _ key: String) { store.set(try? JSONEncoder().encode(value), forKey: key) }
}
