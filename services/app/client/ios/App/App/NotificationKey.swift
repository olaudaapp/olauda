import CryptoKit
import Foundation
import Security

/// The key the API encrypts this device's notifications to, with the secret
/// the two share, as Web Push does (RFC 8291). The private key stays in the
/// Keychain, in a group only the app and its notification service extension
/// belong to, and never leaves the device: the app hands the API the public
/// half (PushNotificationsPlugin.swift), the extension decrypts with it
/// (NotificationService.swift). Signing out deletes it, so notifications
/// still on their way can no longer be read.
///
/// Part of both targets; it may use nothing the extension lacks.
struct NotificationKey {
    /// Where a decrypted notification keeps what it opens when tapped.
    static let targetKey = "target"

    private static let privateKeyLength = 32
    private static let authSecretLength = 16
    private static let tagLength = 16
    /// Salt, record size and the length of the sender's key (RFC 8188).
    private static let headerLength = 21
    /// Ends the last record before its padding.
    private static let lastRecordDelimiter: UInt8 = 2

    let privateKey: P256.KeyAgreement.PrivateKey
    let authSecret: Data

    /// Uncompressed, as RFC 8291 sends it.
    var publicKey: Data { privateKey.publicKey.x963Representation }

    enum Failure: Error {
        case randomness
        case keychain(OSStatus)
        case malformed
    }

    static func stored() -> NotificationKey? {
        var query = item
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne

        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data,
              data.count == privateKeyLength + authSecretLength,
              let privateKey = try? P256.KeyAgreement.PrivateKey(rawRepresentation: data.prefix(privateKeyLength))
        else { return nil }

        return NotificationKey(privateKey: privateKey, authSecret: Data(data.suffix(authSecretLength)))
    }

    /// The stored key, or a new one, stored before it is returned.
    static func storedOrNew() throws -> NotificationKey {
        if let key = stored() { return key }

        var authSecret = Data(count: authSecretLength)
        let random = authSecret.withUnsafeMutableBytes { bytes in
            SecRandomCopyBytes(kSecRandomDefault, authSecretLength, bytes.baseAddress!)
        }
        guard random == errSecSuccess else { throw Failure.randomness }
        let key = NotificationKey(privateKey: P256.KeyAgreement.PrivateKey(), authSecret: authSecret)

        var attributes = item
        attributes[kSecValueData as String] = key.privateKey.rawRepresentation + key.authSecret
        // Notifications arrive while the device is locked; the key is neither
        // synced nor backed up, so it never leaves the device.
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemDelete(item as CFDictionary)
        let status = SecItemAdd(attributes as CFDictionary, nil)
        guard status == errSecSuccess else { throw Failure.keychain(status) }
        return key
    }

    static func delete() {
        SecItemDelete(item as CFDictionary)
    }

    /// The Keychain item, in the group the app and the extension share
    /// (`NotificationKeychainGroup` in both Info.plists). A build signed
    /// without the group keeps the key to the app alone.
    private static var item: [String: Any] {
        var item: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "notification-key",
            kSecAttrAccount as String: "device",
        ]
        if let group = Bundle.main.object(forInfoDictionaryKey: "NotificationKeychainGroup") as? String,
           !group.isEmpty, !group.hasPrefix("$(") {
            item[kSecAttrAccessGroup as String] = group
        }
        return item
    }

    /// Decrypts a notification the API encrypted for this key: one
    /// `aes128gcm` record (RFC 8188) keyed as RFC 8291 describes.
    func open(_ message: Data) throws -> Data {
        let bytes = [UInt8](message)
        let length = Self.headerLength
        guard bytes.count > length else { throw Failure.malformed }

        let salt = Data(bytes[0 ..< 16])
        let recordSize = bytes[16 ..< 20].reduce(0) { $0 << 8 | Int($1) }
        let ciphertextStart = length + Int(bytes[20])
        guard bytes.count >= ciphertextStart + Self.tagLength,
              bytes.count - ciphertextStart <= recordSize
        else { throw Failure.malformed }

        let sender = try P256.KeyAgreement.PublicKey(x963Representation: Data(bytes[length ..< ciphertextStart]))
        let sharedSecret = try privateKey.sharedSecretFromKeyAgreement(with: sender)

        let keyInfo = Data("WebPush: info".utf8) + [0] + publicKey + sender.x963Representation
        let inputKey = sharedSecret.hkdfDerivedSymmetricKey(
            using: SHA256.self, salt: authSecret, sharedInfo: keyInfo, outputByteCount: 32
        )
        let contentKey = HKDF<SHA256>.deriveKey(
            inputKeyMaterial: inputKey, salt: salt,
            info: Data("Content-Encoding: aes128gcm".utf8) + [0], outputByteCount: 16
        )
        let nonce = HKDF<SHA256>.deriveKey(
            inputKeyMaterial: inputKey, salt: salt,
            info: Data("Content-Encoding: nonce".utf8) + [0], outputByteCount: 12
        )

        let tagStart = bytes.count - Self.tagLength
        let sealed = try AES.GCM.SealedBox(
            nonce: AES.GCM.Nonce(data: nonce.withUnsafeBytes { Data($0) }),
            ciphertext: Data(bytes[ciphertextStart ..< tagStart]),
            tag: Data(bytes[tagStart...])
        )
        let record = try AES.GCM.open(sealed, using: contentKey)

        // What follows the delimiter is padding.
        guard let delimiter = record.lastIndex(where: { $0 != 0 }),
              record[delimiter] == Self.lastRecordDelimiter
        else { throw Failure.malformed }
        return Data(record[record.startIndex ..< delimiter])
    }
}

extension Data {
    /// Unpadded base64url, as the API reads and writes it.
    init?(base64URLEncoded text: String) {
        var base64 = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        base64 += String(repeating: "=", count: (4 - base64.count % 4) % 4)
        self.init(base64Encoded: base64)
    }

    var base64URLEncoded: String {
        base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
