import Capacitor
import UIKit

/// Lets the web view's own swipe from the screen's edge step back through the
/// page's history (src/shell/composables/useNativeSwipeBack.ts). WebKit moves
/// the page aside over a snapshot of the one before it; the tab bar and the
/// page's actions, laid over the web view, stay where they are. The web app
/// turns it on wherever the page shows a back button, as a navigation stack's
/// swipe works. Every step through history the web app does not take itself
/// is the swipe's, so the page does not slide a second time.
@objc(SwipeBackPlugin)
public class SwipeBackPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SwipeBackPlugin"
    public let jsName = "SwipeBack"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setEnabled", returnType: CAPPluginReturnNone)
    ]

    @objc func setEnabled(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async {
            self.bridge?.webView?.allowsBackForwardNavigationGestures = enabled
        }
    }
}
