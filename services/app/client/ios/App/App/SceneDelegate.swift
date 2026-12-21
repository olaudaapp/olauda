import UIKit
import Capacitor
import UserNotifications

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = AppShellController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)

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
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        if AppActionsPlugin.continueActivity(userActivity) { return }
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
