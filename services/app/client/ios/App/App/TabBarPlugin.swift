import Capacitor
import UIKit

/// The web app's hold on the system's tab bar (NativeTabsController): which
/// tabs it shows, which one is selected and whether it is on screen. Taps come
/// back as `select` and `reselect`, where the bar stands as `place`
/// (src/shell/utils/nativeTabBar.ts).
@objc(TabBarPlugin)
public class TabBarPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TabBarPlugin"
    public let jsName = "TabBar"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setTabs", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "select", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "setHidden", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "getPlace", returnType: CAPPluginReturnPromise)
    ]

    /// Set before the plugin is registered (AppViewController).
    weak var tabs: NativeTabsController?

    override public func load() {
        tabs?.onSelect = { [weak self] id in
            self?.notifyListeners("select", data: ["id": id])
        }
        tabs?.onReselect = { [weak self] id in
            self?.notifyListeners("reselect", data: ["id": id])
        }
        tabs?.onBarPlaceChange = { [weak self] place in
            self?.notifyListeners("place", data: Self.data(of: place))
        }
    }

    @objc func setTabs(_ call: CAPPluginCall) {
        let tabs = (call.getArray("tabs", JSObject.self) ?? []).compactMap(Self.tab)
        let selected = call.getString("selected")
        DispatchQueue.main.async {
            self.tabs?.showTabs(tabs, selected: selected)
        }
    }

    @objc func select(_ call: CAPPluginCall) {
        let id = call.getString("id")
        DispatchQueue.main.async {
            self.tabs?.selectTab(id)
        }
    }

    @objc func setHidden(_ call: CAPPluginCall) {
        let hidden = call.getBool("hidden") ?? true
        let animated = call.getBool("animated") ?? true
        DispatchQueue.main.async {
            self.tabs?.setBarHidden(hidden, animated: animated)
        }
    }

    /// Where the bar last was on screen, without a size before it ever was.
    @objc func getPlace(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(Self.data(of: self.tabs?.barPlace ?? NativeTabBarPlace()))
        }
    }

    private static func data(of place: NativeTabBarPlace) -> [String: Any] {
        [
            "edge": place.edge.rawValue,
            "height": Double(place.reach),
            "width": Double(place.width),
            "center": Double(place.center)
        ]
    }

    private static func tab(_ object: JSObject) -> NativeTab? {
        guard let id = object["id"] as? String, let title = object["title"] as? String else {
            return nil
        }
        return NativeTab(
            id: id,
            title: title,
            symbols: strings(object["symbols"]),
            selectedSymbols: strings(object["selectedSymbols"])
        )
    }

    private static func strings(_ value: JSValue?) -> [String] {
        (value as? JSArray)?.compactMap { $0 as? String } ?? []
    }
}
