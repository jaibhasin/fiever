// Sends what the user shares, and only after they said yes: their email, the counts of UsageList.swift,
// and their chats.
//
//   said yes ──▶ count() or share() ──▶ waits up to half a minute for more ──▶ one request to PostHog
//   said no, or switched it off ──▶ everything kept for it is deleted, and requests under way are cancelled
//
// They wait only in memory. Without internet they are tried again later, until Fiever quits.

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
  /// A whole day of heavy use is far less. More than this means PostHog can't be reached for long.
  private static let most = 500

  /// Nil in a build without a key, such as every build from the code (packaging/make-dmg.sh puts it in).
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

  /// The user said yes.
  var isOn: Bool { settings.sharesUsage == true }

  /// "Continue" with an email, the window closed without one, or the switch in Settings, which has no email to give.
  func allow(_ yes: Bool, email: String? = nil) {
    guard yes else {
      settings.sharesUsage = false
      return forget()
    }
    settings.sharesUsage = true
    changeBook { $0.isRunning = true }
    if let email {
      settings.email = email
      wait(UsageEntry(email: email, at: .now))
    }
  }

  private func forget() {
    settings.email = nil
    for key in [Self.idKey, Self.bookKey, Self.setupKey] { store.removeObject(forKey: key) }
    sending?.cancel()
    (sending, waiting) = (nil, [])
    session.invalidateAndCancel()
    session = URLSession(configuration: network)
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
    if isOn { wait(UsageEntry(chat, at: .now)) }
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

  /// Kept on this Mac only, until the question at the end of setup has its answer.
  func changeSetup(_ change: (inout UsageSetup) -> Void) {
    guard settings.sharesUsage == nil, settings.setupIsOpen else { return }
    var setup: UsageSetup = load(Self.setupKey) ?? UsageSetup()
    change(&setup)
    save(setup, Self.setupKey)
  }

  /// After a yes: how setup went is sent once, and no longer kept.
  func countSetup(service: KeyService, seesScreen: Bool) {
    if let setup: UsageSetup = load(Self.setupKey) { count(setup.count(service: service, seesScreen: seesScreen)) }
    forgetSetup()
  }

  func forgetSetup() { store.removeObject(forKey: Self.setupKey) }

  // ---- sending ----

  private func wait(_ entry: UsageEntry) {
    waiting.append(entry)
    if waiting.count > Self.most { waiting.removeFirst(waiting.count - Self.most) }
    guard sending == nil else { return }
    sending = Task { [weak self, pause] in
      try? await Task.sleep(for: pause)
      if !Task.isCancelled { await self?.send() }
    }
  }

  private func send() async {
    let entries = waiting
    waiting = []
    var request = URLRequest(url: report.address, timeoutInterval: 20)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = report.body(entries, id: id, isKnown: settings.email != nil)
    let answer = (try? await session.data(for: request))?.1 as? HTTPURLResponse
    guard !Task.isCancelled else { return }  // switched off meanwhile
    sending = nil
    // No answer, or trouble at PostHog: they go along with the next count. A refusal would only repeat.
    if (answer?.statusCode ?? 500) >= 500 { waiting = Array((entries + waiting).suffix(Self.most)) }
  }

  // ---- what is kept on this Mac ----

  private static let idKey = "usageID"
  private static let bookKey = "usageBook"
  private static let setupKey = "usageSetup"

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
