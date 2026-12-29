// Silences what the Mac plays while the user talks to Fiever about it. Otherwise the microphone hears the video
// too, and its words would count as the user's own.
//
// Only while watching along, and only while the keys are held. WatchEar still hears the video, because macOS hands
// over an app's sound before the volume is applied. The rules are in FieverCore/SpeakerQuiet.swift.

import CoreAudio
import FieverCore
import Foundation

@MainActor
final class QuietSpeakers {
  private let worker = Worker()
  private var isQuiet = false

  /// After a crash: undo what the last run couldn't.
  func putBackAfterCrash() { worker.putBack() }

  /// Returns when it is silent, or after a twentieth of a second: a slow Bluetooth speaker must not hold up
  /// the user's first word.
  func silence() {
    guard !isQuiet else { return }
    isQuiet = true
    worker.silence(waitingAtMost: 0.05)
  }

  func putBack() {
    guard isQuiet else { return }
    isQuiet = false
    worker.putBack()
  }

  /// Fiever quits, so this one waits until it is done.
  func putBackNow() {
    putBack()
    worker.finish()
  }
}

/// Talks to CoreAudio on a queue of its own, so a slow output never freezes the notch and everything happens in order.
private final class Worker: @unchecked Sendable {
  private static let key = "silencedSpeakers"
  private let queue = DispatchQueue(label: "app.fiever.quiet", qos: .userInteractive)
  private var quiet: SpeakerQuiet
  private var isOn = false
  private var listens = false

  init() {
    let saved = UserDefaults.standard.data(forKey: Self.key).flatMap { try? JSONDecoder().decode([SilencedSpeaker].self, from: $0) }
    quiet = SpeakerQuiet(MacSpeakers(), saved: saved ?? []) { list in
      UserDefaults.standard.set(list.isEmpty ? nil : try? JSONEncoder().encode(list), forKey: Self.key)
    }
  }

  func silence(waitingAtMost seconds: Double) {
    let done = DispatchSemaphore(value: 0)
    queue.async { [self] in
      isOn = true
      quiet.silence()
      done.signal()
      followOutput()
    }
    _ = done.wait(timeout: .now() + seconds)
  }

  func putBack() {
    queue.async { [self] in
      isOn = false
      quiet.putBack()
    }
  }

  func finish() { queue.sync {} }

  /// Headphones plugged in or out while the user talks: the new output must be silent too. Later: one that was
  /// unplugged while silent gets its sound back.
  private func followOutput() {
    guard !listens else { return }
    listens = true
    var address = MacSpeakers.currentAddress
    AudioObjectAddPropertyListenerBlock(AudioObjectID(kAudioObjectSystemObject), &address, queue) { [weak self] _, _ in
      guard let self else { return }
      if self.isOn { self.quiet.silence() } else { self.quiet.putBack() }
    }
  }
}

struct MacSpeakers: Speakers {
  static var currentAddress: AudioObjectPropertyAddress { address(kAudioHardwarePropertyDefaultOutputDevice) }

  static func address(
    _ what: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal,
    _ channel: UInt32 = kAudioObjectPropertyElementMain
  ) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress(mSelector: what, mScope: scope, mElement: channel)
  }

  var current: (any Speaker)? {
    var address = Self.currentAddress
    var device = AudioObjectID(kAudioObjectUnknown)
    var size = UInt32(MemoryLayout<AudioObjectID>.size)
    let status = AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size, &device)
    guard status == noErr, device != kAudioObjectUnknown else { return nil }
    return MacSpeaker(device: device)
  }

  func find(_ id: String) -> (any Speaker)? {
    var address = Self.address(kAudioHardwarePropertyTranslateUIDToDevice)
    var name = id as CFString
    var device = AudioObjectID(kAudioObjectUnknown)
    var size = UInt32(MemoryLayout<AudioObjectID>.size)
    let status = withUnsafePointer(to: &name) {
      AudioObjectGetPropertyData(
        AudioObjectID(kAudioObjectSystemObject), &address, UInt32(MemoryLayout<CFString>.size), $0, &size, &device)
    }
    guard status == noErr, device != kAudioObjectUnknown else { return nil }
    return MacSpeaker(device: device)
  }
}

private struct MacSpeaker: Speaker {
  let device: AudioObjectID
  let id: String

  init?(device: AudioObjectID) {
    var address = MacSpeakers.address(kAudioDevicePropertyDeviceUID)
    var name: Unmanaged<CFString>?
    var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
    guard AudioObjectGetPropertyData(device, &address, 0, nil, &size, &name) == noErr, let name else { return nil }
    self.device = device
    id = name.takeRetainedValue() as String
  }

  var isMuted: Bool? {
    let address = MacSpeakers.address(kAudioDevicePropertyMute, kAudioObjectPropertyScopeOutput)
    guard canSet(address), let value: UInt32 = get(address) else { return nil }
    return value != 0
  }

  func mute(_ on: Bool) -> Bool {
    set(UInt32(on ? 1 : 0), MacSpeakers.address(kAudioDevicePropertyMute, kAudioObjectPropertyScopeOutput))
  }

  /// Channel 0 is all of them together. An output without that has a volume for left and right.
  var volumes: [UInt32: Float] {
    if let all = volume(of: kAudioObjectPropertyElementMain) { return [kAudioObjectPropertyElementMain: all] }
    return [1, 2].reduce(into: [:]) { $0[$1] = volume(of: $1) }
  }

  func setVolume(_ volume: Float, of channel: UInt32) -> Bool { set(Float32(volume), Self.volumeAddress(channel)) }

  private static func volumeAddress(_ channel: UInt32) -> AudioObjectPropertyAddress {
    MacSpeakers.address(kAudioDevicePropertyVolumeScalar, kAudioObjectPropertyScopeOutput, channel)
  }

  private func volume(of channel: UInt32) -> Float? {
    let address = Self.volumeAddress(channel)
    return canSet(address) ? get(address) : nil
  }

  private func canSet(_ address: AudioObjectPropertyAddress) -> Bool {
    var address = address
    var can = DarwinBoolean(false)
    return AudioObjectHasProperty(device, &address) && AudioObjectIsPropertySettable(device, &address, &can) == noErr && can.boolValue
  }

  private func get<Value: BitwiseCopyable & ExpressibleByIntegerLiteral>(_ address: AudioObjectPropertyAddress) -> Value? {
    var address = address
    var value: Value = 0
    var size = UInt32(MemoryLayout<Value>.size)
    return AudioObjectGetPropertyData(device, &address, 0, nil, &size, &value) == noErr ? value : nil
  }

  private func set<Value: BitwiseCopyable>(_ value: Value, _ address: AudioObjectPropertyAddress) -> Bool {
    var address = address
    var value = value
    return AudioObjectSetPropertyData(device, &address, 0, nil, UInt32(MemoryLayout<Value>.size), &value) == noErr
  }
}
