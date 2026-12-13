import Foundation
import Security

// The service extension has access only to this key, never the app's session.
enum PushKey {
    private static var query: [String: Any]? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "PushKeyGroup") as? String else {
            return nil
        }
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccessGroup as String: group,
            kSecAttrService as String: "olauda.push.v1",
            kSecAttrAccount as String: "key"
        ]
    }

    static func install(_ data: Data) -> Bool {
        guard var item = query else { return false }
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        let status = SecItemUpdate(item as CFDictionary, attributes as CFDictionary)
        if status != errSecItemNotFound { return status == errSecSuccess }
        item.merge(attributes) { _, value in value }
        return SecItemAdd(item as CFDictionary, nil) == errSecSuccess
    }

    static func read() -> Data? {
        guard var item = query else { return nil }
        item[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(item as CFDictionary, &result) == errSecSuccess else { return nil }
        return result as? Data
    }

    static func clear() {
        if let item = query { SecItemDelete(item as CFDictionary) }
    }
}
