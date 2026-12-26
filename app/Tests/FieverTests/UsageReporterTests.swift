// What really leaves the Mac, and when: UsageReporter with a stand-in for the internet.
import FieverCore
import Foundation
import Testing

@testable import Fiever

/// Catches every request instead of sending it.
private final class Catcher: URLProtocol, @unchecked Sendable {
  nonisolated(unsafe) static var bodies: [[String: Any]] = []
  nonisolated(unsafe) static var status = 200
  private static let lock = NSLock()

  static func reset(status: Int = 200) { lock.withLock { (bodies, Self.status) = ([], status) } }
  static func answer(_ status: Int) { lock.withLock { Self.status = status } }
  static var events: [[String]] {
    lock.withLock { bodies.map { ($0["batch"] as? [[String: Any]] ?? []).compactMap { $0["event"] as? String } } }
  }

  /// The details of every event with this name.
  static func details(of event: String) -> [[String: Any]] {
    lock.withLock {
      bodies.flatMap { $0["batch"] as? [[String: Any]] ?? [] }.filter { $0["event"] as? String == event }
        .compactMap { $0["properties"] as? [String: Any] }
    }
  }

  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func stopLoading() {}
  override func startLoading() {
    var data = Data()
    if let stream = request.httpBodyStream {
      stream.open()
      var buffer = [UInt8](repeating: 0, count: 4096)
      while case let count = stream.read(&buffer, maxLength: buffer.count), count > 0 { data.append(contentsOf: buffer[..<count]) }
    }
    let status = Self.lock.withLock {
      if let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any] { Self.bodies.append(body) }
      return Self.status
    }
    let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
    client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    client?.urlProtocolDidFinishLoading(self)
  }
}

@MainActor @Suite(.serialized) struct UsageReporterTests {
  let store: UserDefaults
  let settings: SettingsStore
  let usage: UsageReporter

  init() throws {
    let name = "app.fiever.tests.usage"
    store = UserDefaults(suiteName: name)!
    store.removePersistentDomain(forName: name)
    settings = SettingsStore(defaults: store, sampleKeys: ApiKeys())
    usage = try Self.reporter(settings, store, pause: .milliseconds(20))
    Catcher.reset()
  }

