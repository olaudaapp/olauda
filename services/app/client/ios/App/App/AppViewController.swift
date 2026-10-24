import Capacitor
import UIKit

/// The app's web view, with the native code the app itself brings.
class AppViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AuthSessionPlugin())
        bridge?.registerPluginInstance(HapticsPlugin())
        bridge?.registerPluginInstance(PushNotificationsPlugin())
    }
}
