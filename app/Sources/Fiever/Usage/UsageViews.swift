// The one question about sharing counts, and the list of everything that is shared.
//
// The question comes last, when setup is over and Fiever already works. Both answers look the same and
// both are fine: nothing is better or worse without the counts.

import FieverCore
import SwiftUI

struct UsageQuestion: View {
  let answer: (Bool) -> Void

  var body: some View {
    SetupPageLayout(
      title: "Can I tell Jai what's working?",
      text: "Jai is the one person who builds me. Counts, like which features\nyou use and how fast I answer, would show what to fix next.", iconSize: 96
    ) {
      VStack(spacing: 24) {
        Label("Never what you say, what I answer or what's on your screen.", systemImage: "lock")
          .font(.system(size: 14, weight: .medium))
        HStack(spacing: 12) {
          choice("No thanks", false)
          choice("Sure", true)
        }
        UsageDetailsButton()
      }
      .padding(.top, 4)
    }
    .overlay(alignment: .bottom) {
      Text("You can change this any time in Settings.").font(.callout).foregroundStyle(.secondary)
    }
  }

  /// Neither is the default button, so Return doesn't answer for the user.
  private func choice(_ title: String, _ yes: Bool) -> some View {
    Button { answer(yes) } label: { Text(title).frame(width: 130) }.controlSize(.extraLarge)
  }
}

struct UsageDetailsButton: View {
  @State private var isOpen = false

  var body: some View {
    Button("See exactly what's shared") { isOpen = true }.buttonStyle(.link).sheet(isPresented: $isOpen) { UsageDetails() }
  }
}

/// The whole list, from the same file that decides what can be sent.
struct UsageDetails: View {
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("What's shared if you say yes").font(.title2.weight(.bold)).padding([.horizontal, .top], 24).padding(.bottom, 14)
      ScrollView {
        VStack(alignment: .leading, spacing: 14) {
          ForEach(UsageEvent.explained, id: \.title) { line($0.title, $0.text) }
          Divider()
          line("With each count", UsageEvent.explainedAlways)
          line("Never", UsageEvent.explainedNever)
          line("Where it goes", "To PostHog, a service in the EU that adds the counts up.")
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 16)
      }
      Divider()
      HStack {
        Spacer()
        Button("Done") { dismiss() }.keyboardShortcut(.defaultAction)
      }
      .padding(16)
    }
    .frame(width: 460, height: 480)
  }

  private func line(_ title: String, _ text: String) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(title).font(.system(size: 13, weight: .semibold))
      Text(text).font(.system(size: 13)).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
    }
  }
}
