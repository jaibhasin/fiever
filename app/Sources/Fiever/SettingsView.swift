// The Settings window, and the store behind it: API keys (Keychain), model and voice (preferences),
// and the screen options (preferences, saved the moment they change).

import AppKit
import FieverCore
import SwiftUI

/// The models offered in Settings. Keep in step with helper/src/models/catalog.ts.
struct ModelChoice: Identifiable {
  let id: String
  let label: String
  /// The company offers a fast mode for it: the same answers sooner, at twice the price.
  var hasFast = true
  static let all = [
    ModelChoice(id: "gpt-6-luna", label: "GPT-6 Luna"),  // the first one is the default
    ModelChoice(id: "gpt-6.2-sol", label: "GPT-6.2 Sol"),
    ModelChoice(id: "gpt-6.3-astra", label: "GPT-6.3 Astra"),
    ModelChoice(id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", hasFast: false),
    ModelChoice(id: "claude-opus-5-5", label: "Claude Opus 5.5"),
    ModelChoice(id: "claude-fable-5-2", label: "Claude Fable 5.2"),
  ]
}

/// The voices offered in Settings. The helper tells from the id which service speaks it: see
/// helper/src/speech/voices.ts. The first one is the default, the same as DEFAULT_VOICE there.
struct VoiceChoice: Identifiable {
  let id: String
  let label: String
  static let all = [
    // Sarvam has many voices named Ishita. A plain "ishita" belongs to the older v3 model; the ones
    // with a style in the name (ishita_en_social) belong to the newer v4 model. The "enhi" ones mix
    // English with Hindi words. Every one is listed so the right one can be picked by ear.
    VoiceChoice(id: "ishita", label: "Ishita (v3, the original)"),
    VoiceChoice(id: "ishita_en_customer", label: "Ishita: customer"),
    VoiceChoice(id: "ishita_en_social", label: "Ishita: social"),
    VoiceChoice(id: "ishita_en_stories", label: "Ishita: stories"),
    VoiceChoice(id: "ishita_en_medical", label: "Ishita: medical"),
    VoiceChoice(id: "ishita_en_numbers", label: "Ishita: numbers"),
    VoiceChoice(id: "ishita_enhi_companion", label: "Ishita: English and Hindi, companion"),
    VoiceChoice(id: "ishita_enhi_customer", label: "Ishita: English and Hindi, customer"),
    VoiceChoice(id: "ishita_enhi_customer_expressive", label: "Ishita: English and Hindi, expressive"),
    VoiceChoice(id: "amelia_en_conversational", label: "Amelia"),
    VoiceChoice(id: "sophia_en_conversational", label: "Sophia"),
    VoiceChoice(id: "dev_en_conversational", label: "Dev"),
    // American English, but it starts speaking later and needs a Fish Audio key.
    VoiceChoice(id: "536d3a5e000945adb7038665781a4aca", label: "Ethan (Fish Audio, slower)"),
  ]
}

/// An app whose windows never appear in a snapshot. The bundle ID is the app's unique name for macOS.
struct BlockedApp: Codable, Identifiable, Hashable, Sendable {
  let id: String
  let name: String

  /// Password apps that start on the list. The user can remove any of them.
  static let defaults = [
    BlockedApp(id: "com.apple.Passwords", name: "Passwords"),
    BlockedApp(id: "com.apple.keychainaccess", name: "Keychain Access"),
    BlockedApp(id: "com.1password.1password", name: "1Password"),
    BlockedApp(id: "com.bitwarden.desktop", name: "Bitwarden"),
  ]
}

@MainActor @Observable
final class SettingsStore {
  private(set) var keys = KeychainStore.load()
  private(set) var model = UserDefaults.standard.string(forKey: "model") ?? ModelChoice.all[0].id
  /// Fast mode for spoken answers. Off until the user picks Fast, because it costs twice as much.
  private(set) var fast = UserDefaults.standard.bool(forKey: "fast")
  private(set) var voiceId: String = {
    // Saved as "voice". The old "voiceId" setting held Fish Audio ids from before Sarvam became the
    // voice, so it is left alone: everyone starts with the new default. An unknown id does too.
    let saved = UserDefaults.standard.string(forKey: "voice")
    return VoiceChoice.all.first { $0.id == saved }?.id ?? VoiceChoice.all[0].id
  }()
  /// Where the user lives, for the weather. Empty when not set.
  private(set) var city = cleanCity(UserDefaults.standard.string(forKey: "city") ?? "")

