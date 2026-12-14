import CryptoKit
import UserNotifications

final class NotificationService: UNNotificationServiceExtension {
    private struct Alert: Decodable {
        let title: String
        let body: String
        let target: [String: String]?
    }

    override func didReceive(_ request: UNNotificationRequest,
                             withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        guard let key = PushKey.read(),
              let encoded = request.content.userInfo["sealed"] as? String,
              let data = Data(base64Encoded: encoded),
              let box = try? AES.GCM.SealedBox(combined: data),
              let plaintext = try? AES.GCM.open(box, using: SymmetricKey(data: key)),
              let alert = try? JSONDecoder().decode(Alert.self, from: plaintext),
              let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
            contentHandler(request.content)
            return
        }
        content.title = alert.title
        content.body = alert.body
        // Where a tap leads (EncryptedPushPlugin.openTarget); the ciphertext is dropped.
        content.userInfo = [:]
        if let target = alert.target {
            content.userInfo["target"] = target
        }
        contentHandler(content)
    }
}
