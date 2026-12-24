// Goes through every event Fiever can count, and checks that nothing but the listed words can be sent.
import Foundation
import Testing

@testable import FieverCore

private let every: [UsageEvent] =
  [.opened]
  + UsageCompany.allCases.flatMap { ai in [true, false].map { .setUp(ai: ai, seesScreen: $0) } }
  + UsageAnswer.allCases.flatMap { how in
    UsageWait.allCases.flatMap { wait in UsageModel.allCases.map { .answered(how, wait: wait, model: $0) } }
  }
  + UsageFeature.allCases.map { .used($0) }
  + UsageService.allCases.flatMap { service in UsageProblem.allCases.map { .failed(service, $0) } }

private let report = UsageReport(info: ["FieverUsageKey": "phc_made_up"], version: "0.1.0 (212)", system: "26.2")!

private func sent(_ event: UsageEvent, id: UUID = UUID()) throws -> [String: Any] {
  try #require(try JSONSerialization.jsonObject(with: report.body(event, id: id)) as? [String: Any])
}

@Test func onlyTheListedWordsCanBeSent() throws {
  let words = Set(
    UsageCompany.allCases.map(\.rawValue) + ["yes", "no"] + UsageAnswer.allCases.map(\.rawValue)
      + UsageWait.allCases.map(\.rawValue) + UsageModel.allCases.map(\.rawValue) + UsageFeature.allCases.map(\.rawValue)
      + UsageService.allCases.map(\.rawValue) + UsageProblem.allCases.map(\.rawValue))
  let names: Set = ["ai", "sees_screen", "answer", "wait", "model", "feature", "service", "problem"]
  for event in every {
    let body = try sent(event)
    #expect(Set(body.keys) == ["api_key", "event", "distinct_id", "timestamp", "properties"])
    var properties = try #require(body["properties"] as? [String: Any])
    #expect(properties.removeValue(forKey: "version") as? String == "0.1.0 (212)")
    #expect(properties.removeValue(forKey: "macos") as? String == "26.2")
    #expect(properties.removeValue(forKey: "$process_person_profile") as? Bool == false)
    #expect(properties.removeValue(forKey: "$geoip_disable") as? Bool == true)
    #expect(names.isSuperset(of: properties.keys))
    for value in properties.values { #expect(words.contains(value as? String ?? "not a word")) }
  }
}

@Test func aBuildFromTheCodeCanSendNothing() {
  func report(_ info: [String: Any]) -> UsageReport? { UsageReport(info: info, version: "1", system: "26") }
  #expect(report([:]) == nil)
  #expect(report(["FieverUsageKey": ""]) == nil)
  #expect(report(["FieverUsageKey": "phx_a_private_key"]) == nil)
  #expect(report(["FieverUsageKey": "phc_a"])?.address.absoluteString == "https://eu.i.posthog.com/i/v0/e/")
  #expect(report(["FieverUsageKey": "phc_a", "FieverUsageHost": "http://example.com"])?.host.host() == "eu.i.posthog.com")
}

@Test func whatTheHelperSaysBecomesOnlyAFixedChoice() {
  var counter = UsageCounter()
  counter.asked()
  #expect(counter.hear(.usage(tool: "search_web", service: nil, problem: nil)) == .used(.search))
  #expect(counter.hear(.usage(tool: "search_web", service: nil, problem: nil)) == nil)  // once for each question
  #expect(counter.hear(.usage(tool: "my secret plan", service: nil, problem: nil)) == nil)
  #expect(counter.hear(.usage(tool: nil, service: "OpenAI", problem: "limit")) == .failed(.openai, .limit))
  #expect(counter.hear(.usage(tool: nil, service: "OpenAI", problem: "it said: my secret")) == nil)
  counter.asked()
  #expect(counter.hear(.usage(tool: "search_web", service: nil, problem: nil)) == .used(.search))
}

@Test func anAnswerIsCountedByItsKindAndItsWait() {
  var counter = UsageCounter()
  let start = Date(timeIntervalSince1970: 0)
  counter.asked(at: start)
  _ = counter.hear(.turnDrawing(turnId: "a", line: 0, code: #"engine = Figure("Rocket engine", [shell])"#))
  _ = counter.hear(.turnDrawing(turnId: "a", line: 1, code: #"shell = Lathe([[0, 1]])"#))
  counter.spoke(at: start.addingTimeInterval(3))
  counter.spoke(at: start.addingTimeInterval(30))
  #expect(counter.finished(model: "gpt-6-luna") == .answered(.threeD, wait: .under4, model: .luna))
  #expect(counter.finished(model: "gpt-6-luna") == nil)

  counter.asked(at: start)
  #expect(counter.finished(model: "gpt-6-luna") == nil)  // nothing was said
  counter.asked(at: start)
  counter.spoke(at: start.addingTimeInterval(1))
  #expect(counter.finished(model: "a made-up model") == .answered(.spoken, wait: .under2, model: .other))
}

@Test func theUserReadsAboutEveryKindOfEvent() {
  #expect(UsageEvent.explained.count == Set(every.map(\.name)).count)
}
