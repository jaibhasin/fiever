// Turns what happens in the app into counts. It sees the same events as TurnMachine, and keeps only
// times and kinds: never a word of a question or an answer.
//
//   keys down ─ keys up ─ first word ─ first drawing ─ over      one question, counted once, at its end
//       held      │ heard, first word, first drawing, done after │

import Foundation

/// What the helper measured for one answer (turn.stats in helper/src/protocol.ts).
public struct TurnStats: Codable, Equatable, Sendable {
  /// From letting go of the keys until the words were understood.
  public var heardMs: Double?
  /// The AI company's own counts, called tokens.
  public var read: Double
  public var saved: Double
  public var written: Double
  public var pictures: Double
  public var lookups: Double
  public var language: String?

  public init(
    heardMs: Double? = nil, read: Double = 0, saved: Double = 0, written: Double = 0, pictures: Double = 0,
    lookups: Double = 0, language: String? = nil
  ) {
    (self.heardMs, self.read, self.saved, self.written) = (heardMs, read, saved, written)
    (self.pictures, self.lookups, self.language) = (pictures, lookups, language)
  }
}

/// One of the AI's tools ran, or a service failed: fixed names and a time only (usage in protocol.ts).
public struct UsageNote: Codable, Equatable, Sendable {
  public var tool: String?
  /// worked, found nothing, not done or failed.
  public var went: String?
  public var ms: Double?
  public var service: String?
  public var problem: String?

  public init(tool: String? = nil, went: String? = nil, ms: Double? = nil, service: String? = nil, problem: String? = nil) {
    (self.tool, self.went, self.ms, self.service, self.problem) = (tool, went, ms, service, problem)
  }
}

public struct UsageCounter: Sendable {
  private struct Question: Sendable {
    let asked: UsageValue
    var held: Double?
    let at: Date
    var firstWord: Date?
    var firstDrawing: Date?
    /// How much there was to see: nothing, marks on the screen, cards, 3D. The most counts.
    var kind = Kind.spoken
    var parts = 0
    var moves = false
    var stats: TurnStats?
    /// Features already counted for this question, and what the user already did with its answer.
    var features: Set<String> = []
    var done: Set<String> = []
  }
  private enum Kind: Int, Sendable {
    case spoken, marks, cards, threeD
    var name: UsageValue {
      switch self {
      case .spoken: "spoken"
      case .marks: "marks on the screen"
      case .cards: "cards or a sketch"
      case .threeD: "3D"
      }
    }
  }

  private var question: Question?
  private var keysDown: Date?
  private var last: (ended: String, at: Date)?
  /// The newest answer, for what the user does with it afterwards.
  private var shown: Question?
  private var walk: (began: Date, steps: Int)?
  private var tasks: [String: Date]?
  /// Taps of the keys that were too short to be a question, since they were last asked for.
  private var slips = 0

  public init() {}

  public mutating func takeSlips() -> Int {
    defer { slips = 0 }
    return slips
  }

  // ---- questions ----

  /// Everything TurnMachine is told, with its state before and after. `model` and `fast` are the settings now.
  public mutating func see(
    _ event: TurnEvent, from: AgentState, to: AgentState, model: String, fast: Bool, at now: Date = .now
  ) -> [UsageCount] {
    var counts: [UsageCount] = []
    var ending = "answered"
    let isBusy = from == .thinking || from == .speaking
    func close(_ me: inout UsageCounter, _ how: String) {
      if let count = me.end(how, model: model, fast: fast, at: now) { counts.append(count) }
    }

    switch event {
    case .hotkey(.start, let answering):
      if isBusy { close(&self, "cut off") }
      keysDown = answering == nil && to == .listening ? now : nil
    case .hotkey(.commit, _):
      if from == .listening, let keysDown { ask("spoken", held: now.timeIntervalSince(keysDown), at: now) }
      keysDown = nil
    case .hotkey(.cancel, _):
      if from == .listening, keysDown != nil { slips += 1 }
      keysDown = nil
    case .reply:
      if isBusy { close(&self, "cut off") }
      ask("typed or clicked", held: nil, at: now)
    case .walk:
      // The user did the step while Fiever still talked about it: the answer did its work.
      if isBusy, to == .thinking { close(&self, "answered") }
    case .escape: ending = "cut off"
    case .playbackStarted: if question?.firstWord == nil { question?.firstWord = now }
    case .micFailed:
      keysDown = nil
      counts.append(UsageCount(.broke, [.broken: "the microphone"]))
    case .playbackFailed:
      ending = "failed"
      counts.append(UsageCount(.broke, [.broken: "the speaker"]))
    case .stalled:
      ending = "failed"
      if isBusy { counts.append(UsageCount(.broke, [.broken: "an answer that took too long"])) }
    case .helperStopped: ending = "failed"
    case .helper(let message):
      switch message {
      case .turnEmpty: ending = "nothing heard"
      case .turnFailed: ending = "failed"
      case .turnDrawing(_, _, let code): drew(code, at: now)
      case .canvasDraw: if question?.kind == .spoken { question?.kind = .marks }
      case .walkStep(_, let step): walk = (walk?.began ?? now, max(walk?.steps ?? 0, step.step))
      case .walkEnd(_, let reason): if let count = walkEnded(reason == .done ? "finished" : "stopped", at: now) { counts.append(count) }
      default: break
      }
    default: break
    }
    if to == .idle, from != .idle { close(&self, ending) }
    return counts
  }

