// What the first run looks like. Every page has the same bones, so only the middle changes:
//
//   ┌──────────────────────────────┐
//   │            (o o)             │   the icon
//   │         Add two keys         │   what this page is for
//   │   one quiet sentence of why  │
//   │  ┌────────────────────────┐  │
//   │  │ rows                   │  │
//   │  └────────────────────────┘  │
//   │ Back       • ● • •  Continue │
//   └──────────────────────────────┘

import AppKit
import FieverCore
import SwiftUI

struct SetupView: View {
  let model: SetupModel
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  static let size = CGSize(width: 560, height: 580)

  var body: some View {
    VStack(spacing: 0) {
      Group {
        if model.asksAboutUsage { UsageQuestion(answer: model.answerAboutUsage) } else { page }
      }
      .id(model.asksAboutUsage ? SetupPage.allCases.count : model.page.rawValue)
      .transition(.opacity)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      if !model.asksAboutUsage { footer }
    }
    .padding(.horizontal, 44)
    .padding(.top, 48)
    .padding(.bottom, 26)
    .frame(width: Self.size.width, height: Self.size.height)
    .animation(reduceMotion ? nil : .smooth(duration: 0.3), value: model.page)
    .animation(reduceMotion ? nil : .smooth(duration: 0.3), value: model.asksAboutUsage)
    // Permissions are changed in System Settings, so look again while the window is open.
    .task {
      while !Task.isCancelled {
        try? await Task.sleep(for: .seconds(1))
        model.settings.refresh()
      }
    }
    // The user has just switched it on in System Settings: bring them back here.
    .onChange(of: model.settings.permissions.accessibility) { _, isOn in if isOn { NSApp.activate() } }
  }

  @ViewBuilder private var page: some View {
    switch model.page {
    case .welcome: WelcomePage()
    case .keys: KeysPage(model: model.settings)
    case .permissions: PermissionsPage(permissions: model.settings.permissions)
    case .ready: ReadyPage(seesScreen: model.settings.permissions.screenRecording)
    }
  }

  private var footer: some View {
    ZStack {
      HStack(spacing: 7) {
        ForEach(SetupPage.allCases, id: \.self) { page in
          Circle().fill(page == model.page ? AnyShapeStyle(.primary) : AnyShapeStyle(.quaternary)).frame(width: 6, height: 6)
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Page \(model.page.rawValue + 1) of \(SetupPage.allCases.count)")
      HStack {
        if model.page != .welcome {
          Button("Back") { model.goBack() }.buttonStyle(.plain).foregroundStyle(.secondary)
        }
        Spacer()
        Button(model.page == .welcome ? "Get Started" : model.page == .ready ? "Done" : "Continue") { model.goOn() }
          .buttonStyle(.borderedProminent)
          .keyboardShortcut(.defaultAction)
          .disabled(!model.canGoOn)
      }
      .controlSize(.large)
    }
  }
}

/// The icon, the title and one sentence, over whatever the page is about.
struct SetupPageLayout<Content: View>: View {
  let title: String
  let text: String
  var iconSize: CGFloat = 64
  @ViewBuilder let content: Content

  var body: some View {
    VStack(spacing: 0) {
      Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: iconSize, height: iconSize).accessibilityHidden(true)
      Text(title).font(.system(size: 26, weight: .bold)).padding(.top, 14).accessibilityAddTraits(.isHeader)
      Text(text)
        .font(.system(size: 14)).foregroundStyle(.secondary)
        .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
        .padding(.top, 6)
      content.padding(.top, 26)
      Spacer(minLength: 0)
    }
  }
}

/// Rows on one quiet, rounded card, with lines between them.
struct SetupCard<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Group(subviews: content) { rows in
        ForEach(rows) { row in
          if row.id != rows.first?.id { Divider().padding(.horizontal, 16) }
          row.padding(.horizontal, 16).padding(.vertical, 14)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.quinary, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
  }
}

private struct WelcomePage: View {
  var body: some View {
    SetupPageLayout(
      title: "Welcome to Fiever", text: "Ask your Mac out loud. It talks back and draws while it explains.", iconSize: 96
    ) {
      VStack(alignment: .leading, spacing: 22) {
        line("waveform", "Talk to it from any app", "Hold two keys, ask, and let go.")
        line("cube.transparent", "See the answer build up", "3D models, maps and cards appear as it speaks.")
        line("hand.raised", "You stay in charge", "It never clicks or sends anything for you.")
      }
      .padding(.top, 12)
      .padding(.horizontal, 36)
    }
  }

  private func line(_ symbol: String, _ title: String, _ text: String) -> some View {
    HStack(spacing: 16) {
      Image(systemName: symbol).font(.system(size: 22)).foregroundStyle(FieverMark.orange).frame(width: 34).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(title).font(.system(size: 14, weight: .semibold))
        Text(text).font(.system(size: 13)).foregroundStyle(.secondary)
      }
    }
    .accessibilityElement(children: .combine)
  }
}

