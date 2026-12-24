// Keeps the API keys in the macOS Keychain, the encrypted place where macOS keeps passwords.
// All keys are stored as one item, so macOS never has to ask about them one by one.

import FieverCore
import Foundation
import Security

enum KeychainStore {
  private static var item: [String: Any] { item(service: AppCopy.current.keychainService) }

  private static func item(service: String) -> [String: Any] { [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: service,
    kSecAttrAccount as String: "api-keys",
  ] }

  static func load() -> ApiKeys {
    if let keys = read(item) { return keys }
    // Saved when the app was called Fievur: move them to the new name.
    guard !AppCopy.current.isTrial, let keys = read(item(service: OldName.keychainService)) else { return ApiKeys() }
    _ = save(keys)
    return keys
  }

  /// Whether Fiever is signed in to Gmail. The helper keeps that sign-in (helper/src/google/keychain.ts).
  /// This only looks whether it is there and never reads it, so macOS has nothing to ask.
  static var hasGmail: Bool {
    ["app.fiever.google", "app.fievur.google"].contains { service in
      let query = [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: "gmail"] as CFDictionary
      return SecItemCopyMatching(query, nil) == errSecSuccess
    }
  }

  private static func read(_ item: [String: Any]) -> ApiKeys? {
    var query = item
    query[kSecReturnData as String] = true
    var found: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data
    else { return nil }
    return try? JSONDecoder().decode(ApiKeys.self, from: data)
  }

  /// Returns false if macOS refused to save.
  static func save(_ keys: ApiKeys) -> Bool {
    guard let data = try? JSONEncoder().encode(keys) else { return false }
    let change = [kSecValueData as String: data]
    let status = SecItemUpdate(item as CFDictionary, change as CFDictionary)
    guard status == errSecItemNotFound else { return status == errSecSuccess }
    return SecItemAdd(item.merging(change) { $1 } as CFDictionary, nil) == errSecSuccess
  }
}