  private mutating func ask(_ how: UsageValue, held: Double?, at now: Date) {
    question = Question(asked: how, held: held, at: now)
  }

  private mutating func drew(_ code: String, at now: Date) {
    guard question != nil else { return }
    if question?.firstDrawing == nil { question?.firstDrawing = now }
    question?.parts += 1
    // Only which of our own components it is, never what it shows.
    if code.contains("= Figure(") { question?.kind = .threeD } else if question?.kind != .threeD { question?.kind = .cards }
    if code.contains("Flow(") || code.contains("spin:") { question?.moves = true }
  }

  private mutating func end(_ how: String, model: String, fast: Bool, at now: Date) -> UsageCount? {
    guard let done = question else { return nil }
    question = nil
    let how = how == "cut off" && done.firstWord == nil ? "stopped before the first word" : how
    var facts: [UsageDetail: UsageValue] = [
      .asked: done.asked, .ended: .word(how), .lastEnded: .word(last?.ended ?? "none"), .kind: done.kind.name,
      .model: .word(model), .fast: .yes(fast), .doneAfter: .number(now.timeIntervalSince(done.at)),
    ]
    func after(_ time: Date?) -> UsageValue? { time.map { UsageValue.number($0.timeIntervalSince(done.at)) } }
    facts[.held] = done.held.map(UsageValue.number)
    if let last { facts[.sinceLast] = .number(done.at.timeIntervalSince(last.at)) }
    facts[.wordAfter] = after(done.firstWord)
    facts[.drawingAfter] = after(done.firstDrawing)
    if let word = done.firstWord { facts[.length] = .number(now.timeIntervalSince(word)) }
    if done.parts > 0 { facts[.parts] = .number(Double(done.parts)) }
    if done.kind == .threeD { facts[.moves] = .yes(done.moves) }
    if let stats = done.stats {
      facts[.heardAfter] = stats.heardMs.map { UsageValue.number($0 / 1000) }
      facts[.language] = stats.language.map(UsageValue.word)
      facts[.lookups] = .number(stats.lookups)
      facts[.pictures] = .number(stats.pictures)
      facts[.read] = .number(stats.read)
      facts[.saved] = .number(stats.saved)
      facts[.written] = .number(stats.written)
    }
    last = (how, now)
    shown = done
    return UsageCount(.question, facts)
  }

  // ---- what the helper measured ----

  /// `usage` and `turn.stats`. They never reach TurnMachine.
  public mutating func hear(_ message: HelperMessage) -> UsageCount? {
    switch message {
    case .turnStats(_, let stats):
      question?.stats = stats
      return nil
    case .usage(let used):
      if let service = used.service, let problem = used.problem {
        return UsageCount(.failed, [.service: .word(service), .problem: .word(problem)])
      }
      guard let feature = used.tool.flatMap(usageFeature), question != nil, question?.features.insert(feature).inserted == true
      else { return nil }
      return UsageCount(
        .feature, [.feature: .word(feature), .went: .word(used.went ?? "worked"), .took: .number((used.ms ?? 0) / 1000)])
    default: return nil
    }
  }

  // ---- what the user does with an answer ----

  /// The answer on the screen: the one being given, once it draws, or else the last one.
  private var onScreen: Question? { question?.firstDrawing != nil ? question : shown }

  /// Once for each answer.
  public mutating func did(_ what: String) -> UsageCount? {
    guard var answer = onScreen, answer.done.insert(what).inserted else { return nil }
    if question?.firstDrawing != nil { question = answer } else { shown = answer }
    return UsageCount(.reaction, [.reaction: .word(what), .kind: answer.kind.name])
  }

  public mutating func turned() -> UsageCount? { onScreen?.kind == .threeD ? did("turned the 3D") : nil }

  /// The drawing was closed. It counts only right after it appeared, when it was probably in the way.
  public mutating func closed(at now: Date = .now) -> UsageCount? {
    guard let drawn = onScreen?.firstDrawing, now.timeIntervalSince(drawn) <= 5 else { return nil }
    return did("closed it within 5 seconds")
  }

  // ---- things that take longer than an answer ----

  /// Guided steps ended, also when the user stopped them on the Mac.
  public mutating func walkEnded(_ how: String, at now: Date = .now) -> UsageCount? {
    guard let done = walk else { return nil }
    walk = nil
    return UsageCount(
      .task,
      [
        .task: "guided steps", .taskEnded: .word(how), .taskMinutes: .number(now.timeIntervalSince(done.began) / 60),
        .steps: .number(Double(done.steps)),
      ])
  }

  /// The helper's newest list of subagents. Those already there when Fiever starts aren't counted.
  public mutating func see(_ jobs: [JobView], at now: Date = .now) -> [UsageCount] {
    guard var began = tasks else {
      tasks = [:]
      for job in jobs { tasks?[job.id] = .distantPast }
      return []
    }
    var counts: [UsageCount] = []
    for job in jobs {
      let start = began[job.id] ?? now
      began[job.id] = start
      let ended =
        switch job.state {
        case .done: "finished"
        case .failed: "failed"
        case .stopped: "stopped"
        case .queued, .running, .question: ""
        }
      guard !ended.isEmpty, start != .distantPast else { continue }
      began[job.id] = .distantPast
      counts.append(
        UsageCount(
          .task,
          [.task: .word(job.kind.rawValue), .taskEnded: .word(ended), .taskMinutes: .number(now.timeIntervalSince(start) / 60)]))
    }
    tasks = began
    return counts
  }
}
