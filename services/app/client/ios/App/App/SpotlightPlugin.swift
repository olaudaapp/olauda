import Capacitor
import CoreSpotlight
import UniformTypeIdentifiers

/// Keeps the tasks and notes the web app loaded findable in Spotlight
/// (src/shell/composables/useSpotlightIndex.ts). Each item's identifier is the
/// path of its page, which a tapped result opens (AppActionsPlugin). A group's
/// items live in a domain of its own, so leaving the group or signing out
/// removes them. The index stays on the device; items not indexed again for
/// 30 days expire on their own.
@objc(SpotlightPlugin)
public class SpotlightPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SpotlightPlugin"
    public let jsName = "Spotlight"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "replace", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "removeGroups", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise)
    ]

    /// What the web app indexes per group.
    private static let kinds = ["tasks", "notes"]

    private let searchIndex = CSSearchableIndex.default()

    private static func domain(group: String, kind: String) -> String {
        "\(group).\(kind)"
    }

    /// Replaces a group's items of one kind (tasks, notes) with `items`.
    @objc func replace(_ call: CAPPluginCall) {
        guard let group = call.getString("group"), let kind = call.getString("kind") else {
            call.reject("Missing group or kind")
            return
        }
        let domain = Self.domain(group: group, kind: kind)
        let items = (call.getArray("items", JSObject.self) ?? []).compactMap { item -> CSSearchableItem? in
            guard let path = item["path"] as? String, let title = item["title"] as? String else {
                return nil
            }
            let attributes = CSSearchableItemAttributeSet(contentType: .text)
            attributes.title = title
            attributes.contentDescription = item["description"] as? String
            return CSSearchableItem(uniqueIdentifier: path, domainIdentifier: domain, attributeSet: attributes)
        }
        searchIndex.deleteSearchableItems(withDomainIdentifiers: [domain]) { _ in
            self.searchIndex.indexSearchableItems(items) { error in
                if error == nil { call.resolve() } else { call.reject("Spotlight refused the items") }
            }
        }
    }

    /// Removes every item of `groups`.
    @objc func removeGroups(_ call: CAPPluginCall) {
        let domains = (call.getArray("groups", String.self) ?? []).flatMap { group in
            Self.kinds.map { Self.domain(group: group, kind: $0) }
        }
        searchIndex.deleteSearchableItems(withDomainIdentifiers: domains) { _ in
            call.resolve()
        }
    }

    /// Removes everything, as signing out does.
    @objc func clear(_ call: CAPPluginCall) {
        searchIndex.deleteAllSearchableItems { _ in
            call.resolve()
        }
    }
}
