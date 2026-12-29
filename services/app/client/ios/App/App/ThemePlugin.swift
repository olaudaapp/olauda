import Capacitor
import UIKit

/// Shows everything native in the theme chosen in the web app
/// (src/shell/composables/useNativeTheme.ts). Set on the window, it reaches
/// the tab bar, the page's actions, menus, and whatever is presented.
///
/// It reaches the web view as well, whose `prefers-color-scheme` then reports
/// it. "system" therefore overrides nothing, or the page would no longer learn
/// of the device's appearance.
@objc(ThemePlugin)
public class ThemePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ThemePlugin"
    public let jsName = "Theme"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setMode", returnType: CAPPluginReturnNone)
    ]

    @objc func setMode(_ call: CAPPluginCall) {
        let style: UIUserInterfaceStyle
        switch call.getString("mode") {
        case "light": style = .light
        case "dark": style = .dark
        default: style = .unspecified
        }
        DispatchQueue.main.async {
            self.bridge?.viewController?.view.window?.overrideUserInterfaceStyle = style
        }
    }
}
