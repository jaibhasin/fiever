// Checks what each kind of copy of the app uses, and that a trial copy keeps to itself.
import Foundation
import Testing

@testable import FieverCore

private let app = URL(filePath: "/Applications/Fiever.app")

@Test func aDownloadUsesOnlyWhatItCarries() {
  let info: [String: Any] = ["CFBundleShortVersionString": "0.1.0", "CFBundleVersion": "212", "FieverNodePath": "/opt/homebrew/bin/node"]
  let copy = AppCopy(bundle: app, id: AppCopy.mainID, info: info, exists: { _ in true })
  #expect(copy.isDownload && !copy.isTrial)
  #expect(copy.node?.path == "/Applications/Fiever.app/Contents/Helpers/node")
  #expect(copy.helper.path == "/Applications/Fiever.app/Contents/Resources/helper/main.mjs")
  #expect(copy.version == "0.1.0 (212)")
}

@Test func aBuildFromTheCodeUsesTheMacsNode() {
  let copy = AppCopy(bundle: app, id: AppCopy.mainID, info: ["FieverNodePath": "/opt/homebrew/bin/node"], exists: { _ in false })
  #expect(!copy.isDownload)
  #expect(copy.node?.path == "/opt/homebrew/bin/node")
  #expect(copy.helper.path.hasSuffix("helper/src/main.ts"))
  #expect(AppCopy(bundle: app, id: nil, info: [:], exists: { _ in false }).node == nil)
}

@Test func aTrialCopyHasItsOwnFolderAndKeys() {
  let real = AppCopy(bundle: app, id: AppCopy.mainID, info: [:], exists: { _ in true })
  let trial = AppCopy(bundle: app, id: AppCopy.trialID, info: [:], exists: { _ in true })
  #expect(real.keychainService == "app.fiever.mac" && trial.keychainService != real.keychainService)
  #expect(real.support.path.hasSuffix("/Library/Application Support/Fiever"))
  #expect(trial.support.path.hasSuffix("/Library/Application Support/Fiever Trial"))
  #expect(trial.log.path.hasSuffix("/Library/Logs/Fiever Trial/helper.log"))
  let environment = trial.helperEnvironment(home: "/Users/a", envFile: nil)
  #expect(environment["FIEVER_ENV_FILE"] == nil)
  for name in ["FIEVER_MEMORY_DIR", "FIEVER_HISTORY_DIR", "FIEVER_JOBS_DIR"] { #expect(environment[name]!.contains("/Fiever Trial/")) }
}

@Test func theSiteMustBeASecureAddress() {
  func site(_ text: String) -> URL? { AppCopy(bundle: app, id: nil, info: ["FieverSite": text], exists: { _ in true }).site }
  #expect(site("https://example.com")?.host() == "example.com")
  #expect(site("http://example.com") == nil)
  #expect(site("") == nil)
}

@Test func onlyApplicationsIsAGoodPlace() {
  let home = URL(filePath: "/Users/a")
  func moves(_ path: String) -> Bool { shouldMoveToApplications(URL(filePath: path), home: home) }
  #expect(!moves("/Applications/Fiever.app"))
  #expect(!moves("/Applications/Tools/Fiever.app"))
  #expect(!moves("/Users/a/Applications/Fiever.app"))
  #expect(moves("/Volumes/Fiever/Fiever.app"))
  #expect(moves("/Users/a/Downloads/Fiever.app"))
  #expect(moves("/private/var/folders/x/T/AppTranslocation/1-2/d/Fiever.app"))
}

@Test func aProblemReportSaysWhichVersion() {
  let copy = AppCopy(
    bundle: app, id: AppCopy.mainID,
    info: ["CFBundleShortVersionString": "0.1.0", "CFBundleVersion": "212", "FieverCommit": "7140ee9"], exists: { _ in true })
  let text = problemReport(copy, system: "26.2").absoluteString.removingPercentEncoding ?? ""
  #expect(text.hasPrefix("https://github.com/jaibhasin/fiever/issues/new?body="))
  #expect(text.contains("Fiever 0.1.0 (212), 7140ee9"))
  #expect(text.contains("macOS 26.2"))
}
