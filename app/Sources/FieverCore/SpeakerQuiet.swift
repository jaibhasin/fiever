// Silences the Mac while the user asks something about a video, and puts everything back as it was.
//
//   keys down ──▶ silence() ──▶ already muted?  leave it, and leave it muted later too
//                          ──▶ can be muted?   mute it
//                          ──▶ only a volume?  set it to 0, and remember what it was
//   keys up   ──▶ putBack() ──▶ only what silence() changed, and only if the user hasn't changed it since
//
// What it changed is saved before it changes anything. So if Fiever crashes in between, the next start puts it
// back. The Mac's real sound outputs are in Watch/QuietSpeakers.swift. Tests use pretend ones.

import Foundation

/// One sound output.
public protocol Speaker {
  var id: String { get }
  /// Nil when it can't be muted.
  var isMuted: Bool? { get }
  func mute(_ on: Bool) -> Bool
  /// The volume of each channel that can be changed, 0 to 1.
  var volumes: [UInt32: Float] { get }
  func setVolume(_ volume: Float, of channel: UInt32) -> Bool
}

public protocol Speakers {
  /// Where the sound goes now.
  var current: (any Speaker)? { get }
  func find(_ id: String) -> (any Speaker)?
}

/// An output that was silenced, and how to undo that.
public struct SilencedSpeaker: Codable, Equatable, Sendable {
  public var id: String
  /// What the volumes were. Nil: it was muted, so unmuting is enough.
  public var volumes: [UInt32: Float]?
}

public struct SpeakerQuiet {
  private let speakers: any Speakers
  private let save: ([SilencedSpeaker]) -> Void
  public private(set) var silenced: [SilencedSpeaker]

  /// `saved`: what was silenced when Fiever last stopped, if it didn't get to put it back.
  public init(_ speakers: any Speakers, saved: [SilencedSpeaker] = [], save: @escaping ([SilencedSpeaker]) -> Void) {
    self.speakers = speakers
    self.save = save
    silenced = saved
  }

  /// False: this output can't be silenced, such as many screens with their own speakers.
  @discardableResult
  public mutating func silence() -> Bool {
    guard let speaker = speakers.current else { return true }
    if let isMuted = speaker.isMuted {
      if isMuted { return true }
      remember(SilencedSpeaker(id: speaker.id))
      if speaker.mute(true) { return true }
      forget(speaker.id)
    }
    let volumes = speaker.volumes
    guard !volumes.isEmpty else { return false }
    let loud = volumes.filter { $0.value > 0 }
    guard !loud.isEmpty else { return true }
    remember(SilencedSpeaker(id: speaker.id, volumes: loud))
    return loud.keys.reduce(true) { speaker.setVolume(0, of: $1) && $0 }
  }

  /// An output that was unplugged meanwhile, or that refuses, stays on the list and is put back the next time.
  public mutating func putBack() {
    for item in silenced {
      guard let speaker = speakers.find(item.id) else { continue }
      var worked = true
      if let before = item.volumes {
        let now = speaker.volumes
        for (channel, volume) in before where now[channel] == 0 { worked = speaker.setVolume(volume, of: channel) && worked }
      } else if speaker.isMuted == true {
        worked = speaker.mute(false)
      }
      if worked { forget(item.id) }
    }
  }

  private mutating func remember(_ item: SilencedSpeaker) {
    silenced.removeAll { $0.id == item.id }
    silenced.append(item)
    save(silenced)
  }

  private mutating func forget(_ id: String) {
    silenced.removeAll { $0.id == id }
    save(silenced)
  }
}
