// Sends the counts of Usage.swift, and only after the user said yes. One count is one small request to
// PostHog. Nothing is saved on the Mac or tried again: a count that doesn't get through is lost.
//
//   said yes  ──▶ a random number is made ──▶ count(event) ──▶ PostHog
//   said no, or switched it off ──▶ the number is deleted, and requests under way are cancelled

import FieverCore
import Foundation

@MainActor
final class UsageReporter {
  private let settings: SettingsStore
  private let report: UsageReport
  private var session = URLSession(configuration: .ephemeral)

  /// Nil in a build without a key, such as every build from the code (packaging/make-dmg.sh puts it in).
  init?(settings: SettingsStore, info: [String: Any] = Bundle.main.infoDictionary ?? [:]) {
    let system = ProcessInfo.processInfo.operatingSystemVersion
    guard let report = UsageReport(
      info: info, version: AppCopy.current.version, system: "\(system.majorVersion).\(system.minorVersion)")
    else { return nil }
    self.settings = settings
    self.report = report
  }

  func allow(_ yes: Bool) {
    settings.sharesUsage = yes
    guard !yes else { return }
    UserDefaults.standard.removeObject(forKey: Self.idKey)
    session.invalidateAndCancel()
    session = URLSession(configuration: .ephemeral)
  }

  func count(_ event: UsageEvent) {
    guard settings.sharesUsage == true else { return }
    var request = URLRequest(url: report.address, timeoutInterval: 10)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = report.body(event, id: id)
    session.dataTask(with: request).resume()
  }

  private static let idKey = "usageID"

  /// Made the first time something is counted. It says nothing about the user or the Mac.
  private var id: UUID {
    if let saved = UserDefaults.standard.string(forKey: Self.idKey).flatMap(UUID.init) { return saved }
    let new = UUID()
    UserDefaults.standard.set(new.uuidString, forKey: Self.idKey)
    return new
  }
}
