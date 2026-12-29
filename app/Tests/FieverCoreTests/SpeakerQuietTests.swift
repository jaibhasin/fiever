import Testing

@testable import FieverCore

private final class Pretend: Speaker {
  let id: String
  var isMuted: Bool?
  var volumes: [UInt32: Float]
  var refuses = false

  init(_ id: String, isMuted: Bool? = false, volumes: [UInt32: Float] = [0: 0.6]) {
    (self.id, self.isMuted, self.volumes) = (id, isMuted, volumes)
  }

  func mute(_ on: Bool) -> Bool {
    if !refuses { isMuted = on }
    return !refuses
  }

  func setVolume(_ volume: Float, of channel: UInt32) -> Bool {
    if !refuses { volumes[channel] = volume }
    return !refuses
  }
}

private final class Room: Speakers {
  var all: [Pretend]
  init(_ all: [Pretend]) { self.all = all }
  var current: (any Speaker)? { all.first }
  func find(_ id: String) -> (any Speaker)? { all.first { $0.id == id } }
}

@Test func speakersAreMutedAndPutBack() {
  let speaker = Pretend("built-in")
  var quiet = SpeakerQuiet(Room([speaker])) { _ in }
  let isSilent = quiet.silence()
  #expect(isSilent)
  #expect(speaker.isMuted == true && speaker.volumes == [0: 0.6])
  quiet.putBack()
  #expect(speaker.isMuted == false && quiet.silenced.isEmpty)
}

@Test func whatTheUserMutedStaysMuted() {
  let speaker = Pretend("built-in", isMuted: true)
  var quiet = SpeakerQuiet(Room([speaker])) { _ in }
  let isSilent = quiet.silence()
  #expect(isSilent)
  quiet.putBack()
  #expect(speaker.isMuted == true)
}

@Test func anOutputWithoutMuteGetsItsVolumesBack() {
  let speaker = Pretend("usb", isMuted: nil, volumes: [1: 0.4, 2: 0.5])
  var quiet = SpeakerQuiet(Room([speaker])) { _ in }
  let isSilent = quiet.silence()
  #expect(isSilent)
  #expect(speaker.volumes == [1: 0, 2: 0])
  quiet.putBack()
  #expect(speaker.volumes == [1: 0.4, 2: 0.5])
}

@Test func anOutputWithNoControlsIsLeftAlone() {
  var quiet = SpeakerQuiet(Room([Pretend("screen", isMuted: nil, volumes: [:])])) { _ in }
  let isSilent = quiet.silence()
  #expect(!isSilent)
  #expect(quiet.silenced.isEmpty)
}

@Test func whatTheUserChangesMeanwhileWins() {
  let speaker = Pretend("usb", isMuted: nil)
  var quiet = SpeakerQuiet(Room([speaker])) { _ in }
  quiet.silence()
  speaker.volumes = [0: 0.2]
  quiet.putBack()
  #expect(speaker.volumes == [0: 0.2])
}

@Test func aCrashIsPutRightByTheNextStart() {
  let speaker = Pretend("built-in")
  var saved: [SilencedSpeaker] = []
  var crashed = SpeakerQuiet(Room([speaker])) {
    // It has to be saved before anything changes, or a crash in between would lose it.
    #expect(speaker.isMuted == false)
    saved = $0
  }
  crashed.silence()
  var next = SpeakerQuiet(Room([speaker]), saved: saved) { saved = $0 }
  next.putBack()
  #expect(speaker.isMuted == false && saved.isEmpty)
}

@Test func headphonesPluggedInOrOutMeanwhile() {
  let (builtIn, headphones) = (Pretend("built-in"), Pretend("headphones"))
  let room = Room([headphones, builtIn])
  var quiet = SpeakerQuiet(room) { _ in }
  quiet.silence()
  room.all = [builtIn]
  quiet.silence()
  quiet.putBack()
  #expect(builtIn.isMuted == false && headphones.isMuted == true)
  // They are back, still muted by Fiever, so the next time puts them right.
  room.all = [headphones, builtIn]
  quiet.silence()
  quiet.putBack()
  #expect(headphones.isMuted == false && quiet.silenced.isEmpty)
}

@Test(arguments: [false, nil]) func anOutputThatRefusesIsPutBackTheNextTime(isMuted: Bool?) {
  let speaker = Pretend("bluetooth", isMuted: isMuted)
  var quiet = SpeakerQuiet(Room([speaker])) { _ in }
  quiet.silence()
  speaker.refuses = true
  quiet.putBack()
  #expect(quiet.silenced.map(\.id) == ["bluetooth"])
  speaker.refuses = false
  quiet.putBack()
  #expect(quiet.silenced.isEmpty && speaker.isMuted == isMuted && speaker.volumes == [0: 0.6])
}
