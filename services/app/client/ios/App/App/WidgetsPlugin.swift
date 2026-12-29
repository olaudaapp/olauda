import Capacitor
import WidgetKit

/// Tells the widgets whose they are and what they fetch their timelines with
/// (WidgetAccess). What they save stays out of device backups.
@objc(WidgetsPlugin)
public class WidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetsPlugin"
    public let jsName = "Widgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise)
    ]

    private static let queue = DispatchQueue(label: "com.olauda.widgets")
    private static let kinds = ["holidays", "schedule", "tasks"]

    public override func load() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(refresh), name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    /// What the user changed in the app shows once they look at the Home Screen.
    @objc private func refresh() {
        guard WidgetAccess.saved() != nil else { return }
        Self.kinds.forEach(WidgetCenter.shared.reloadTimelines)
    }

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
                    WidgetAccess.delete()
                    if manager.fileExists(atPath: directory.path) {
                        try manager.removeItem(at: directory)
                        WidgetCenter.shared.reloadAllTimelines()
                    }
                    if !account.isEmpty {
                        try manager.createDirectory(at: directory, withIntermediateDirectories: true)
                        try Data(account.utf8).write(to: owner, options: WidgetStorage.protection)
                    }
                }
                if !account.isEmpty, WidgetStorage.groups() != groups {
                    try Self.removeTimelines(in: directory, except: all.map(\.id))
                    try JSONEncoder().encode(groups).write(to: file, options: WidgetStorage.protection)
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
                call.resolve([
                    "installed": widgets.contains { Self.kinds.contains($0.kind) },
                    "token": WidgetAccess.saved()?.token ?? NSNull()
                ])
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

    @objc func connect(_ call: CAPPluginCall) {
        guard let directory = WidgetStorage.directory,
              let account = call.getString("account"), !account.isEmpty,
              let token = call.getString("token"), let language = call.getString("language"),
              let url = call.getString("url").flatMap({ URL(string: $0) }) else {
            call.reject("Missing widget access")
            return
        }
        Self.queue.async {
            let owner = directory.appendingPathComponent("owner")
            let access = WidgetAccess(url: url, token: token, language: language)
            guard (try? String(contentsOf: owner, encoding: .utf8)) == account,
                  access != WidgetAccess.saved() else {
                call.resolve()
                return
            }
            guard access.save() else {
                call.reject("Cannot save widget access")
                return
            }
            Self.kinds.forEach(WidgetCenter.shared.reloadTimelines)
            call.resolve()
        }
    }
}