  /// Whether Fiever may take snapshots of the screen. On until the user turns it off.
  /// Unlike the keys above, this and `blockedApps` are saved the moment they change.
  var sharesScreen: Bool = UserDefaults.standard.object(forKey: "sharesScreen") as? Bool ?? true {
    didSet { UserDefaults.standard.set(sharesScreen, forKey: "sharesScreen") }
  }

  /// Whether Fiever learns about the user on its own after conversations. On until turned off.
  /// Saved the moment it changes; the helper hears it through the next configure message.
  var learnsAboutMe: Bool = UserDefaults.standard.object(forKey: "learnsAboutMe") as? Bool ?? true {
    didSet { UserDefaults.standard.set(learnsAboutMe, forKey: "learnsAboutMe") }
  }

  /// Apps left out of snapshots. Kept as JSON; if nothing valid is saved, the default list is used.
  var blockedApps: [BlockedApp] = {
    guard let data = UserDefaults.standard.data(forKey: "blockedApps"),
      let saved = try? JSONDecoder().decode([BlockedApp].self, from: data)
    else { return BlockedApp.defaults }
    return saved
  }() {
    didSet { UserDefaults.standard.set(try? JSONEncoder().encode(blockedApps), forKey: "blockedApps") }
  }

  /// The bundle IDs to hand to `ScreenCapturer`.
  var blockedIDs: Set<String> { Set(blockedApps.map(\.id)) }

  /// Adds apps to the list. An app already there (same ID, ignoring case) is skipped.
  func block(_ apps: [BlockedApp]) {
    for app in apps where !blockedApps.contains(where: { $0.id.caseInsensitiveCompare(app.id) == .orderedSame }) {
      blockedApps.append(app)
    }
  }

  func unblock(_ app: BlockedApp) {
    blockedApps.removeAll { $0.id == app.id }
  }

  /// The development .env file, written into the app's Info.plist by scripts/make-app.sh.
  static var envFile: String? {
    guard let path = Bundle.main.object(forInfoDictionaryKey: "FieverEnvFile") as? String,
      FileManager.default.fileExists(atPath: path)
    else { return nil }
    return path
  }

  /// True on a first run with no keys anywhere.
  var needsSetup: Bool { keys == ApiKeys() && Self.envFile == nil }

  func save(keys: ApiKeys, model: String, fast: Bool, voiceId: String, city: String) -> Bool {
    guard KeychainStore.save(keys) else { return false }
    self.keys = keys
    self.model = model
    self.fast = fast
    self.voiceId = voiceId
    self.city = cleanCity(city)
    UserDefaults.standard.set(self.city, forKey: "city")
    UserDefaults.standard.set(self.model, forKey: "model")
    UserDefaults.standard.set(self.fast, forKey: "fast")
    UserDefaults.standard.set(self.voiceId, forKey: "voice")
    return true
  }
}

struct SettingsView: View {
  let settings: SettingsStore
  let onSave: () -> Void
  /// Settings > Gmail > Disconnect.
  var onDisconnectGmail: () -> Void = {}
  @State private var gmailDisconnected = false

  @State private var sarvam: String
  @State private var fish: String
  @State private var openai: String
  @State private var anthropic: String
  @State private var brave: String
  @State private var city: String
  @State private var model: String
  @State private var fast: Bool
  @State private var voiceId: String
  @State private var status = ""
  @State private var screenRecordingOn = ScreenCapturer.isAllowed
  @State private var factCount = MemoryFiles.factCount()
  private var isSnapshot: Bool { ProcessInfo.processInfo.environment["FIEVER_SNAPSHOTS"] != nil }

  /// factCount: only for the snapshot pictures, so they can show a memory that isn't on this Mac.
  init(settings: SettingsStore, factCount: Int? = nil, onSave: @escaping () -> Void) {
    self.settings = settings
    self.onSave = onSave
    if let factCount { _factCount = State(initialValue: factCount) }
    _sarvam = State(initialValue: settings.keys.sarvam ?? "")
    _fish = State(initialValue: settings.keys.fish ?? "")
    _openai = State(initialValue: settings.keys.openai ?? "")
    _anthropic = State(initialValue: settings.keys.anthropic ?? "")
    _brave = State(initialValue: settings.keys.brave ?? "")
    _city = State(initialValue: settings.city)
    _model = State(initialValue: settings.model)
    _fast = State(initialValue: settings.fast)
    _voiceId = State(initialValue: settings.voiceId)
  }

