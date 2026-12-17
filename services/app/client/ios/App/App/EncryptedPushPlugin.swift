import Capacitor
import Intents
import Security
import UIKit
import UserNotifications

@objc(EncryptedPushPlugin)
public class EncryptedPushPlugin: CAPPlugin, CAPBridgedPlugin, NotificationHandlerProtocol {
    public let identifier = "EncryptedPushPlugin"
    public let jsName = "EncryptedPush"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "token", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "install", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise)
    ]

    static weak var current: EncryptedPushPlugin?
    /// A tap that launched the app before this plugin loaded.
    private static var launchResponse: UNNotificationResponse?
    private var pending: CAPPluginCall?
    private var lastToken: String?
    private var lastOpened: String?

    public override func load() {
        Self.current = self
        bridge?.notificationRouter.pushNotificationHandler = self
        if let response = Self.launchResponse {
            Self.launchResponse = nil
            openTarget(of: response)
        }
    }

    /// A cold start hands the tap to the scene, which may connect before the
    /// notification center's delegate exists.
    static func launched(by response: UNNotificationResponse) {
        if let plugin = current {
            plugin.openTarget(of: response)
        } else {
            launchResponse = response
        }
    }

    @objc func token(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, error in
            DispatchQueue.main.async {
                if error != nil {
                    call.reject("Cannot request notification authorization")
                } else if granted {
                    self.pending?.reject("Registration superseded")
                    self.pending = call
                    UIApplication.shared.registerForRemoteNotifications()
                    DispatchQueue.main.asyncAfter(deadline: .now() + 15) {
                        if self.pending === call { self.finish(nil) }
                    }
                } else {
                    call.resolve(["token": NSNull()])
                }
            }
        }
    }

    func finish(_ data: Data?) {
        let call = pending
        pending = nil
        guard let data = data else {
            call?.reject("APNs registration failed")
            return
        }
        let value = data.map { String(format: "%02x", $0) }.joined()
        if call == nil && value != lastToken {
            notifyListeners("tokenChanged", data: [:])
        }
        lastToken = value
        call?.resolve(["token": value])
    }

    @objc func install(_ call: CAPPluginCall) {
        guard let value = call.getString("key"), let key = Data(base64Encoded: value),
              key.count == 32, PushKey.install(key) else {
            call.reject("Cannot install notification key")
            return
        }
        call.resolve()
    }

    @objc func clear(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        // The groups a notification named (NotificationService.fromGroup) leave with the account.
        INInteraction.deleteAll()
        PushKey.clear()
        call.resolve()
    }

    public func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    public func didReceive(response: UNNotificationResponse) {
        openTarget(of: response)
    }

    /// Retained until the web app listens, which on a cold start comes later.
    /// Both the scene and the delegate may report the same launching tap.
    private func openTarget(of response: UNNotificationResponse) {
        let request = response.notification.request
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier,
              request.identifier != lastOpened,
              let target = request.content.userInfo["target"] as? [String: String] else {
            return
        }
        lastOpened = request.identifier
        notifyListeners("opened", data: target, retainUntilConsumed: true)
    }
}
