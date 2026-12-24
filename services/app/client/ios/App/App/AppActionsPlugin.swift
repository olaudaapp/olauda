import Capacitor
import CoreSpotlight
import UIKit
import UniformTypeIdentifiers

/// What the system can ask the app to do from outside it: a quick action of
/// the Home Screen icon (Info.plist), an App Shortcut or Siri
/// (AppIntents.swift). The web app runs each (src/shell/composables/useNativeActions.ts).
enum AppAction: String {
    case newTask = "new-task"
    case newNote = "new-note"
    case scanDocuments = "scan-documents"
    case uploadFiles = "upload-files"
    case openSchedule = "open-schedule"
    case openTasks = "open-tasks"
    case openNotes = "open-notes"
}

/// Runs a button of the small quick actions widget (WidgetActionIntent).
@MainActor
func performWidgetAction(_ action: String, groupId: String?) {
    guard let action = AppAction(rawValue: action) else { return }
    AppActionsPlugin.perform(action, groupId: groupId)
}

/// Hands the web app what the system asks for from outside it: an `action`,
/// or a page to `open` for a tapped Spotlight result (SpotlightPlugin). One
/// that arrives before the web app listens, such as the one that launched the
/// app, waits for it. `pickFiles` shows the system's pickers for files the user
/// hands over without having selected anything in the page, which the web
/// view's own picker requires. `scanDocuments` opens VisionKit's document
/// camera (DocumentScanner.swift).
@objc(AppActionsPlugin)
public class AppActionsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppActionsPlugin"
    public let jsName = "AppActions"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pickFiles", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanDocuments", returnType: CAPPluginReturnPromise)
    ]

    private static weak var current: AppActionsPlugin?
    /// Events from before the plugin loaded. Only touched on the main thread.
    private static var waiting: [(event: String, data: [String: Any])] = []

    private var picker: FilePicker?
    private var scanner: DocumentScanner?

    override public func load() {
        Self.current = self
        let events = Self.waiting
        Self.waiting = []
        for (event, data) in events {
            notifyListeners(event, data: data, retainUntilConsumed: true)
        }
    }

    /// `groupId` is the group a widget is set to.
    static func perform(_ action: AppAction, groupId: String? = nil) {
        var data = ["kind": action.rawValue]
        data["groupId"] = groupId
        send("action", data)
    }

    /// Runs a quick action of the Home Screen icon; false for one this
    /// version does not know.
    @discardableResult
    static func perform(_ item: UIApplicationShortcutItem) -> Bool {
        guard let action = AppAction(rawValue: item.type) else { return false }
        perform(action)
        return true
    }

    /// Opens the page of a tapped Spotlight result; false for any other
    /// activity, which Capacitor handles.
    @discardableResult
    static func continueActivity(_ activity: NSUserActivity) -> Bool {
        guard activity.activityType == CSSearchableItemActionType,
              let path = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String
        else { return false }
        open(path)
        return true
    }

    static func open(_ path: String) {
        send("open", ["path": path])
    }

    private static func send(_ event: String, _ data: [String: Any]) {
        if let plugin = current {
            plugin.notifyListeners(event, data: data, retainUntilConsumed: true)
        } else {
            waiting.append((event, data))
        }
    }

    static func receiveShares() {
        guard let id = Bundle.main.bundleIdentifier,
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.\(id).share")
        else { return }
        DispatchQueue.global(qos: .userInitiated).async {
            let manager = FileManager.default
            let root = container.appendingPathComponent("Library/Caches/Shared")
            guard let batches = try? manager.contentsOfDirectory(at: root, includingPropertiesForKeys: nil) else { return }
            for batch in batches where batch.pathExtension == "ready" {
                let local = manager.temporaryDirectory.appendingPathComponent(batch.lastPathComponent)
                guard (try? manager.moveItem(at: batch, to: local)) != nil,
                      let folders = try? manager.contentsOfDirectory(at: local, includingPropertiesForKeys: nil)
                else { continue }
                let ordered = folders.sorted { (Int($0.lastPathComponent) ?? 0) < (Int($1.lastPathComponent) ?? 0) }
                let files: [[String: String]] = ordered.compactMap { folder in
                    guard let url = try? manager.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil).first
                    else { return nil }
                    let type = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType
                    return ["name": url.lastPathComponent, "path": url.absoluteString, "type": type ?? "application/octet-stream"]
                }
                DispatchQueue.main.async { send("share", ["files": files]) }
            }
        }
    }

    @objc func pickFiles(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController else {
                call.resolve(["files": []])
                return
            }
            let picker = FilePicker(presenter: presenter) { [weak self] files in
                self?.picker = nil
                call.resolve(["files": files.map { file in
                    ["path": file.url.absoluteString, "name": file.name, "type": file.mimeType]
                }])
            }
            self.picker = picker
            picker.start()
        }
    }

    @objc func scanDocuments(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.scanner == nil, DocumentScanner.isSupported, let presenter = self.bridge?.viewController else {
                call.reject("Scanner unavailable")
                return
            }
            let scanner = DocumentScanner(presenter: presenter) { [weak self] result in
                self?.scanner = nil
                switch result {
                case .scanned(let file):
                    call.resolve(["files": [["path": file.url.absoluteString, "name": file.name, "type": file.mimeType]]])
                case .cancelled: call.resolve(["files": []])
                case .failed: call.reject("Cannot scan document")
                }
            }
            self.scanner = scanner
            scanner.start()
        }
    }
}