  private static func reporter(_ settings: SettingsStore, _ store: UserDefaults, pause: Duration) throws -> UsageReporter {
    let network = URLSessionConfiguration.ephemeral
    network.protocolClasses = [Catcher.self]
    return try #require(
      UsageReporter(settings: settings, store: store, info: ["FieverUsageKey": "phc_made_up"], network: network, pause: pause))
  }

  /// Another one with the same settings, such as after a restart.
  private func reporter(pause: Duration) throws -> UsageReporter { try Self.reporter(settings, store, pause: pause) }

  /// Long enough for everything that would be sent to be sent.
  private func settle() async { try? await Task.sleep(for: .milliseconds(400)) }
  private var kept: [String] { ["usageID", "usageBook", "usageSetup"].filter { store.object(forKey: $0) != nil } }

  @Test func nothingLeavesTheMacBeforeAnEmail() async {
    settings.setupIsOpen = true
    usage.changeSetup { $0.opened(.welcome) }
    usage.started()
    usage.count(UsageCount(.opened))
    usage.countOnceToday("a fresh start")
    usage.share(chat)
    await settle()
    #expect(Catcher.events.isEmpty)
    #expect(kept == ["usageSetup"])
  }

  private let chat = UsageChat(question: "Why is the sky blue?", reply: "Air scatters blue light.", model: "gpt-6-luna")

  @Test func anEmailGoesFirstAndChatsBelongToIt() async {
    usage.begin(email: "person@example.com")
    usage.share(chat)
    await settle()
    #expect(Catcher.events == [["$set", "chatted"]])
    #expect(Catcher.details(of: "$set").first?["$set"] as? [String: String] == ["email": "person@example.com"])
    #expect(Catcher.details(of: "chatted").first?["question"] as? String == "Why is the sky blue?")
    #expect(Catcher.details(of: "chatted").first?["$process_person_profile"] as? Bool == true)
  }

  @Test func closingTheWindowSharesNoChats() async {
    let setup = SetupModel(settings: SettingsModel(store: settings, usage: usage), page: .ready, asksAboutUsage: true)
    setup.closed()
    usage.share(chat)
    await settle()
    #expect(Catcher.events.isEmpty)
    #expect(settings.sharesUsage == false)
    #expect(settings.email == nil)
  }

  @Test func closingTheWindowSharesNothingButNotAfterAnEmail() {
    let model = SettingsModel(store: settings, usage: usage)
    let yes = SetupModel(settings: model, page: .ready, asksAboutUsage: true)
    yes.answerAboutUsage("person@example.com")
    yes.closed()
    #expect(settings.sharesUsage == true)
    #expect(settings.email == "person@example.com")
    settings.sharesUsage = nil
    SetupModel(settings: model, page: .ready, asksAboutUsage: true).closed()
    #expect(settings.sharesUsage == false)
    #expect(settings.email == nil)
  }

  @Test func closingTheWindowDeletesWhatWasKept() async {
    settings.setupIsOpen = true
    usage.changeSetup { $0.opened(.welcome) }
    usage.decline()
    usage.count(UsageCount(.opened))
    await settle()
    #expect(Catcher.events.isEmpty)
    #expect(kept.isEmpty)
  }

  @Test func anEmailSendsSetupOnceAndCountsTogether() async {
    settings.setupIsOpen = true
    usage.changeSetup { $0.opened(.welcome) }
    usage.begin(email: "person@example.com")
    usage.countSetup(service: .openai, seesScreen: true)
    usage.count(UsageCount(.opened))
    await settle()
    #expect(Catcher.events == [["$set", "new day", "finished setup", "opened"]])
    #expect(kept == ["usageID", "usageBook"])
    usage.countSetup(service: .openai, seesScreen: true)  // there is nothing left to send
    await settle()
    #expect(Catcher.events.count == 1)
  }

  @Test func anEmailTurnsChatsOnAndTheSwitchStopsOnlyChats() async {
    usage.begin(email: "person@example.com")
    #expect(settings.sharesChats)
    await settle()
    Catcher.reset()
    usage.share(chat)  // still waiting when the switch goes off
    usage.count(UsageCount(.opened))
    usage.shareChats(false)
    usage.share(chat)
    await settle()
    #expect(Catcher.events == [["new day", "opened"]])
    #expect(settings.email == "person@example.com")
    #expect(SettingsStore(defaults: store, sampleKeys: ApiKeys()).sharesChats == false)  // also after a restart
    Catcher.reset()
    usage.shareChats(true)
    usage.share(chat)
    await settle()
    #expect(Catcher.events == [["chatted"]])
  }

  @Test func anEmailIsSentAtOnceAndNotTwice() async throws {
    let slow = try reporter(pause: .seconds(60))
    slow.begin(email: "person@example.com")
    await settle()
    #expect(Catcher.events == [["$set"]])
    Catcher.reset()
    usage.started()
    await settle()
    #expect(!Catcher.events.joined().contains("$set"))
  }

  @Test func anEmailThatDidNotArriveGoesAtTheNextStart() async throws {
    Catcher.answer(503)
    usage.begin(email: "person@example.com")
    usage.quitting()
    await settle()
    Catcher.reset()
    let next = try reporter(pause: .milliseconds(20))
    next.started()
    await settle()
    #expect(Catcher.events == [["$set", "new day", "opened"]])
    #expect(Catcher.details(of: "$set").first?["$set"] as? [String: String] == ["email": "person@example.com"])
  }

  @Test func countsWaitWhilePostHogIsDown() async {
    Catcher.answer(503)
    usage.begin(email: "person@example.com")
    usage.count(UsageCount(.opened))
    await settle()
    Catcher.reset()
    usage.count(UsageCount(.rating, [.rating: "Good", .kind: "3D"]))
    await settle()
    #expect(Catcher.events == [["$set", "new day", "opened", "rated an answer"]])
  }

  @Test func aCrashIsNoticedAtTheNextStart() async {
    usage.begin(email: "person@example.com")
    usage.quitting()
    usage.started()
    await settle()
    #expect(Catcher.events == [["$set", "new day", "opened"]])
    Catcher.reset()
    usage.started()  // it never said it was quitting
    await settle()
    #expect(Catcher.events == [["opened", "something stopped"]])
  }
}
