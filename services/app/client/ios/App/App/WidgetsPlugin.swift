import Capacitor
import WidgetKit

/// The extension receives display data only. Atomic replacement lets WidgetKit
/// read while the app is running and the cache stays out of device backups.
@objc(WidgetsPlugin)
public class WidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetsPlugin"
    public let jsName = "Widgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise)
    ]

    private static let queue = DispatchQueue(label: "com.olauda.widgets")
    private static let kinds = ["holidays", "schedule", "tasks"]

    /// Beyond the groups widgets are set to, this many are kept ready, so choosing
    /// another one in a widget's settings shows it at once.
    private static let preparedGroups = 4
    private static let protection: Data.WritingOptions = [.atomic, .completeFileProtectionUntilFirstUserAuthentication]

    @objc func configure(_ call: CAPPluginCall) {
        guard let directory = WidgetStorage.directory, let file = WidgetStorage.groupsFile,
              let account = call.getString("account") else {
            call.reject("Missing widget container or account")
            return
        }
        let all = call.getArray("groups", []).compactMap { group -> WidgetStorage.Group? in
            guard let group = group as? JSObject, let id = group["id"] as? String,
                  let name = group["name"] as? String else { return nil }
            return WidgetStorage.Group(id: id, name: name)
        }
        let groups = WidgetStorage.Groups(current: call.getString("currentGroupId"), all: all)
        Self.queue.async {
            let manager = FileManager.default
            let owner = directory.appendingPathComponent("owner")
            do {
                if (try? String(contentsOf: owner, encoding: .utf8)) != account {
                    if manager.fileExists(atPath: directory.path) {
                        try manager.removeItem(at: directory)
                        WidgetCenter.shared.reloadAllTimelines()
                    }
                    if !account.isEmpty {
                        try manager.createDirectory(at: directory, withIntermediateDirectories: true)
                        try Data(account.utf8).write(to: owner, options: Self.protection)
                    }
                }
                if !account.isEmpty, WidgetStorage.groups() != groups {
                    try Self.removeTimelines(in: directory, except: all.map(\.id))
                    try JSONEncoder().encode(groups).write(to: file, options: Self.protection)
                    WidgetCenter.shared.reloadAllTimelines()
                }
            } catch {
                call.reject("Cannot prepare widget storage")
                return
            }
            WidgetCenter.shared.getCurrentConfigurations { result in
                guard case .success(let widgets) = result else {
                    call.reject("Cannot read widget configurations")
                    return
                }
                call.resolve(["widgets": Self.timelines(for: widgets, groups: groups)])
            }
        }
    }

    /// A group the user left takes its data along.
    private static func removeTimelines(in directory: URL, except groups: [String]) throws {
        let kept = Set(kinds.flatMap { kind in groups.map { kind + "-" + $0 } } + ["owner", "groups"])
        for file in try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
        where !kept.contains(file.lastPathComponent) {
            try FileManager.default.removeItem(at: file)
        }
    }

    /// The timelines the installed widgets need, each once.
    private static func timelines(for widgets: [WidgetInfo], groups: WidgetStorage.Groups) -> [JSObject] {
        kinds.flatMap { kind -> [JSObject] in
            let installed = widgets.filter { $0.kind == kind }
            guard !installed.isEmpty else { return [] }
            let chosen = installed.compactMap(chosenGroup)
            let ready = ([groups.current].compactMap { $0 } + groups.all.map(\.id)).prefix(preparedGroups)
            return groups.all.map(\.id)
                .filter { ready.contains($0) || chosen.contains($0) }
                .map { ["kind": kind, "groupId": $0] }
        }
    }

    private static func chosenGroup(of widget: WidgetInfo) -> String? {
        guard #available(iOS 17.0, *) else { return nil }
        let group = widget.widgetConfigurationIntent(of: ScheduleWidgetIntent.self)?.group
            ?? widget.widgetConfigurationIntent(of: GroupWidgetIntent.self)?.group
        return group?.chosenId
    }

    @objc func update(_ call: CAPPluginCall) {
        guard let directory = WidgetStorage.directory,
              let account = call.getString("account"), !account.isEmpty,
              let kind = call.getString("kind"), Self.kinds.contains(kind),
              let group = call.getString("groupId"),
              let file = WidgetStorage.timelineFile(kind: kind, group: group),
              let timeline = call.getString("timeline") else {
            call.reject("Missing widget timeline")
            return
        }
        Self.queue.async {
            let owner = directory.appendingPathComponent("owner")
            let data = Data(timeline.utf8)
            do {
                if try String(contentsOf: owner, encoding: .utf8) == account,
                   WidgetStorage.groups()?.all.contains(where: { $0.id == group }) == true,
                   (try? Data(contentsOf: file)) != data {
                    // WidgetKit can request tomorrow’s timeline while the device is locked.
                    try data.write(to: file, options: Self.protection)
                    WidgetCenter.shared.reloadTimelines(ofKind: kind)
                }
                call.resolve()
            } catch {
                call.reject("Cannot save widget timeline")
            }
        }
    }
}
