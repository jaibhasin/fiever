// The counts: that nothing but the listed words and steps can be sent, that people can read the whole
// list, and that what happens in the app becomes the right count.
import Foundation
import Testing

@testable import FieverCore

private let report = UsageReport(info: ["FieverUsageKey": "phc_made_up"], version: "0.1.0 (212)", system: "26.2")!

private func sent(_ count: UsageCount, at time: Date = .now, id: UUID = UUID()) throws -> [String: Any] {
  let body = try #require(try JSONSerialization.jsonObject(with: report.body([UsageEntry(count, at: time)], id: id)) as? [String: Any])
  #expect(Set(body.keys) == ["api_key", "batch"])
  return try #require((body["batch"] as? [[String: Any]])?.first)
}

// ---- the list ----

@Test func onlyTheListedWordsAndStepsCanBeSent() throws {
  let tries: [UsageValue] = ["my secret plan", "none", "yes", true, false, .number(-1), 0, 3.7, 1_000_000, .number(.nan), .number(.infinity)]
  for event in UsageEvent.allCases {
    for value in tries {
      // Every detail there is, also those that don't belong to this event.
      let count = UsageCount(event, Dictionary(uniqueKeysWithValues: UsageDetail.allCases.map { ($0, value) }))
      let entry = try sent(count)
      #expect(Set(entry.keys) == ["event", "distinct_id", "uuid", "timestamp", "properties"])
      #expect(entry["event"] as? String == event.rawValue)
      var properties = try #require(entry["properties"] as? [String: Any])
      #expect(properties.removeValue(forKey: "version") as? String == "0.1.0 (212)")
      #expect(properties.removeValue(forKey: "macos") as? String == "26.2")
      #expect(properties.removeValue(forKey: "$process_person_profile") as? Bool == false)
      #expect(properties.removeValue(forKey: "$geoip_disable") as? Bool == true)
      for (name, value) in properties {
        let detail = try #require(UsageDetail(rawValue: name))
        #expect(event.details.contains(detail))
        switch detail.holds {
        case .words(let words): #expect(words.contains(value as? String ?? "not a word"))
        case .yesNo: #expect(["yes", "no"].contains(value as? String))
        case .steps(let steps): #expect(steps.contains(value as? Int ?? -1))
        }
      }
    }
  }
}

@Test func aNumberIsRoundedDownToItsStep() {
  func step(_ number: Double) -> UsageFact? { UsageCount(.feature, [.took: .number(number)]).facts[.took] }
  #expect(step(0.4) == .step(0))
  #expect(step(3.9) == .step(2))
  #expect(step(4) == .step(4))
  #expect(step(500) == .step(8))
  #expect(step(-2) == nil)
}

@Test func onlyTheHourIsTold() throws {
  let entry = try sent(UsageCount(.opened), at: Date(timeIntervalSince1970: 3600 * 5 + 1234))
  #expect(entry["timestamp"] as? String == "1970-01-01T05:00:00Z")
}

@Test func aChatKeepsItsWordsAndItsTime() throws {
  let chat = UsageEntry(UsageChat(question: "Why is the sky blue?", reply: "Air scatters blue light.", model: "gpt-6-luna"), at: Date(timeIntervalSince1970: 3600 * 5 + 1234))
  let body = try #require(try JSONSerialization.jsonObject(with: report.body([chat], id: UUID(), isKnown: true)) as? [String: Any])
  let entry = try #require((body["batch"] as? [[String: Any]])?.first)
  #expect(entry["event"] as? String == "chatted")
  #expect(entry["timestamp"] as? String == "1970-01-01T05:20:34Z")
  let properties = try #require(entry["properties"] as? [String: Any])
  #expect(properties["question"] as? String == "Why is the sky blue?")
  #expect(properties["answer"] as? String == "Air scatters blue light.")
  #expect(properties["$process_person_profile"] as? Bool == true)
  #expect(properties["$geoip_disable"] as? Bool == true)
}

