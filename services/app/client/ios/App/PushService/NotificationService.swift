import CryptoKit
import Intents
import UIKit
import UserNotifications
import WidgetKit

final class NotificationService: UNNotificationServiceExtension {
    private struct Alert: Decodable {
        /// What the text says from a day on (`push::lesson_change::Wording`).
        struct Wording: Decodable {
            let from: String
            let body: String
        }

        let title: String
        let body: String
        let later: [Wording]?
        let target: [String: String]?
        /// The group's picture (`push::delivery::Alert`); without one, its initial.
        let image: String?

        /// A phone that was off gets a notification days after it was sent, and
        /// what was "tomorrow" then is "today" now. The ISO dates sort as text.
        var bodyToday: String {
            let today = ISO8601DateFormatter.string(from: Date(), timeZone: .current, formatOptions: .withFullDate)
            return later?.last(where: { $0.from <= today })?.body ?? body
        }
    }

    private var contentHandler: ((UNNotificationContent) -> Void)?
    /// What shows when the time runs out.
    private var fallback = UNNotificationContent()
    private var work: Task<Void, Never>?
    /// The time runs out on a thread of its own.
    private let lock = NSLock()

    override func didReceive(_ request: UNNotificationRequest,
                             withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        self.contentHandler = contentHandler
        fallback = request.content
        work = Task { deliver(await content(for: request)) }
    }

    /// After 30 seconds at most. Neither a phone that stays locked nor a slow
    /// picture may cost the notification what is known by then.
    override func serviceExtensionTimeWillExpire() {
        deliver(lock.withLock { fallback })
        work?.cancel()
    }

    private func deliver(_ content: UNNotificationContent) {
        let contentHandler = lock.withLock {
            defer { self.contentHandler = nil }
            return self.contentHandler
        }
        contentHandler?(content)
    }

    private func content(for request: UNNotificationRequest) async -> UNNotificationContent {
        guard let key = await PushKey.read(),
              let encoded = request.content.userInfo["sealed"] as? String,
              let data = Data(base64Encoded: encoded),
              let box = try? AES.GCM.SealedBox(combined: data),
              let plaintext = try? AES.GCM.open(box, using: SymmetricKey(data: key)),
              let alert = try? JSONDecoder().decode(Alert.self, from: plaintext),
              let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
            return request.content
        }
        content.title = alert.title
        content.body = alert.bodyToday
        // Where a tap leads (EncryptedPushPlugin.openTarget); the ciphertext is dropped.
        content.userInfo = [:]
        if let target = alert.target {
            content.userInfo["target"] = target
            // The lesson that changed is on a widget as well (SchoolWidgetKind.schedule).
            if target["view"] == "schedule" { WidgetCenter.shared.reloadTimelines(ofKind: "schedule") }
        }
        // Platform announcements come from Olauda itself and keep its icon.
        guard let group = alert.target?["group"] else { return content }
        lock.withLock { fallback = content }
        let picture = await GroupPicture.load(alert.image.flatMap { URL(string: $0) }, name: alert.title)
        return await Self.fromGroup(content, group: group, picture: picture)
    }

    /// A communication notification shows the sender's picture in place of the
    /// app icon, which becomes a badge on it. The group is the sender.
    private static func fromGroup(_ content: UNNotificationContent, group: String,
                                  picture: Data) async -> UNNotificationContent {
        let sender = INPerson(
            personHandle: INPersonHandle(value: group, type: .unknown),
            nameComponents: nil,
            displayName: content.title,
            image: INImage(imageData: picture),
            contactIdentifier: nil,
            customIdentifier: group
        )
        let intent = INSendMessageIntent(
            recipients: nil,
            outgoingMessageType: .outgoingMessageText,
            content: content.body,
            speakableGroupName: nil,
            conversationIdentifier: group,
            serviceName: nil,
            sender: sender,
            attachments: nil
        )
        let interaction = INInteraction(intent: intent, response: nil)
        interaction.direction = .incoming
        try? await interaction.donate()
        return (try? content.updating(from: intent)) ?? content
    }
}

/// The group's picture as the app shows it (BaseAvatar.vue): the uploaded one,
/// or its initial on a colour picked by its name (common/utils/avatarColor.ts).
private enum GroupPicture {
    private static let colors: [UInt32] = [
        0xAA47BD, 0x7B1FA2, 0x77919D, 0x455A65, 0xEC417A,
        0xC1175C, 0x0388D2, 0x0098A7, 0xEF6C00, 0xF6511E
    ]
    private static let fallbackColor: UInt32 = 0x777777
    private static let size: CGFloat = 256

    static func load(_ url: URL?, name: String) async -> Data {
        if let url, let picture = await download(url) { return picture }
        return initial(of: name)
    }

    private static func download(_ url: URL) async -> Data? {
        let request = URLRequest(url: url, timeoutInterval: 10)
        guard let loaded = try? await URLSession.shared.data(for: request),
              (loaded.1 as? HTTPURLResponse)?.statusCode == 200,
              UIImage(data: loaded.0) != nil else { return nil }
        return loaded.0
    }

    private static func initial(of name: String) -> Data {
        let letter = name.isEmpty ? "?" : name.prefix(1).uppercased()
        let color = name.isEmpty ? fallbackColor : colors[Int(fnv1a(name.lowercased()) % UInt32(colors.count))]
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let bounds = CGRect(x: 0, y: 0, width: size, height: size)
        return UIGraphicsImageRenderer(bounds: bounds, format: format).pngData { context in
            UIColor(rgb: color).setFill()
            context.fill(bounds)
            let text = NSAttributedString(string: letter, attributes: [
                .font: UIFont.systemFont(ofSize: size * 3 / 5, weight: .bold),
                .foregroundColor: UIColor.white
            ])
            let textSize = text.size()
            text.draw(at: CGPoint(x: (size - textSize.width) / 2, y: (size - textSize.height) / 2))
        }
    }

    /// Over UTF-16 code units, as JavaScript's charCodeAt counts them.
    private static func fnv1a(_ value: String) -> UInt32 {
        value.utf16.reduce(0x811C9DC5) { hash, unit in (hash ^ UInt32(unit)) &* 0x01000193 }
    }
}

private extension UIColor {
    convenience init(rgb: UInt32) {
        self.init(red: CGFloat((rgb >> 16) & 0xFF) / 255,
                  green: CGFloat((rgb >> 8) & 0xFF) / 255,
                  blue: CGFloat(rgb & 0xFF) / 255,
                  alpha: 1)
    }
}
