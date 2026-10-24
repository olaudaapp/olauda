import Foundation
import UserNotifications

/// Decrypts every notification before iOS shows it. The API sends only
/// ciphertext with a placeholder (services/app/server/src/push/apns.rs);
/// what the notification says is readable with this device's key alone
/// (NotificationKey.swift). Should that fail, as after signing out, the
/// placeholder is shown as it came.
class NotificationService: UNNotificationServiceExtension {
    private var contentHandler: ((UNNotificationContent) -> Void)?
    private var placeholder: UNNotificationContent?

    override func didReceive(
        _ request: UNNotificationRequest,
        withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
    ) {
        self.contentHandler = contentHandler
        placeholder = request.content
        contentHandler(Self.decrypted(request.content) ?? request.content)
    }

    override func serviceExtensionTimeWillExpire() {
        if let contentHandler, let placeholder {
            contentHandler(placeholder)
        }
    }

    /// The notification as the API wrote it: its title and text, threaded by
    /// group, with what it opens when tapped.
    private static func decrypted(_ content: UNNotificationContent) -> UNNotificationContent? {
        guard let encrypted = content.userInfo["encrypted"] as? String,
              let message = Data(base64URLEncoded: encrypted),
              let key = NotificationKey.stored(),
              let plaintext = try? key.open(message),
              let payload = try? JSONSerialization.jsonObject(with: plaintext) as? [String: Any],
              let title = payload["title"] as? String,
              let body = payload["body"] as? String,
              let target = payload["target"] as? [String: Any],
              let decrypted = content.mutableCopy() as? UNMutableNotificationContent
        else { return nil }

        decrypted.title = title
        decrypted.body = body
        if let group = target["groupId"] as? String {
            decrypted.threadIdentifier = group
        }
        decrypted.userInfo = [NotificationKey.targetKey: target]
        return decrypted
    }
}
