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

    private var directory: URL? {
        guard let id = Bundle.main.bundleIdentifier else { return nil }
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.\(id).share")?
            .appendingPathComponent("Library/Caches/Widgets")
    }

    @objc func configure(_ call: CAPPluginCall) {
        guard let directory, let scope = call.getString("scope") else {
            call.reject("Missing widget container or scope")
            return
        }
        Self.queue.async {
            let manager = FileManager.default
            let owner = directory.appendingPathComponent("owner")
            do {
                if (try? String(contentsOf: owner, encoding: .utf8)) != scope {
                    if manager.fileExists(atPath: directory.path) {
                        try manager.removeItem(at: directory)
                        WidgetCenter.shared.reloadAllTimelines()
                    }
                    if !scope.isEmpty {
                        try manager.createDirectory(at: directory, withIntermediateDirectories: true)
                        try Data(scope.utf8).write(to: owner, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
                    }
                }
            } catch {
                call.reject("Cannot prepare widget storage")
                return
            }
            WidgetCenter.shared.getCurrentConfigurations { result in
                guard case .success(let configurations) = result else {
                    call.reject("Cannot read widget configurations")
                    return
                }
                let installed = Set(configurations.map(\.kind))
                call.resolve(["kinds": Self.kinds.filter { installed.contains($0) }])
            }
        }
    }

    @objc func update(_ call: CAPPluginCall) {
        guard let directory, let scope = call.getString("scope"), !scope.isEmpty,
              let kind = call.getString("kind"), Self.kinds.contains(kind),
              let timeline = call.getString("timeline") else {
            call.reject("Missing widget timeline")
            return
        }
        Self.queue.async {
            let owner = directory.appendingPathComponent("owner")
            let file = directory.appendingPathComponent(kind)
            let data = Data(timeline.utf8)
            do {
                if try String(contentsOf: owner, encoding: .utf8) == scope,
                   (try? Data(contentsOf: file)) != data {
                    // WidgetKit can request tomorrow’s timeline while the device is locked.
                    try data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
                    WidgetCenter.shared.reloadTimelines(ofKind: kind)
                }
                call.resolve()
            } catch {
                call.reject("Cannot save widget timeline")
            }
        }
    }
}
