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
      title: "Help make Fiever better?",
      text: "Share simple counts, like which features get used\nand how fast answers come. They show what to improve next.", iconSize: 96
    ) {
      VStack(spacing: 24) {
        Label("Never what you say, what's on your screen or your keys.", systemImage: "lock")
          .font(.system(size: 14, weight: .medium))
        HStack(spacing: 12) {
          choice("No thanks", false)
          choice("Share counts", true)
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
          SetupCard {
            ForEach(UsageGroup.all) { group in
              UsageGroupRow(group: group, isOpen: open == group.id) { open = open == group.id ? nil : group.id }
            }
          }
          note("lock", "Never", UsageGroup.never)
          note("circle.grid.2x1", "Only roughly", UsageGroup.roughly)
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