  var body: some View {
    Form {
      Section {
        SecureField("Sarvam", text: $sarvam)
        SecureField("Fish Audio (optional)", text: $fish)
        SecureField("OpenAI", text: $openai)
        SecureField("Anthropic (optional)", text: $anthropic)
        SecureField("Brave Search (optional)", text: $brave)
      } header: {
        Text("API keys")
      } footer: {
        VStack(alignment: .leading, spacing: 4) {
          Text(
            SettingsStore.envFile == nil
              ? "Keys are kept in your Mac's Keychain."
              : "Keys are kept in your Mac's Keychain. Leave one empty to use the one in your .env file.")
          Text("With a Brave key, Fiever can search the web. Your search words go to Brave.")
        }
      }
      Section {
        Picker("Model", selection: $model) {
          ForEach(ModelChoice.all) { Text($0.label).tag($0.id) }
        }
        speedPicker
        Picker("Voice", selection: $voiceId) {
          ForEach(VoiceChoice.all) { Text($0.label).tag($0.id) }
        }
        TextField("Your city (optional)", text: $city)
          .onChange(of: city) { _, new in
            if new.count > 100 { city = String(new.prefix(100)) }  // the same limit cleanCity applies
          }
      } header: {
        Text("Agent")
      } footer: {
        Text("Your city is used for the weather. Its name goes to the AI and to Open-Meteo.")
      }
      HStack {
        Text(status).foregroundStyle(.secondary)
        Spacer()
        Button("Save", action: save).keyboardShortcut(.defaultAction)
      }
      screenSection
      memorySection
      gmailSection
    }
    .formStyle(.grouped)
    .frame(width: 440)
    .fixedSize(horizontal: false, vertical: true)
    // The permission is changed in System Settings, so look again whenever a Fiever window comes back.
    .onReceive(NotificationCenter.default.publisher(for: NSWindow.didBecomeKeyNotification)) { _ in
      screenRecordingOn = ScreenCapturer.isAllowed
      if !isSnapshot { factCount = MemoryFiles.factCount() }
    }
  }

  /// Normal or Fast. A model without a fast mode shows Normal, greyed out, and says why. The user's
  /// choice is kept, so it is back when they pick another model.
  private var speedPicker: some View {
    let choice = ModelChoice.all.first { $0.id == model } ?? ModelChoice.all[0]
    return Picker(selection: Binding(get: { choice.hasFast && fast }, set: { fast = $0 })) {
      Text("Normal").tag(false)
      Text("Fast").tag(true)
    } label: {
      Text("Speed")
      Text(choice.hasFast ? "Fast answers sooner, at twice the price." : "\(choice.label) has no fast mode.")
    }
    .pickerStyle(.segmented)
    .disabled(!choice.hasFast)
  }

  /// Below the Save row on purpose: everything in here is saved as soon as it changes.
  @ViewBuilder private var screenSection: some View {
    Section {
      Toggle("Let Fiever see my screen", isOn: Bindable(settings).sharesScreen)
      if settings.sharesScreen && !screenRecordingOn {
        HStack {
          Text("Screen Recording is off for Fiever.").foregroundStyle(.secondary)
          Spacer()
          Button("Open System Settings", action: openScreenRecordingSettings)
        }
      }
      VStack(alignment: .leading, spacing: 6) {
        HStack {
          Text("Never show these apps")
          Spacer()
          Button("Add…", systemImage: "plus", action: addApps)
        }
        // A list that scrolls instead of growing taller than the screen.
        ScrollView {
          VStack(spacing: 0) {
            ForEach(settings.blockedApps) { app in
              BlockedAppRow(app: app) { settings.unblock(app) }
            }
          }
        }
        .frame(maxHeight: 110)
      }
      .disabled(!settings.sharesScreen)
    } header: {
      Text("Screen")
    } footer: {
      Text("Snapshots are taken only while you hold the keys, and are sent to OpenAI or Anthropic with your question.")
    }
  }