@Test func onlyARealEmailGoesOn() {
  #expect(cleanEmail("  a.person@mail.example.com ") == "a.person@mail.example.com")
  for typed in ["", "none", "jai@", "@example.com", "jai@example", "two words@example.com", "a@b@example.com", "jai@example..com"] {
    #expect(cleanEmail(typed) == nil, "\(typed)")
  }
}

@Test func everythingIsInTheListThatPeopleRead() throws {
  #expect(UsageGroup.all.flatMap(\.events).count == UsageEvent.allCases.count)
  #expect(Set(UsageGroup.all.flatMap(\.events)) == Set(UsageEvent.allCases))
  #expect(Set(UsageEvent.allCases.flatMap(\.details)) == Set(UsageDetail.allCases))
  let page = URL(filePath: #filePath).deletingLastPathComponent().appending(path: "../../../docs/privacy.md")
  let inDocs = try String(contentsOf: page, encoding: .utf8).contains(UsageGroup.table)
  if !inDocs { print("The table for docs/privacy.md:\n\(UsageGroup.table)\n") }
  #expect(inDocs, "docs/privacy.md has another list than UsageList.swift. The right table is printed above.")
}

@Test func aBuildFromTheCodeCanSendNothing() {
  func report(_ info: [String: Any]) -> UsageReport? { UsageReport(info: info, version: "1", system: "26") }
  #expect(report([:]) == nil)
  #expect(report(["FieverUsageKey": ""]) == nil)
  #expect(report(["FieverUsageKey": "phx_a_private_key"]) == nil)
  #expect(report(["FieverUsageKey": "phc_a"])?.address.absoluteString == "https://eu.i.posthog.com/batch/")
  #expect(report(["FieverUsageKey": "phc_a", "FieverUsageHost": "http://example.com"])?.host.host() == "eu.i.posthog.com")
}

@Test func theMacIsToldOnlyRoughly() {
  #expect(usageChip("Apple M4 Pro") == "M4")
  #expect(usageChip("Apple M12") == "M12")
  #expect(UsageCount(.day, [.chip: "M12"]).facts[.chip] == .word("other"))
  #expect(usageChip("Intel(R) Core(TM) i7") == "other")
}

// ---- questions ----

/// Plays a story of events to a TurnMachine and the counter together, as AppController does.
private struct Story {
  var machine = TurnMachine(makeId: { "a" })
  var counter = UsageCounter()
  var now = Date(timeIntervalSince1970: 1_000_000)

  mutating func after(_ seconds: Double, _ event: TurnEvent) -> [UsageCount] {
    now += seconds
    let before = machine.state
    _ = machine.handle(event)
    return counter.see(event, from: before, to: machine.state, model: "gpt-6-luna", fast: false, at: now)
  }
  mutating func ask(holding seconds: Double = 3) {
    _ = after(0, .hotkey(.start))
    _ = after(seconds, .hotkey(.commit))
  }
  /// The rest of an answer whose sound has begun.
  mutating func finish(after seconds: Double) -> [UsageCount] {
    _ = after(0, .helper(.turnSpeech(turnId: "a", line: 0, pcm: Data([0, 0]))))
    _ = after(0, .helper(.turnDone(turnId: "a")))
    return after(seconds, .playbackFinished)
  }
}

@Test func aQuestionIsCountedOnceWithItsTimes() throws {
  var story = Story()
  story.ask(holding: 3)
  _ = story.after(1.5, .helper(.turnDrawing(turnId: "a", line: 0, code: #"engine = Figure("Rocket engine", [shell, gas])"#)))
  _ = story.after(0, .helper(.turnDrawing(turnId: "a", line: 1, code: #"gas = Flow([[0, 1, 0], [0, 2, 0]])"#)))
  _ = story.after(1, .playbackStarted)
  let stats = TurnStats(heardMs: 420, read: 12_400, saved: 9000, written: 820, pictures: 1, lookups: 2, language: "English")
  #expect(story.counter.hear(.turnStats(turnId: "a", stats)) == nil)
  let counts = story.finish(after: 12)
  #expect(counts.count == 1)
  #expect(
    counts.first?.facts == [
      .asked: .word("spoken"), .held: .step(2), .ended: .word("answered"), .lastEnded: .word("none"), .kind: .word("3D"),
      .moves: .word("yes"), .parts: .step(1), .heardAfter: .step(0), .drawingAfter: .step(1), .wordAfter: .step(2),
      .doneAfter: .step(10), .length: .step(10), .model: .word("gpt-6-luna"), .fast: .word("no"), .language: .word("English"),
      .lookups: .step(2), .pictures: .step(1), .read: .step(10_000), .saved: .step(5000), .written: .step(500),
    ])
  #expect(counts.first?.answeredKind == "3D")
}

@Test func anAnswerThatIsCutOffIsCountedAsThat() {
  var story = Story()
  story.ask()
  _ = story.after(2, .playbackStarted)
  let first = story.after(1, .hotkey(.start))  // talks over it, at once
  #expect(first.first?.facts[.ended] == .word("cut off"))
  #expect(first.first?.answeredKind == nil)
  _ = story.after(2, .hotkey(.commit))
  let second = story.after(1, .escape)  // before a word was said
  #expect(second.first?.facts[.ended] == .word("stopped before the first word"))
  #expect(second.first?.facts[.lastEnded] == .word("cut off"))
  #expect(second.first?.facts[.sinceLast] == .step(0))
}

@Test func aTapOfTheKeysIsASlipAndNoQuestion() {
  var story = Story()
  #expect(story.after(0, .hotkey(.start)).isEmpty)
  #expect(story.after(0.1, .hotkey(.cancel)).isEmpty)
  #expect(story.counter.takeSlips() == 1)
  #expect(story.counter.takeSlips() == 0)
}

@Test func silenceAndFailuresAreToldApart() {
  var story = Story()
  story.ask()
  #expect(story.after(1, .helper(.turnEmpty(turnId: "a"))).first?.facts[.ended] == .word("nothing heard"))
  story.ask()
  #expect(story.after(1, .helper(.turnFailed(turnId: "a", message: "secret"))).first?.facts[.ended] == .word("failed"))
  _ = story.after(1, .reply("27 inch"))
  let stuck = story.after(90, .stalled(turnId: "a"))
  #expect(stuck.map(\.event) == [.broke, .question])
  #expect(stuck.last?.facts[.asked] == .word("typed or clicked"))
}

@Test func answeringASubagentIsNotAQuestion() {
  var story = Story()
  _ = story.after(0, .hotkey(.start, answering: RobotAnswer(id: "n", robot: "Nova")))
  _ = story.after(2, .hotkey(.commit))
  #expect(story.after(1, .helper(.turnDone(turnId: "a"))).isEmpty)
}

// ---- features, and what is done with an answer ----

@Test func aFeatureCountsOnceForEachQuestion() {
  var story = Story()
  let search = HelperMessage.usage(UsageNote(tool: "search_web", went: "worked", ms: 2300))
  #expect(story.counter.hear(search) == nil)  // nobody asked anything
  story.ask()
  #expect(story.counter.hear(search) == UsageCount(.feature, [.feature: "web search", .went: "worked", .took: 2]))
  #expect(story.counter.hear(search) == nil)
  #expect(story.counter.hear(.usage(UsageNote(tool: "brand_new", went: "failed", ms: 10)))?.facts[.feature] == .word("other"))
  #expect(story.counter.hear(.usage(UsageNote(tool: "check_jobs", went: "worked", ms: 10))) == nil)
  #expect(
    story.counter.hear(.usage(UsageNote(service: "OpenAI", problem: "limit")))
      == UsageCount(.failed, [.service: "OpenAI", .problem: "limit"]))
}

@Test func whatIsDoneWithAnAnswerCountsOnce() {
  var story = Story()
  #expect(story.counter.did("opened a card") == nil)  // there is no answer yet
  story.ask()
  _ = story.after(1, .helper(.turnDrawing(turnId: "a", line: 0, code: #"a = Figure("Lock", [b])"#)))
  #expect(story.counter.closed(at: story.now + 60) == nil)  // looked at for a while
  _ = story.after(1, .playbackStarted)
  _ = story.finish(after: 1)
  #expect(story.counter.turned() == UsageCount(.reaction, [.reaction: "turned the 3D", .kind: "3D"]))
  #expect(story.counter.turned() == nil)
  #expect(story.counter.closed(at: story.now)?.facts[.reaction] == .word("closed it within 5 seconds"))

  story.ask()  // and closed while Fiever still talks about it
  _ = story.after(1, .helper(.turnDrawing(turnId: "a", line: 0, code: "b = Card(\"x\", [])")))
  #expect(story.counter.closed(at: story.now)?.facts[.kind] == .word("cards or a sketch"))
  _ = story.finish(after: 1)
  #expect(story.counter.closed(at: story.now) == nil)
}

@Test func longTasksAreCountedWhenTheyEnd() {
  var counter = UsageCounter()
  let start = Date(timeIntervalSince1970: 0)
  func job(_ id: String, _ state: JobState) -> JobView {
    JobView(id: id, robot: "Nova", name: "secret", kind: .research, state: state, color: 0, line: "secret")
  }
  #expect(counter.see([job("old", .running)], at: start).isEmpty)
  #expect(counter.see([job("old", .done), job("new", .running)], at: start).isEmpty)  // the old one began before Fiever did
  let done = counter.see([job("old", .done), job("new", .done)], at: start + 400)
  #expect(done == [UsageCount(.task, [.task: "research", .taskEnded: "finished", .taskMinutes: 5])])
  #expect(counter.see([job("new", .done)], at: start + 500).isEmpty)
}

// ---- what is remembered on the Mac ----

@Test func setupIsAddedUpPageByPage() {
  var setup = UsageSetup()
  let start = Date(timeIntervalSince1970: 0)
  setup.opened(.welcome, at: start)
  setup.opened(.keys, at: start + 30)
  setup.keyRefused(.sarvam)
  setup.opened(.permissions, at: start + 330)
  setup.left(at: start + 400)  // macOS wants the app reopened
  setup.opened(.permissions, at: start + 5000)
  setup.left(at: start + 5060)
  #expect(
    setup.count(service: .openai, seesScreen: true).facts == [
      .company: .word("OpenAI"), .seesScreen: .word("yes"), .refusedKey: .word("Sarvam"), .sittings: .step(2),
      .setupMinutes: .step(5), .keysMinutes: .step(5), .permissionsMinutes: .step(2),
    ])
}

@Test func aNewDayIsNoticedOnce() {
  var book = UsageBook(day: 100)
  #expect(book.newDay(100) == [.weeks: 0, .slips: 0])
  #expect(book.newDay(100) == nil)
  book.slipped(4)
  #expect(book.isFirstToday("the list in the notch") == true)
  #expect(book.isFirstToday("the list in the notch") == false)
  #expect(book.newDay(115) == [.weeks: 2, .slips: 4])
  #expect(book.isFirstToday("the list in the notch") == true)
  #expect(UsageBook.day(Date(timeIntervalSince1970: 86_400 - 60), in: TimeZone(secondsFromGMT: 3600)!) == 1)
}

@Test func howWasThatComesRarely() {
  var book = UsageBook(day: 100)
  for _ in 0..<20 { book.answered() }
  #expect(!book.mayAskRating(kind: "3D", day: 100))  // never on the first day
  #expect(book.mayAskRating(kind: "3D", day: 101))
  book.askedRating(kind: "3D", day: 101)
  #expect(!book.mayAskRating(kind: "spoken", day: 101))
  #expect(!book.mayAskRating(kind: "spoken", day: 103))
  #expect(book.mayAskRating(kind: "spoken", day: 104))
  #expect(!book.mayAskRating(kind: "3D", day: 104))  // not the same kind twice in a row

  var new = UsageBook(day: 100)
  new.answered()
  #expect(!new.mayAskRating(kind: "3D", day: 105))  // hardly used yet
}
