// Fiever's home: what opens when the user points at the notch or clicks it.
//
//   ╭──── ● Fiever ───▐█ notch █▌─────────── ⚙ ────╮
//   │ Good afternoon, Jai                          │   hello, and what is going on
//   │ 2 subagents at work · hold ⌃⌥ to talk         │
//   │ ┌ Fiever asks ───────────────────────────┐   │   only while a question is open
//   │ Subagents                                     │
//   │ (o o) Mochi  Toothbrush page   Desktop › … ⌄ │   a click opens its card (JobViews.swift)
//   │ Your widgets                                  │   only when there are any: what the AI wrote and Fiever kept
//   │ (Shopping list) (Noughts and crosses)         │   a click shows it again (KeptWidgets.swift)
//   │ RECENT                                  Clear │
//   │ 14:05  Make a landing page on my desktop      │   what the user said,
//   │        Mochi is building it on your desktop.  │   and the words Fiever really spoke
//   │ 14:02  How does a rocket work?      [3D] (⤓) │   a 3D answer can be saved as a clip (Clips/ClipViews.swift)
//   ╰───────────────────────────────────────────────╯
//
// Where it fits: StageView shows this for NotchStage.home. The robots come from the helper's "jobs"
// message and the conversation from its "history" message (helper/src/history/store.ts).

import FieverCore
import SwiftUI

struct HomeView: View {
  let model: DockModel
  let actions: DockActions

  @State private var showsAllEntries = false
  @State private var showsAllRobots = false
  /// The first press on Clear asks, the second one deletes.
  @State private var isClearing = false
  @State private var startedFresh = false