  /// Like the screen options, saved as soon as it changes.
  @ViewBuilder private var memorySection: some View {
    Section {
      Toggle(isOn: Bindable(settings).learnsAboutMe) {
        Text("Learn about me as we talk")
        Text("Fiever writes down what matters after a conversation, and corrects it when things change.")
      }
      .onChange(of: settings.learnsAboutMe) { onSave() }
      LabeledContent {
        Button("Show in Finder", action: showMemory)
      } label: {
        Text("Memory files")
        Text(factCount == 0 ? "Nothing yet" : "\(factCount) \(factCount == 1 ? "thing" : "things") about you and your work")
          .monospacedDigit()
      }
    } header: {
      Text("Memory")
    } footer: {
      Text(
        "Kept in plain text on this Mac, and read before every answer. You can change or delete any line. Passwords, keys and card numbers are never saved. GPT-6 Luna decides what to keep, so your words also go to OpenAI."
      )
    }
  }

  @ViewBuilder private var gmailSection: some View {
    Section {
      LabeledContent {
        Button(gmailDisconnected ? "Disconnected" : "Disconnect") {
          onDisconnectGmail()
          gmailDisconnected = true
        }
        .disabled(gmailDisconnected)
      } label: {
        Text("Google account")
        Text("Signs Fiever out of Gmail and removes its access at Google.")
      }
    } header: {
      Text("Gmail")
    } footer: {
      Text("To use Gmail again, ask Fiever about your mail and sign in on the page it opens.")
    }
  }

  /// Opens the memory folder with its files selected, making it first if the helper hasn't yet.
  private func showMemory() {
    let folder = MemoryFiles.folder
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let files = MemoryFiles.names.map { folder.appending(path: $0) }.filter { FileManager.default.fileExists(atPath: $0.path) }
    if files.isEmpty {
      NSWorkspace.shared.open(folder)
    } else {
      NSWorkspace.shared.activateFileViewerSelecting(files)
    }
  }

  private func openScreenRecordingSettings() {
    if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture") {
      NSWorkspace.shared.open(url)
    }
  }

  /// Lets the user pick one or more apps, starting in /Applications.
  private func addApps() {
    let panel = NSOpenPanel()
    panel.allowedContentTypes = [.application]
    panel.allowsMultipleSelection = true
    panel.directoryURL = URL(fileURLWithPath: "/Applications")
    panel.prompt = "Add"
    guard panel.runModal() == .OK else { return }
    // An app without a bundle ID can't be matched later, so it is skipped.
    settings.block(
      panel.urls.compactMap { url in
        guard let bundle = Bundle(url: url), let id = bundle.bundleIdentifier else { return nil }
        let name =
          bundle.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String
          ?? bundle.object(forInfoDictionaryKey: "CFBundleName") as? String
          ?? url.deletingPathExtension().lastPathComponent
        return BlockedApp(id: id, name: name)
      })
  }

  private func save() {
    // An empty field means "no key here", so the helper can fall back to .env.
    func clean(_ text: String) -> String? {
      let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
      return trimmed.isEmpty ? nil : trimmed
    }
    let keys = ApiKeys(
      sarvam: clean(sarvam), fish: clean(fish), openai: clean(openai), anthropic: clean(anthropic),
      brave: clean(brave))
    if settings.save(keys: keys, model: model, fast: fast, voiceId: voiceId, city: city) {
      status = "Saved"
      onSave()
    } else {
      status = "macOS couldn't save the keys. Try again."
    }
  }
}

/// One line of the blocked list: the app's icon (if it is installed here), its name, and a remove button.
private struct BlockedAppRow: View {
  let app: BlockedApp
  let onRemove: () -> Void

  var body: some View {
    HStack(spacing: 8) {
      icon.frame(width: 20, height: 20)
      Text(app.name)
      Spacer()
      Button("Remove \(app.name)", systemImage: "minus.circle", action: onRemove)
        .labelStyle(.iconOnly)
        .buttonStyle(.borderless)
        .foregroundStyle(.secondary)
    }
    .padding(.vertical, 3)
  }

  /// The real icon when macOS can find the app, otherwise a dashed placeholder.
  @ViewBuilder private var icon: some View {
    if let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: app.id) {
      Image(nsImage: NSWorkspace.shared.icon(forFile: url.path)).resizable()
    } else {
      Image(systemName: "app.dashed").foregroundStyle(.tertiary)
    }
  }
}
