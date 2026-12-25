// The prompt for an email.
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
      Text("Continuing shares your chats and usage with Fiever's\ndeveloper. You can stop any time in Settings.")
        .font(.callout)
        .foregroundStyle(.secondary)
        .multilineTextAlignment(.center)
    }
    .onAppear { isTyping = true }
  }

  private func goOn() {
    if let email = cleanEmail(typed) { answer(email) }
  }
}
