// The app was called Fievur before it was called Fiever. This moves what the old name kept on the
// Mac to the new name, once, before anything reads it, so nothing the user saved is lost:
//
//   ~/Library/Application Support/Fievur   memory and robots' work   → .../Fiever
//   settings of app.fievur.mac             city, model, voice, ...   → app.fiever.mac
//
// The keys in the Keychain move the first time they are read (KeychainStore). Nothing is deleted
// under the old name except the folder, which is moved, not copied.

import FieverCore
import Foundation

enum OldName {
  static let bundleID = "app.fievur.mac"
  static let keychainService = "app.fievur.mac"

  static func moveOver() {
    guard !AppCopy.current.isTrial else { return }
    let support = URL.applicationSupportDirectory
    let old = support.appending(path: "Fievur")
    let new = support.appending(path: "Fiever")
    let files = FileManager.default
    if files.fileExists(atPath: old.path), !files.fileExists(atPath: new.path) {
      try? files.moveItem(at: old, to: new)
    }
    // A setting saved under the new name wins over the old one.
    let defaults = UserDefaults.standard
    if let saved = defaults.persistentDomain(forName: bundleID) {
      for (key, value) in saved where defaults.object(forKey: key) == nil {
        defaults.set(value, forKey: key)
      }
    }
  }
}
