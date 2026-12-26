import Capacitor
import UIKit

/// What of the screen's shape the web app lays itself out by, in points.
struct ScreenShape: Equatable {
    /// How far from the edges the screen's rounded corner is centred, where
    /// the web app's header stands in it, or 0.
    var cornerCenter: CGFloat = 0
    /// The room an iPad window's own buttons take at the start of the header.
    var windowControlsWidth: CGFloat = 0
    /// How far from the left a hinge runs down the screen, if one does.
    var hingeCenter: CGFloat?
    /// The room to keep on either side of the hinge, while it is bent.
    var hingeClearance: CGFloat = 0
}

/// Tells the web app the screen's shape (src/shell/utils/nativeScreenShape.ts).
@objc(ScreenShapePlugin)
public class ScreenShapePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScreenShapePlugin"
    public let jsName = "ScreenShape"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getShape", returnType: CAPPluginReturnPromise)
    ]

    /// Set before the plugin is registered (AppViewController).
    weak var host: AppViewController?

    override public func load() {
        host?.onScreenShapeChange = { [weak self] shape in
            self?.notifyListeners("change", data: Self.data(of: shape))
        }
    }

    @objc func getShape(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(Self.data(of: self.host?.screenShape ?? ScreenShape()))
        }
    }

    private static func data(of shape: ScreenShape) -> [String: Any] {
        var data: [String: Any] = [
            "cornerCenter": Double(shape.cornerCenter),
            "windowControlsWidth": Double(shape.windowControlsWidth),
            "hingeClearance": Double(shape.hingeClearance)
        ]
        data["hingeCenter"] = shape.hingeCenter.map { Double($0) }
        return data
    }
}
