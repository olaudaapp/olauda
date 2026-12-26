import Capacitor
import UIKit

/// The web app's hold on the page's actions beside the tab bar
/// (NativePageActionsView): which actions show, where and whether. Taps come
/// back as `select`, with where the button is in the web view, so a menu the
/// action opens comes from it, and so do the items picked from a menu the
/// button opens itself. Whether they stand beside the page, in the bar's row
/// or above a bar at the screen's side, comes back as `placement`, so the web keeps no room above the bar for them
/// (src/shell/utils/nativePageActions.ts).
/// Only with Liquid Glass, from iOS 26 on: before that, the web app shows its
/// own.
@objc(PageActionsPlugin)
public class PageActionsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PageActionsPlugin"
    public let jsName = "PageActions"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setActions", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "setHidden", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "getPlacement", returnType: CAPPluginReturnPromise)
    ]

    /// Set before the plugin is registered (AppViewController).
    weak var tabs: NativeTabsController?

    private static var hasGlass: Bool {
        if #available(iOS 26.0, *) { return true }
        return false
    }

    override public func load() {
        let onSelect = { [weak self] (id: String, button: UIView) in
            guard let self, let webView = self.bridge?.webView else { return }
            let frame = button.convert(button.bounds, to: webView)
            self.notifyListeners("select", data: [
                "id": id,
                "anchor": [
                    "x": Double(frame.minX),
                    "y": Double(frame.minY),
                    "width": Double(frame.width),
                    "height": Double(frame.height)
                ]
            ])
        }
        tabs?.pageActionRows.forEach { $0.onSelect = onSelect }
        tabs?.onPageActionsBesideBarChange = { [weak self] besideBar in
            self?.notifyListeners("placement", data: ["besideBar": besideBar])
        }
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": Self.hasGlass])
    }

    @objc func setActions(_ call: CAPPluginCall) {
        guard Self.hasGlass else { return }
        let actions = (call.getArray("actions", JSObject.self) ?? []).compactMap(Self.action)
        let aboveBar = call.getBool("aboveBar") ?? true
        DispatchQueue.main.async {
            self.tabs?.showPageActions(actions, aboveBar: aboveBar)
        }
    }

    @objc func setHidden(_ call: CAPPluginCall) {
        guard Self.hasGlass else { return }
        let hidden = call.getBool("hidden") ?? true
        let animated = call.getBool("animated") ?? true
        DispatchQueue.main.async {
            self.tabs?.setPageActionsHidden(hidden, animated: animated)
        }
    }

    @objc func getPlacement(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["besideBar": self.tabs?.arePageActionsBesideBar ?? false])
        }
    }

    private static func action(_ object: JSObject) -> NativePageAction? {
        guard let id = object["id"] as? String, let label = object["label"] as? String else {
            return nil
        }
        return NativePageAction(
            id: id,
            label: label,
            title: object["title"] as? String,
            symbol: object["symbol"] as? String,
            compactSymbol: object["compactSymbol"] as? String,
            highlighted: object["highlighted"] as? Bool ?? false,
            disabled: object["disabled"] as? Bool ?? false,
            trailing: object["trailing"] as? Bool ?? false,
            menu: object["menu"] as? JSArray
        )
    }
}
