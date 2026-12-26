// The prompt for an email.
//
// It comes last, when Fiever already works. "Continue" turns on sharing of the email, chats and counts.
// The line under the button says so, because nobody would expect that from an email box alone. Closing
// the window shares nothing (SetupModel.closed), and Fiever works the same.

import FieverCore
import SwiftUI

struct UsageQuestion: View {
  let answer: (String) -> Void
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
        Text("Your chats and usage are shared with Fiever's developer to improve it.")
          .font(.system(size: 13))
          .multilineTextAlignment(.center)
          .fixedSize()
          .padding(.top, 4)
      }
      .controlSize(.extraLarge)
      .frame(width: 300)
      .padding(.top, 4)
    }
    .onAppear { isTyping = true }
  }

  private func goOn() {
    if let email = cleanEmail(typed) { answer(email) }
  }
}
