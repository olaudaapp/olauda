import UIKit
import Capacitor
import UserNotifications

/// Capacitor's template starts from a SwiftUI `App` instead. This app's root is
/// a UIKit controller of its own, and what launched it (a notification, a quick
/// action, a Spotlight result) only reaches the scene.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = AppShellController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        openWidgets(connectionOptions.urlContexts)

        if let response = connectionOptions.notificationResponse {
            EncryptedPushPlugin.launched(by: response)
        }
        if let shortcutItem = connectionOptions.shortcutItem {
            AppActionsPlugin.perform(shortcutItem)
        }
        for userActivity in connectionOptions.userActivities {
            AppActionsPlugin.continueActivity(userActivity)
        }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(AppActionsPlugin.perform(shortcutItem))
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        AppActionsPlugin.receiveShares()
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        openWidgets(URLContexts)
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    private func openWidgets(_ contexts: Set<UIOpenURLContext>) {
        for context in contexts {
            let url = context.url
            guard url.scheme == Bundle.main.bundleIdentifier, url.host == "widget",
                  let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { continue }
            let path = components.percentEncodedPath
            let groupId = components.queryItems?.first { $0.name == "group" }?.value
            switch path {
            case "/new-task": AppActionsPlugin.perform(.newTask, groupId: groupId)
            case "/scan-documents": AppActionsPlugin.perform(.scanDocuments, groupId: groupId)
            case "/new-note": AppActionsPlugin.perform(.newNote, groupId: groupId)
            default:
                guard path.hasPrefix("/groups/") else { continue }
                AppActionsPlugin.open(path + (components.percentEncodedQuery.map { "?" + $0 } ?? ""))
            }
        }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        if AppActionsPlugin.continueActivity(userActivity) { return }
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
