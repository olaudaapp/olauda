import Capacitor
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
    private var pending: CAPPluginCall?
    private var lastToken: String?

    public override func load() {
        Self.current = self
        bridge?.notificationRouter.pushNotificationHandler = self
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
        PushKey.clear()
        call.resolve()
    }

    public func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    public func didReceive(response: UNNotificationResponse) {}
}
