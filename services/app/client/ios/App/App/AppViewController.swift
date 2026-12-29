import Capacitor
import UIKit
import WebKit

/// The app's web view, with the native code the app itself brings.
class AppViewController: CAPBridgeViewController {
    /// The tab bar and the page's actions over the web view
    /// (AppShellController), set before it loads.
    weak var tabs: NativeTabsController?
    /// Read by AppShellController, for the web app.
    var screenShape = ScreenShape() {
        didSet {
            if screenShape != oldValue { onScreenShapeChange?(screenShape) }
        }
    }
    var onScreenShapeChange: ((ScreenShape) -> Void)?

    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        SwipeBackWebView(frame: frame, configuration: configuration)
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AuthSessionPlugin())
        bridge?.registerPluginInstance(HapticsPlugin())
        bridge?.registerPluginInstance(EncryptedPushPlugin())
        bridge?.registerPluginInstance(MenuPlugin())
        bridge?.registerPluginInstance(SwipeBackPlugin())
        bridge?.registerPluginInstance(AppActionsPlugin())
        bridge?.registerPluginInstance(SpotlightPlugin())
        bridge?.registerPluginInstance(WidgetsPlugin())
        bridge?.registerPluginInstance(SheetPlugin())
        bridge?.registerPluginInstance(FilesPlugin())
        bridge?.registerPluginInstance(ExternalLinkPlugin())
        bridge?.registerPluginInstance(ThemePlugin())

        let screenShape = ScreenShapePlugin()
        screenShape.host = self
        bridge?.registerPluginInstance(screenShape)

        let tabBar = TabBarPlugin()
        tabBar.tabs = tabs
        bridge?.registerPluginInstance(tabBar)

        let pageActions = PageActionsPlugin()
        pageActions.tabs = tabs
        bridge?.registerPluginInstance(pageActions)
    }
}
