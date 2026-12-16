import Capacitor
import UIKit

/// Lets the web view's own swipe from the screen's edge step back through the
/// page's history (src/shell/composables/useNativeSwipeBack.ts). WebKit moves
/// the page aside over a snapshot of the one before it; the tab bar and the
/// page's actions, laid over the web view, stay where they are. The web app
/// turns it on wherever the page shows a back button, as a navigation stack's
/// swipe works. The swipe is told to the page as it begins and ends (`swipe`),
/// so the page does not animate the step a second time.
@objc(SwipeBackPlugin)
public class SwipeBackPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SwipeBackPlugin"
    public let jsName = "SwipeBack"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setEnabled", returnType: CAPPluginReturnNone)
    ]

    /// The swipe's recognizers already followed.
    private var followedRecognizers = Set<ObjectIdentifier>()
    private var isSwiping = false

    @objc func setEnabled(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async {
            guard let webView = self.bridge?.webView else { return }
            webView.allowsBackForwardNavigationGestures = enabled
            if enabled { self.followSwipe(of: webView) }
        }
    }

    /// WebKit puts the recognizers of its swipe on the web view itself once
    /// the swipe is allowed; the page's own scrolling and touches are handled
    /// by views inside it.
    private func followSwipe(of webView: UIView) {
        for recognizer in webView.gestureRecognizers ?? [] where recognizer is UIPanGestureRecognizer {
            guard followedRecognizers.insert(ObjectIdentifier(recognizer)).inserted else { continue }
            recognizer.addTarget(self, action: #selector(swipeChanged(_:)))
        }
    }

    @objc private func swipeChanged(_ recognizer: UIGestureRecognizer) {
        switch recognizer.state {
        case .began where !isSwiping:
            isSwiping = true
            notifyListeners("swipe", data: ["phase": "began"])
        case .ended, .cancelled, .failed:
            guard isSwiping else { return }
            isSwiping = false
            notifyListeners("swipe", data: ["phase": "ended"])
        default:
            break
        }
    }
}
