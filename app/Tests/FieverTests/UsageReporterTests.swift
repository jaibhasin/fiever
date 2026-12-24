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
    let network = URLSessionConfiguration.ephemeral
    network.protocolClasses = [Catcher.self]
    usage = try #require(
      UsageReporter(
        settings: settings, store: store, info: ["FieverUsageKey": "phc_made_up"], network: network, pause: .milliseconds(20)))
    Catcher.reset()
  }

  /// Long enough for everything that would be sent to be sent.
  private func settle() async { try? await Task.sleep(for: .milliseconds(400)) }
  private var kept: [String] { ["usageID", "usageBook", "usageSetup"].filter { store.object(forKey: $0) != nil } }

  @Test func nothingLeavesTheMacBeforeAYes() async {
    settings.setupIsOpen = true
    usage.changeSetup { $0.opened(.welcome) }
    usage.started()
    usage.count(UsageCount(.opened))
    usage.countOnceToday("a fresh start")
    await settle()
    #expect(Catcher.events.isEmpty)
    #expect(kept == ["usageSetup"])
  }

  @Test func aNoDeletesWhatWasKept() async {
    settings.setupIsOpen = true
    usage.changeSetup { $0.opened(.welcome) }
    usage.allow(false)
    usage.count(UsageCount(.opened))
    await settle()
    #expect(Catcher.events.isEmpty)
    #expect(kept.isEmpty)
  }

  @Test func aYesSendsSetupOnceAndCountsTogether() async {
    settings.setupIsOpen = true
    usage.changeSetup { $0.opened(.welcome) }
    usage.allow(true)
    usage.countSetup(service: .openai, seesScreen: true)
    usage.count(UsageCount(.opened))
    await settle()
    #expect(Catcher.events == [["new day", "finished setup", "opened"]])
    #expect(kept == ["usageID", "usageBook"])
    usage.countSetup(service: .openai, seesScreen: true)  // there is nothing left to send
    await settle()
    #expect(Catcher.events.count == 1)
  }

  @Test func switchingItOffStopsWhatWasAboutToGo() async {
    usage.allow(true)
    usage.count(UsageCount(.opened))
    usage.allow(false)
    await settle()
    #expect(Catcher.events.isEmpty)
    #expect(kept.isEmpty)
  }

  @Test func countsWaitWhilePostHogIsDown() async {
    Catcher.answer(503)
    usage.allow(true)
    usage.count(UsageCount(.opened))
    await settle()
    Catcher.reset()
    usage.count(UsageCount(.rating, [.rating: "Good", .kind: "3D"]))
    await settle()
    #expect(Catcher.events == [["new day", "opened", "rated an answer"]])
  }

  @Test func aCrashIsNoticedAtTheNextStart() async {
    usage.allow(true)
    usage.quitting()
    usage.started()
    await settle()
    #expect(Catcher.events == [["new day", "opened"]])
    Catcher.reset()
    usage.started()  // it never said it was quitting
    await settle()
    #expect(Catcher.events == [["opened", "something stopped"]])
  }
}
