// Facts about this copy of Fiever: where its helper is, and where its files and keys belong.
//
//                    built with scripts/make-app.sh        downloaded (packaging/make-dmg.sh)
//   Node             the one on this Mac (Info.plist)      carried in Contents/Helpers/node
//   helper           Resources/helper/src/main.ts          Resources/helper/main.mjs, one file
//   keys             Keychain, or the project's .env       Keychain only
//
// A download without Apple's Developer ID is a trial copy, "Fiever Trial". macOS ties permissions and
// Keychain items to an app's ID and signature, so two differently signed apps with one ID would keep
// taking them from each other. With an ID, a folder and keys of its own, a trial copy leaves the real
// app alone.

import Foundation

public struct AppCopy: Equatable, Sendable {
  public static let mainID = "app.fiever.mac"
  public static let trialID = "app.fiever.mac.trial"

  /// The running app. `swift run` and tests have no app bundle, and count as the real app.
  public static let current = AppCopy(
    bundle: Bundle.main.bundleURL, id: Bundle.main.bundleIdentifier, info: Bundle.main.infoDictionary ?? [:])

  public let isTrial: Bool
  /// The Node that runs the helper. Nil if there is none.
  public let node: URL?
  public let helper: URL
  /// It carries everything it needs, so it was made to be downloaded.
  public let isDownload: Bool
  /// Such as "0.1.0 (212)". The number in brackets goes up with every change to the code.
  public let version: String
  /// The commit it was built from, for problem reports.
  public let commit: String?
  /// Where a newer version can be found, if the build was told.
  public let site: URL?

  public init(
    bundle: URL, id: String?, info: [String: Any],
    exists: (URL) -> Bool = { FileManager.default.isExecutableFile(atPath: $0.path) }
  ) {
    isTrial = id == Self.trialID
    let resources = bundle.appending(path: "Contents/Resources")
    let ownNode = bundle.appending(path: "Contents/Helpers/node")
    isDownload = exists(ownNode)
    node = isDownload ? ownNode : (info["FieverNodePath"] as? String).map { URL(filePath: $0) }
    helper = resources.appending(path: isDownload ? "helper/main.mjs" : "helper/src/main.ts")
    let number = info["CFBundleShortVersionString"] as? String ?? "?"
    version = "\(number) (\(info["CFBundleVersion"] as? String ?? "?"))"
    commit = info["FieverCommit"] as? String
    site = (info["FieverSite"] as? String).flatMap { URL(string: $0) }.flatMap { $0.scheme == "https" ? $0 : nil }
  }

  /// "Fiever" or "Fiever Trial": the app's name, and its folder in Application Support and Logs.
  public var name: String { isTrial ? "Fiever Trial" : "Fiever" }
  public var keychainService: String { isTrial ? Self.trialID : Self.mainID }

  /// ~/Library/Application Support/Fiever: memory, conversations and subagents' work.
  public var support: URL {
    FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
      .appending(path: name, directoryHint: .isDirectory)
  }

  public var log: URL {
    FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0].appending(path: "Logs/\(name)/helper.log")
  }

  /// What the helper needs to know, and nothing else from the app's surroundings.
  public func helperEnvironment(home: String, envFile: String?) -> [String: String] {
    var environment = ["HOME": home, "PATH": "/usr/bin:/bin"]
    environment["FIEVER_ENV_FILE"] = envFile
    environment["FIEVER_MEMORY_DIR"] = support.appending(path: "memory").path
    environment["FIEVER_HISTORY_DIR"] = support.appending(path: "conversations").path
    environment["FIEVER_JOBS_DIR"] = support.appending(path: "jobs").path
    return environment
  }
}

/// Whether an app at this place should offer to move to Applications. From a disk image or a downloads
/// folder, macOS may run it from a hidden, read-only place, and it is gone once the image is ejected.
public func shouldMoveToApplications(_ app: URL, home: URL) -> Bool {
  let path = app.standardizedFileURL.path
  let good = ["/Applications/", home.appending(path: "Applications").standardizedFileURL.path + "/"]
  return !good.contains { path.hasPrefix($0) }
}

/// A new GitHub issue with the facts that help to find a problem. Nothing is sent: the user reads it,
/// adds to it and posts it, or doesn't.
public func problemReport(_ copy: AppCopy, system: String) -> URL {
  let body = """
    What happened, and what did you expect?


    ---
    \(copy.name) \(copy.version)\(copy.commit.map { ", \($0)" } ?? "")
    macOS \(system)

    Finder just showed you helper.log. Drag it in here if you like: it holds times and error codes, not \
    your words or keys. Everyone can read what you post here.
    """
  var page = URLComponents(string: "https://github.com/jaibhasin/fiever/issues/new")!
  page.queryItems = [URLQueryItem(name: "body", value: body)]
  return page.url!
}