  static let width: CGFloat = 560
  private static let fewRobots = 4

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      topRow
      VStack(alignment: .leading, spacing: 18) {
        HStack(alignment: .top, spacing: 12) {
          hello
          Spacer(minLength: 0)
          // The card covers the pill under the notch, so its Stop is here.
          if let label = model.watching {
            StopPillView(label: label, name: "watching", stop: { actions.stopWatching() }).transition(.opacity)
          }
        }
        if let question = model.question { ask(question) }
        robots
        if !model.widgets.isEmpty { widgets }
        conversation
      }
      .padding(.horizontal, 20)
      .padding(.top, 12)
      .padding(.bottom, 20)
    }
    .frame(width: Self.width)
    .fixedSize(horizontal: false, vertical: true)
    .animation(.spring(response: 0.35, dampingFraction: 0.86), value: model.openEntry)
    .animation(.spring(response: 0.4, dampingFraction: 0.86), value: model.jobs)
    .animation(.easeOut(duration: 0.18), value: model.watching == nil)
  }

  // ---- the top ----

  /// Beside the camera, never under it.
  private var topRow: some View {
    HStack(spacing: 7) {
      FieverMark(size: 13)
      Text("Fiever").font(.system(size: 13, weight: .semibold)).foregroundStyle(.white.opacity(0.9))
      Spacer(minLength: model.notch.width)
      CornerButton(symbol: "gearshape.fill", label: "Settings", action: actions.openSettings)
    }
    .padding(.leading, 20)
    .padding(.trailing, 14)
    .frame(height: max(model.notch.height, 32))
  }

  private var hello: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(Self.greeting(hour: Calendar.current.component(.hour, from: .now), name: Self.firstName))
        .font(.system(size: 23, weight: .semibold)).foregroundStyle(.white)
      HStack(spacing: 5) {
        Text(status).foregroundStyle(.white.opacity(0.55))
        KeyCap("⌃")
        KeyCap("⌥")
        Text("hold to talk").foregroundStyle(.white.opacity(0.55))
      }
      .font(.system(size: 12.5))
    }
  }

  static func greeting(hour: Int, name: String) -> String {
    let hello =
      switch hour {
      case 5..<12: "Good morning"
      case 12..<17: "Good afternoon"
      default: "Good evening"
      }
    return name.isEmpty ? hello : "\(hello), \(name)"
  }

  private static let firstName = NSFullUserName().split(separator: " ").first.map(String.init) ?? ""

  private var status: String {
    let atWork = model.jobs.filter(\.isWorking).count
    if let asks = model.jobs.first(where: { $0.state == .question }) { return "\(asks.robot) needs you  ·" }
    return atWork == 0 ? "Ready when you are  ·" : atWork == 1 ? "1 subagent at work  ·" : "\(atWork) subagents at work  ·"
  }

  private func ask(_ question: OpenQuestion) -> some View {
    VStack(alignment: .leading, spacing: 9) {
      HStack(spacing: 7) {
        FieverMark(size: 13)
        Text("Fiever asks").font(.system(size: 12, weight: .semibold)).foregroundStyle(FieverMark.orange)
        Spacer()
        CornerButton(symbol: "xmark", label: "Close the question", action: actions.closeQuestion)
      }
      QuestionBody(question: question, model: model, actions: actions)
    }
    .padding(14)
    .background(FieverMark.orange.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(FieverMark.orange.opacity(0.35), lineWidth: 1))
  }

  // ---- the robots ----

  /// A clip is open in the list. It needs the room, so the robots step back to one line until it closes.
  private var clipIsOpen: Bool { model.openEntry.map { model.clips?.items[$0] != nil } ?? false }

  @ViewBuilder private var robots: some View {
    if clipIsOpen {
      if !model.jobs.isEmpty {
        HStack {
          SectionTitle("Subagents")
          Spacer()
          MoreButton("Show \(model.jobs.count)") { model.openEntry = nil }
        }
      }
    } else {
      robotList
    }
  }

  private var robotList: some View {
    VStack(alignment: .leading, spacing: 8) {
      SectionTitle("Subagents")
      if model.jobs.isEmpty {
        noRobots
      } else if showsAllRobots {
        ScrollView { robotRows(model.jobs) }.frame(height: 330).scrollIndicators(.automatic)
      } else {
        robotRows(Array(model.jobs.prefix(Self.fewRobots)))
      }
      if model.jobs.count > Self.fewRobots {
        MoreButton(showsAllRobots ? "Show fewer" : "Show all \(model.jobs.count)") { showsAllRobots.toggle() }
      }
    }
  }

  private func robotRows(_ jobs: [JobView]) -> some View {
    VStack(spacing: 6) {
      ForEach(jobs) { job in
        let isOpen = model.focus?.id == job.id
        VStack(spacing: 0) {
          Button {
            withAnimation(.spring(response: 0.35, dampingFraction: 0.85)) {
              model.allClosed = isOpen
              model.selected = isOpen ? nil : job.id
              model.draft = ""
            }
          } label: {
            JobRow(job: job, isOpen: isOpen)
          }
          .buttonStyle(.plain)
          .accessibilityLabel("\(job.robot), \(job.name), \(job.line)")
          if isOpen {
            JobCard(
              job: job, draft: Binding(get: { model.draft }, set: { model.draft = $0 }), press: actions.press,
              answer: { id, words in
                model.draft = ""
                actions.answerRobot(id, words)
              }
            )
            .padding([.horizontal, .bottom], 10)
            .transition(.opacity)
          }
        }
        .background(Color.white.opacity(isOpen ? 0.09 : 0.055), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
      }
    }
  }

  /// Nobody at work: three sleeping robots, and what they could do.
  private var noRobots: some View {
    HStack(spacing: 14) {
      HStack(spacing: 2) {
        ForEach([0, 1, 3], id: \.self) { RobotFace(state: .queued, color: $0, size: 30) }
      }
      VStack(alignment: .leading, spacing: 3) {
        Text("Nobody is working right now").font(.system(size: 13, weight: .semibold)).foregroundStyle(.white.opacity(0.85))
        Text("Try “build a landing page on my desktop” or “research cars and save a document”.")
          .font(.system(size: 12)).foregroundStyle(.white.opacity(0.5)).fixedSize(horizontal: false, vertical: true)
      }
    }
    .padding(14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.white.opacity(0.055), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
  }

  // ---- the user's own widgets ----

  private var widgets: some View {
    VStack(alignment: .leading, spacing: 8) {
      SectionTitle("Your widgets")
      ScrollView(.horizontal) { widgetChips }.scrollIndicators(.never)
    }
  }

  private var widgetChips: some View {
    HStack(spacing: 6) {
      ForEach(model.widgets) { widget in WidgetChip(widget: widget, actions: actions) }
    }
  }

  // ---- what was said ----

  /// Fewer while a robot's card or a question needs the room.
  private var fewEntries: Int { (model.focus == nil || clipIsOpen) && model.question == nil ? 4 : 2 }

  @ViewBuilder private var conversation: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack {
        SectionTitle("Recent")
        Spacer()
        if !model.entries.isEmpty {
          HStack(spacing: 10) {
            MoreButton(startedFresh ? "Fresh session" : "New session") {
              actions.newSession()
              startedFresh = true
            }
            .task(id: startedFresh) {
              guard startedFresh else { return }
              try? await Task.sleep(for: .seconds(2))
              startedFresh = false
            }
            MoreButton(isClearing ? "Delete all for good?" : "Clear", danger: isClearing) {
              if isClearing { actions.clearHistory() }
              isClearing.toggle()
            }
            .task(id: isClearing) {
              guard isClearing else { return }
              try? await Task.sleep(for: .seconds(4))
              isClearing = false
            }
          }
        }
      }
      if model.entries.isEmpty {
        Text("What you say and what Fiever answers will show up here. It stays on this Mac.")
          .font(.system(size: 12)).foregroundStyle(.white.opacity(0.5)).padding(.top, 2)
      } else if showsAllEntries {
        ScrollView { entryRows(model.entries) }.frame(height: clipIsOpen ? 420 : 300).scrollIndicators(.automatic)
      } else {
        entryRows(Array(model.entries.prefix(fewEntries)))
      }
      if model.entries.count > fewEntries {
        MoreButton(showsAllEntries ? "Show fewer" : "Show older") { showsAllEntries.toggle() }.padding(.top, 2)
      }
    }
  }

  private func entryRows(_ entries: [ConversationEntry]) -> some View {
    LazyVStack(spacing: 2) {
      ForEach(entries) { entry in
        EntryRow(
          entry: entry, isOpen: model.openEntry == entry.id, clip: model.clips?.items[entry.id], library: model.clips,
          hovering: model.pointedEntry == entry.id
        ) {
          model.openEntry = model.openEntry == entry.id ? nil : entry.id
        }
      }
    }
  }
}

