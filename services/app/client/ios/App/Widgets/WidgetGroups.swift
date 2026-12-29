import AppIntents
import Foundation
import Security

// Compiled into the app as well: it saves what the widgets show (WidgetsPlugin)
// and runs the actions of theirs that open it.

/// What the app shares with its widgets. A timeline belongs to one group, so
/// each widget can show another one.
enum WidgetStorage {
    struct Group: Codable {
        let id: String
        let name: String
    }

    struct Groups: Codable, Equatable {
        /// The group open last, shown until the user chooses one for a widget.
        let current: String?
        let all: [Group]

        static func == (left: Groups, right: Groups) -> Bool {
            left.current == right.current && left.all.map(\.id) == right.all.map(\.id)
                && left.all.map(\.name) == right.all.map(\.name)
        }
    }

    /// WidgetKit can request a timeline while the device is locked.
    static let protection: Data.WritingOptions = [.atomic, .completeFileProtectionUntilFirstUserAuthentication]

    static var appGroup: String? {
        let extensionGroup = Bundle.main.object(forInfoDictionaryKey: "ShareGroup") as? String
        return extensionGroup ?? Bundle.main.bundleIdentifier.map { "group.\($0).share" }
    }

    static var directory: URL? {
        guard let group = appGroup else { return nil }
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appendingPathComponent("Library/Caches/Widgets")
    }

    static var groupsFile: URL? { directory?.appendingPathComponent("groups") }

    static func timelineFile(kind: String, group: String) -> URL? {
        directory?.appendingPathComponent(kind + "-" + group)
    }

    static func groups() -> Groups? {
        guard let file = groupsFile, let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(Groups.self, from: data)
    }
}

/// What the widgets fetch their timelines with. The token opens nothing else, so
/// the app's session stays out of the extension's reach. An App Group is a
/// keychain access group as well.
struct WidgetAccess: Codable, Equatable {
    let url: URL
    let token: String
    /// The app's language, one the API has texts in.
    let language: String

    private static var query: [String: Any]? {
        guard let group = WidgetStorage.appGroup else { return nil }
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccessGroup as String: group,
            kSecAttrService as String: "olauda.widgets.v1",
            kSecAttrAccount as String: "access"
        ]
    }

    static func saved() -> WidgetAccess? {
        guard var item = query else { return nil }
        item[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(item as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return try? JSONDecoder().decode(WidgetAccess.self, from: data)
    }

    func save() -> Bool {
        guard var item = Self.query, let data = try? JSONEncoder().encode(self) else { return false }
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            // WidgetKit also asks for a timeline while the device is locked.
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        let status = SecItemUpdate(item as CFDictionary, attributes as CFDictionary)
        if status != errSecItemNotFound { return status == errSecSuccess }
        item.merge(attributes) { _, value in value }
        return SecItemAdd(item as CFDictionary, nil) == errSecSuccess
    }

    static func delete() {
        if let item = query { SecItemDelete(item as CFDictionary) }
    }
}

/// A choice in a widget's settings: one of the user's groups, or whichever was open last.
@available(iOS 17.0, *)
struct WidgetGroup: AppEntity {
    static let lastOpened = WidgetGroup(id: "last-opened", name: nil)

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Group"
    static var defaultQuery = WidgetGroupQuery()

    let id: String
    let name: String?

    /// The chosen group; nil while the widget follows the one open last.
    var chosenId: String? { id == Self.lastOpened.id ? nil : id }

    var displayRepresentation: DisplayRepresentation {
        guard let name else { return DisplayRepresentation(title: "Last Opened") }
        return DisplayRepresentation(title: "\(name)")
    }
}

@available(iOS 17.0, *)
struct WidgetGroupQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [WidgetGroup] {
        choices().filter { identifiers.contains($0.id) }
    }

    func suggestedEntities() async throws -> [WidgetGroup] {
        choices()
    }

    func defaultResult() async -> WidgetGroup? {
        .lastOpened
    }

    private func choices() -> [WidgetGroup] {
        [.lastOpened] + (WidgetStorage.groups()?.all ?? []).map { WidgetGroup(id: $0.id, name: $0.name) }
    }
}

@available(iOS 17.0, *)
struct GroupWidgetIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Group"

    @Parameter(title: "Group")
    var group: WidgetGroup?
}

@available(iOS 17.0, *)
struct ScheduleWidgetIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Schedule"

    @Parameter(title: "Group")
    var group: WidgetGroup?

    /// The small size has no room for them.
    @Parameter(title: "Quick Actions", default: true)
    var showsActions: Bool

    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .systemSmall) {
            Summary { \.$group }
        } otherwise: {
            Summary {
                \.$group
                \.$showsActions
            }
        }
    }
}

/// A small widget has one link for all of it, so its buttons run an intent.
/// The system runs one that opens the app within the app.
@available(iOS 17.0, *)
struct WidgetActionIntent: AppIntent {
    static var title: LocalizedStringResource = "Quick Actions"
    static var isDiscoverable = false
    static var openAppWhenRun = true

    @Parameter(title: "Quick Actions")
    var action: String

    @Parameter(title: "Group")
    var groupId: String?

    init() {}

    init(action: String, groupId: String?) {
        self.action = action
        self.groupId = groupId
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        performWidgetAction(action, groupId: groupId)
        return .result()
    }
}
