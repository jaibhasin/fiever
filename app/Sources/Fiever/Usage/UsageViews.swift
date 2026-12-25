// The prompt for an email, and the list of everything that is shared.
//
// It comes last, when Fiever already works. "Continue" shares the email, chats and counts, and the small
// print beside it says so, because nobody would expect that from an email box alone. "Skip" shares nothing.

import FieverCore
import SwiftUI

struct UsageQuestion: View {
  /// The email, or nil for "Skip".
  let answer: (String?) -> Void
  @State private var typed = ""
  @FocusState private var isTyping: Bool

  var body: some View {
    SetupPageLayout(title: "Drop your email", text: "For news about Fiever.", iconSize: 96) {
      VStack(spacing: 14) {
        TextField("Email", text: $typed, prompt: Text("you@example.com"))
          .labelsHidden()
          .textFieldStyle(.roundedBorder)
          .textContentType(.emailAddress)
          .focused($isTyping)
          .onSubmit(goOn)
        Button(action: goOn) { Text("Continue").frame(maxWidth: .infinity) }
          .buttonStyle(.borderedProminent)
          .disabled(cleanEmail(typed) == nil)
        Button("Skip") { answer(nil) }.buttonStyle(.plain).foregroundStyle(.secondary)
      }
      .controlSize(.extraLarge)
      .frame(width: 300)
      .padding(.top, 4)
    }
    .overlay(alignment: .bottom) {
      VStack(spacing: 6) {
        Text("Continuing shares your chats and usage with Fiever's\ndeveloper. You can stop any time in Settings.")
          .foregroundStyle(.secondary)
          .multilineTextAlignment(.center)
        UsageDetailsButton()
      }
      .font(.callout)
    }
    .onAppear { isTyping = true }
  }

  private func goOn() {
    if let email = cleanEmail(typed) { answer(email) }
  }
}

struct UsageDetailsButton: View {
  @State private var isOpen = false

  var body: some View {
    Button("See exactly what's shared") { isOpen = true }.buttonStyle(.link).sheet(isPresented: $isOpen) { UsageDetails() }
  }
}

/// The whole list, from the same file that decides what can be sent. Each group is one sentence, and
/// opens to show every detail.
struct UsageDetails: View {
  @Environment(\.dismiss) private var dismiss
  @State private var open: String?

  /// `open`: only for the snapshot pictures, the group that is already open.
  init(open: String? = nil) { _open = State(initialValue: open) }

  var body: some View {
    VStack(spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: 18) {
          Text("What's shared").font(.title2.weight(.bold)).accessibilityAddTraits(.isHeader)
          note("bubble.left.and.bubble.right", "Your chats", UsageGroup.chats)
          note("envelope", "Your email", UsageGroup.email)
          note("lock", "Never", UsageGroup.never)
          SetupCard {
            ForEach(UsageGroup.all) { group in
              UsageGroupRow(group: group, isOpen: open == group.id) { open = open == group.id ? nil : group.id }
            }
          }
          note("circle.grid.2x1", "Counts are rough", UsageGroup.roughly)
          note("arrow.up.right", "Where it goes", UsageGroup.always)
        }
        .padding(24)
      }
      Divider()
      HStack {
        Spacer()
        Button("Done") { dismiss() }.keyboardShortcut(.defaultAction)
      }
      .padding(16)
    }
    .frame(width: 500, height: 560)
  }

  private func note(_ symbol: String, _ title: String, _ text: String) -> some View {
    UsageLine(symbol: symbol, title: title, text: text).padding(.horizontal, 16)
  }
}

private struct UsageGroupRow: View {
  let group: UsageGroup
  let isOpen: Bool
  let toggle: () -> Void
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Button { withAnimation(reduceMotion ? nil : .smooth(duration: 0.25), toggle) } label: {
        HStack(spacing: 12) {
          UsageLine(symbol: group.symbol, title: group.title, text: group.text)
          Spacer(minLength: 0)
          Image(systemName: "chevron.right").font(.system(size: 11, weight: .semibold)).foregroundStyle(.tertiary)
            .rotationEffect(.degrees(isOpen ? 90 : 0))
        }
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityValue(isOpen ? "Open" : "Closed")
      if isOpen {
        VStack(alignment: .leading, spacing: 6) {
          if group.events.contains(.opened) { detail("that Fiever was opened") }
          ForEach(group.details, id: \.self) { detail($0.plain) }
        }
        .padding(.leading, 36)
        .transition(.opacity)
      }
    }
  }

  private func detail(_ text: String) -> some View {
    Text(text.prefix(1).uppercased() + text.dropFirst()).font(.system(size: 12)).foregroundStyle(.secondary)
      .fixedSize(horizontal: false, vertical: true)
  }
}

private struct UsageLine: View {
  let symbol: String
  let title: String
  let text: String

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: symbol).font(.system(size: 14)).foregroundStyle(.secondary).frame(width: 24).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(title).font(.system(size: 13, weight: .semibold))
        Text(text).font(.system(size: 12.5)).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
      }
    }
    .multilineTextAlignment(.leading)
  }
}