private struct KeysPage: View {
  let model: SettingsModel
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    SetupPageLayout(
      title: "Add two keys", text: "Fiever works through your own accounts.\nYou pay only for what you use."
    ) {
      VStack(spacing: 14) {
        SetupCard {
          ForEach(model.neededKeys, id: \.self) { row($0) }
        }
        underneath
      }
      .animation(reduceMotion ? nil : .smooth(duration: 0.28), value: model.editing)
      .animation(reduceMotion ? nil : .smooth(duration: 0.28), value: model.keys.results)
    }
  }

  private func row(_ service: KeyService) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      KeyRow(service: service, model: model)
      if model.editing == service, let words = hint(service) {
        Text(words).font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
      }
    }
  }

  private var underneath: some View {
    HStack {
      Label("Kept in your Mac's Keychain", systemImage: "lock").foregroundStyle(.secondary)
      Spacer()
      Button(usesClaude ? "Use GPT instead" : "Use Claude instead") { model.answer(with: usesClaude ? .openai : .anthropic) }
        .buttonStyle(.link)
    }
    .font(.callout)
    .padding(.horizontal, 4)
  }

  private var usesClaude: Bool { model.chosenModel.service == .anthropic }

  /// What catches people out: a chat subscription doesn't pay for a key, and an account without credit
  /// has a key that works but answers nothing.
  private func hint(_ service: KeyService) -> String? {
    switch service {
    case .openai: "This is paid separately from ChatGPT. A new account needs some credit before it can answer."
    case .anthropic: "This is paid separately from a Claude plan. A new account needs some credit before it can answer."
    default: nil
    }
  }
}

private struct PermissionsPage: View {
  let permissions: Permissions

  var body: some View {
    let name = AppCopy.current.name
    SetupPageLayout(title: "Let Fiever hear and see", text: "macOS asks you about each one.\nYou can change them later in System Settings.") {
      SetupCard {
        PermissionRow(
          symbol: "mic", title: "Microphone", text: "Fiever listens only while you hold the keys.",
          isAllowed: permissions.microphone, button: "Allow…", action: permissions.allowMicrophone)
        let askedAccess = permissions.askedAccessibility && !permissions.accessibility
        PermissionRow(
          symbol: "keyboard", title: "Accessibility",
          text: askedAccess ? "Switch on \(name) in the list." : "So the keys work in every app, and it can type for you.",
          isAllowed: permissions.accessibility, button: askedAccess ? "Open List" : "Allow…", action: permissions.allowAccessibility)
        // macOS tells a running app nothing new about this one, so it has to be reopened.
        let askedScreen = permissions.askedScreenRecording && !permissions.screenRecording
        PermissionRow(
          symbol: "macbook", title: "Screen Recording",
          text: askedScreen ? "Switch on \(name) in the list, then reopen it." : "To see what you ask about. Pictures are never saved.",
          isAllowed: permissions.screenRecording, button: askedScreen ? "Reopen" : "Allow…",
          action: askedScreen ? Mover.reopen : permissions.allowScreenRecording,
          openList: askedScreen ? permissions.openScreenRecording : nil)
      }
    }
  }
}

private struct PermissionRow: View {
  let symbol: String
  let title: String
  let text: String
  let isAllowed: Bool
  let button: String
  let action: @MainActor () -> Void
  /// For someone who closed macOS's request, when the button already does something else.
  var openList: (@MainActor () -> Void)?

  var body: some View {
    HStack(spacing: 14) {
      Image(systemName: symbol).font(.system(size: 19)).foregroundStyle(.secondary).frame(width: 28).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(title).font(.system(size: 14, weight: .medium))
        Text(text).font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
      }
      Spacer(minLength: 12)
      if let openList, !isAllowed { Button("Open List", action: openList).accessibilityLabel("Open List \(title)") }
      if isAllowed {
        Label("Allowed", systemImage: "checkmark.circle.fill").labelStyle(MarkStyle(color: .green))
      } else {
        Button(button, action: action).accessibilityLabel("\(button) \(title)")
      }
    }
    .frame(minHeight: 40)
  }
}

private struct ReadyPage: View {
  let seesScreen: Bool

  var body: some View {
    SetupPageLayout(title: "You're all set", text: "Hold both keys, ask your question, then let go.", iconSize: 96) {
      VStack(spacing: 30) {
        HStack(spacing: 12) {
          BigKey(symbol: "⌃", name: "control")
          Text("+").font(.title2).foregroundStyle(.tertiary)
          BigKey(symbol: "⌥", name: "option")
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Control and Option")
        VStack(spacing: 10) {
          Text("Try asking").font(.callout).foregroundStyle(.secondary)
          Text("“How does a rocket engine work?”")
          Text("“Plan four days in Tokyo.”")
          Text(seesScreen ? "“What am I looking at?”" : "“What's the weather like tonight?”")
        }
        .font(.system(size: 15, weight: .medium))
      }
    }
  }
}

/// A key as it looks on a Mac's keyboard.
private struct BigKey: View {
  let symbol: String
  let name: String

  var body: some View {
    VStack(alignment: .trailing, spacing: 14) {
      Text(symbol).font(.system(size: 17))
      Text(name).font(.system(size: 12)).frame(maxWidth: .infinity, alignment: .center)
    }
    .padding(10)
    .frame(width: 84, height: 74)
    .background(.background, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(.quaternary, lineWidth: 1))
    .shadow(color: .black.opacity(0.12), radius: 3, y: 2)
  }
}