/// One exchange. Closed, it is two lines. Open, it holds every word, and the clip of a 3D answer.
private struct EntryRow: View {
  let entry: ConversationEntry
  let isOpen: Bool
  /// Set when this answer was drawn in 3D.
  let clip: ClipItem?
  let library: ClipLibrary?
  @State var hovering: Bool
  let toggle: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: clip == nil || isOpen ? .top : .center, spacing: 10) {
        words
        if let clip, let library, !isOpen { ClipChip(item: clip, library: library, isPointedAt: hovering, open: toggle) }
      }
      if let clip, let library, isOpen { ClipCard(item: clip, library: library).transition(.opacity) }
    }
    .padding(.horizontal, 10)
    .padding(.vertical, 8)
    .background(.white.opacity(isOpen ? 0.08 : hovering ? 0.05 : 0), in: RoundedRectangle(cornerRadius: clip == nil ? 12 : 16, style: .continuous))
    .contentShape(Rectangle())
    .onHover { hovering = $0 }
  }

  private var words: some View {
    Button(action: toggle) {
      HStack(alignment: .top, spacing: 12) {
        Text(Self.time(entry.date)).font(.system(size: 11).monospacedDigit()).foregroundStyle(.white.opacity(0.4))
          .frame(width: 58, alignment: .leading).padding(.top, 1.5)
        VStack(alignment: .leading, spacing: isOpen ? 8 : 3) {
          Text(entry.question).font(.system(size: 13, weight: .medium)).foregroundStyle(.white.opacity(0.92))
            .lineLimit(isOpen ? nil : 1)
          HStack(alignment: .top, spacing: 7) {
            FieverMark(size: 9).padding(.top, 3.5)
            if clip?.saved != nil, !isOpen {
              Text("Saved in Downloads").font(.system(size: 12.5)).foregroundStyle(Color(red: 0.36, green: 0.86, blue: 0.5))
            } else {
              Text(entry.reply.isEmpty ? "Stopped before it spoke" : entry.reply)
                .font(.system(size: 12.5)).foregroundStyle(.white.opacity(entry.reply.isEmpty ? 0.35 : 0.6))
                .lineLimit(isOpen ? nil : 1)
            }
          }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel("You said: \(entry.question). Fiever said: \(entry.reply)")
  }

  /// "14:05" today, "Yesterday", or "18 Dec".
  private static func time(_ date: Date?) -> String {
    guard let date else { return "" }
    if Calendar.current.isDateInToday(date) { return date.formatted(date: .omitted, time: .shortened) }
    if Calendar.current.isDateInYesterday(date) { return "Yesterday" }
    return date.formatted(.dateTime.day().month(.abbreviated))
  }
}

private struct WidgetChip: View {
  let widget: WidgetName
  let actions: DockActions
  @State private var hovering = false
  @State private var menuOpen = false
  @State private var editing = false
  @State private var draft = ""
  @FocusState private var nameFocused: Bool

  var body: some View {
    if editing {
      pill {
        TextField("Widget name", text: $draft)
          .textFieldStyle(.plain)
          .frame(width: 150)
          .focused($nameFocused)
          .onAppear {
            actions.focusHome()
            nameFocused = true
          }
          .onSubmit { finishRename() }
          .onExitCommand { editing = false }
          .onDisappear { actions.unfocusHome() }
      }
    } else {
      pill {
        HStack(spacing: 5) {
          if widget.pinned {
            Image(systemName: "pin.fill").font(.system(size: 9)).foregroundStyle(.white.opacity(0.55))
          }
          Text(widget.name).lineLimit(1).frame(maxWidth: 200).fixedSize()
        }
      }
      .onHover { hovering = $0 }
      .gesture(
        TapGesture(count: 2).exclusively(before: TapGesture(count: 1))
          .onEnded { tap in
            switch tap {
            case .first:
              actions.keepHomeOpen()
              menuOpen = true
            case .second: actions.openWidget(widget.id)
            }
          }
      )
      .contextMenu { menuActions }
      .popover(isPresented: $menuOpen, arrowEdge: .top) {
        VStack(alignment: .leading, spacing: 7) { menuActions }
          .padding(10)
      }
      .accessibilityLabel("Show \(widget.name)")
      .accessibilityAddTraits(.isButton)
      .accessibilityAction { actions.openWidget(widget.id) }
    }
  }

  private func pill<Content: View>(@ViewBuilder content: () -> Content) -> some View {
    content()
      .font(.system(size: 12.5, weight: .medium)).foregroundStyle(.white.opacity(0.88))
      .padding(.horizontal, 12).padding(.vertical, 7)
      .background(.white.opacity(hovering || editing ? 0.14 : 0.075), in: Capsule())
      .contentShape(Capsule())
  }

  @ViewBuilder private var menuActions: some View {
    Button("Rename") {
      menuOpen = false
      draft = widget.name
      editing = true
    }
    Button(widget.pinned ? "Unpin" : "Pin to front") {
      menuOpen = false
      actions.pinWidget(widget.id, !widget.pinned)
    }
    Button("Reset") {
      menuOpen = false
      actions.resetWidget(widget.id)
    }
    Divider()
    Button("Delete", role: .destructive) {
      menuOpen = false
      actions.deleteWidget(widget.id)
    }
  }

  private func finishRename() {
    var name = draft.trimmingCharacters(in: .whitespacesAndNewlines).prefix(60)
    while name.utf16.count > 60 { name.removeLast() }
    if !name.isEmpty { actions.renameWidget(widget.id, String(name)) }
    editing = false
  }
}

private struct SectionTitle: View {
  let text: String
  init(_ text: String) { self.text = text }
  var body: some View {
    Text(text).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.45))
  }
}

private struct MoreButton: View {
  let text: String
  let danger: Bool
  let action: () -> Void
  @State private var hovering = false

  init(_ text: String, danger: Bool = false, action: @escaping () -> Void) {
    self.text = text
    self.danger = danger
    self.action = action
  }

  var body: some View {
    Button(action: action) {
      Text(text).font(.system(size: 11.5, weight: .medium))
        .foregroundStyle(danger ? Color(red: 1, green: 0.55, blue: 0.5) : .white.opacity(hovering ? 0.9 : 0.5))
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .onHover { hovering = $0 }
  }
}
