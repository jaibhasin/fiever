// Tests for KeptWidget.swift: widgets that the AI wrote and Fiever keeps.
import CoreGraphics
import Testing

@testable import FieverCore

private func list(state: String?, writing: Bool = false) -> KeptWidget {
  KeptWidget(id: "a", name: "Shopping list", program: "root = Card()", state: state, writing: writing)
}

@Test func aChangeByVoiceKeepsTheRestOfAWidget() {
  let before = list(state: #"{"$draft":"Br","$items":["Milk"]}"#)
  #expect(before.updated(with: list(state: #"{"$items":["Milk","Eggs"]}"#)).state == #"{"$draft":"Br","$items":["Milk","Eggs"]}"#)
  #expect(before.updated(with: list(state: nil)).state == before.state)  // a new look, with the same things in it
  #expect(list(state: nil).updated(with: before).state == before.state)
  #expect(before.updated(with: list(state: "nonsense")).state == "nonsense")
}

@Test func resettingAWidgetDoesNotMergeItsOldState() {
  let before = list(state: #"{"$items":["Milk"]}"#)
  var reset = list(state: nil)
  reset.reset = true
  #expect(before.updated(with: reset).state == nil)
}

private let display = CGRect(x: 0, y: 0, width: 1440, height: 860)
private let size = CGSize(width: 416, height: 300)

@Test func aWidgetOpensInAFreeCorner() {
  let first = keptWidgetFrame(size: size, last: nil, screens: [display], screen: display, taken: [])
  #expect(first.corner == .topRight)
  #expect(first.frame == CGRect(x: 1004, y: 540, width: 416, height: 300))
  let second = keptWidgetFrame(size: size, last: nil, screens: [display], screen: display, taken: [first.frame])
  #expect(second.corner == .topLeft)
}

@Test func aWidgetComesBackWhereTheUserLeftIt() {
  let last = CGPoint(x: 300, y: 700)  // its top left corner, so a list that grew still starts there
  let back = keptWidgetFrame(size: size, last: last, screens: [display], screen: display, taken: [])
  #expect(back.corner == nil)
  #expect(back.frame == CGRect(x: 300, y: 400, width: 416, height: 300))
  // That display is not connected any more.
  let lost = keptWidgetFrame(size: size, last: CGPoint(x: 3000, y: 700), screens: [display], screen: display, taken: [])
  #expect(lost.corner == .topRight)
}

@Test func aWidgetIsLockedUntilFieverIsDone() {
  var thinking = list(state: #"{"$items":[]}"#)
  thinking.waiting = KeptWidget.Waiting(locked: true)
  #expect(thinking.updated(with: list(state: nil)).waiting == nil)  // done, with everything still in it
  #expect(thinking.updated(with: list(state: nil)).state == thinking.state)
}
