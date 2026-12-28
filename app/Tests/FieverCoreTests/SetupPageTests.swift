// Checks which page the first run opens on, and when a page lets the user go on.
import Testing

@testable import FieverCore

@Test func theFirstRunCarriesOnWhereItStopped() {
  func first(keys: Bool, mic: Bool = false, access: Bool = false, screen: Bool = false) -> SetupPage {
    .first(keysAreIn: keys, microphone: mic, accessibility: access, screen: screen)
  }
  #expect(first(keys: false) == .welcome)
  #expect(first(keys: false, mic: true, access: true, screen: true) == .welcome)
  #expect(first(keys: true) == .permissions)
  #expect(first(keys: true, mic: true, access: true) == .permissions)
  // Reopened after allowing the screen, the last thing to do.
  #expect(first(keys: true, mic: true, access: true, screen: true) == .ready)
}

@Test func aPageWaitsForWhatItNeeds() {
  func done(_ page: SetupPage, keys: Bool = false, mic: Bool = false, access: Bool = false) -> Bool {
    page.isDone(keysAreIn: keys, microphone: mic, accessibility: access)
  }
  #expect(done(.welcome))
  #expect(!done(.keys))
  #expect(done(.keys, keys: true))
  #expect(!done(.permissions, keys: true, mic: true))
  #expect(done(.permissions, keys: true, mic: true, access: true))
  #expect(SetupPage.ready.next == .ready && SetupPage.welcome.previous == nil)
}
