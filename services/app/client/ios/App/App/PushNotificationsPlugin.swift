import Capacitor
import UIKit
import UserNotifications

/// Registers the app for push notifications and opens what a tapped one is
/// about (src/modules/notifications/utils/pushDevice.ts). Every notification
/// arrives encrypted for this device; the notification service extension
/// decrypts it before iOS shows it (NotificationService.swift), with the key
/// this plugin makes (NotificationKey.swift).
@objc(PushNotificationsPlugin)
public class PushNotificationsPlugin: CAPPlugin, CAPBridgedPlugin, NotificationHandlerProtocol {
    public let identifier = "PushNotificationsPlugin"
    public let jsName = "PushNotifications"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "checkPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "register", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unregister", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise)
    ]

    /// Calls waiting for the device token, which the app delegate passes on.
    /// Touched on the main thread only.
    private var pendingRegistrations: [CAPPluginCall] = []

    override public func load() {
        bridge?.notificationRouter.pushNotificationHandler = self
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(didRegister(_:)),
            name: .capacitorDidRegisterForRemoteNotifications,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(didFailToRegister(_:)),
            name: .capacitorDidFailToRegisterForRemoteNotifications,
            object: nil
        )
    }

    @objc func checkPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            call.resolve(["permission": Self.permission(of: settings.authorizationStatus)])
        }
    }

    @objc func requestPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, error in
            if let error {
                call.reject(error.localizedDescription)
                return
            }
            self.checkPermission(call)
        }
    }

    @objc func register(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.pendingRegistrations.append(call)
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    @objc func unregister(_ call: CAPPluginCall) {
        NotificationKey.delete()
        // They may show what the account that signed out was told.
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        call.resolve()
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let address: String
            if #available(iOS 16.0, *) {
                address = UIApplication.openNotificationSettingsURLString
            } else {
                address = UIApplication.openSettingsURLString
            }
            guard let url = URL(string: address) else {
                call.reject("The settings cannot be opened")
                return
            }
            UIApplication.shared.open(url) { _ in call.resolve() }
        }
    }

    @objc private func didRegister(_ notification: Notification) {
        guard let token = notification.object as? Data else { return }
        let calls = pendingRegistrations
        pendingRegistrations = []

        do {
            let key = try NotificationKey.storedOrNew()
            let registration: [String: Any] = [
                "service": Self.apnsService,
                "token": token.map { String(format: "%02x", $0) }.joined(),
                "publicKey": key.publicKey.base64URLEncoded,
                "authSecret": key.authSecret.base64URLEncoded
            ]
            calls.forEach { $0.resolve(registration) }
        } catch {
            calls.forEach { $0.reject("The notification key could not be stored") }
        }
    }

    @objc private func didFailToRegister(_ notification: Notification) {
        let calls = pendingRegistrations
        pendingRegistrations = []
        let reason = (notification.object as? Error)?.localizedDescription ?? "The app could not register"
        calls.forEach { $0.reject(reason) }
    }

    // MARK: NotificationHandlerProtocol

    /// Shown while the app is open as well; the extension already replaced
    /// the placeholder with what the notification says.
    public func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    public func didReceive(response: UNNotificationResponse) {
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier,
              let target = response.notification.request.content.userInfo[NotificationKey.targetKey]
              as? [AnyHashable: Any]
        else { return }

        // Kept until the web app listens, as when the tap launched the app.
        notifyListeners(
            "notificationOpened",
            data: ["target": JSTypes.coerceDictionaryToJSObject(target) ?? [:]],
            retainUntilConsumed: true
        )
    }

    private static func permission(of status: UNAuthorizationStatus) -> String {
        switch status {
        case .authorized, .provisional, .ephemeral:
            return "granted"
        case .denied:
            return "denied"
        case .notDetermined:
            return "prompt"
        @unknown default:
            return "prompt"
        }
    }

    /// Which of Apple's push services issued the token: a build signed for
    /// development gets the sandbox's. Builds from TestFlight and the App
    /// Store carry no provisioning profile and use production; a development
    /// build names its environment in its profile's entitlements.
    private static let apnsService: String = {
        #if targetEnvironment(simulator)
        return "apns-sandbox"
        #else
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let profile = try? Data(contentsOf: url),
              let start = profile.range(of: Data("<?xml".utf8)),
              let end = profile.range(of: Data("</plist>".utf8)),
              let plist = try? PropertyListSerialization.propertyList(
                  from: profile[start.lowerBound ..< end.upperBound], format: nil
              ) as? [String: Any],
              let entitlements = plist["Entitlements"] as? [String: Any],
              entitlements["aps-environment"] as? String == "development"
        else { return "apns" }
        return "apns-sandbox"
        #endif
    }()
}
