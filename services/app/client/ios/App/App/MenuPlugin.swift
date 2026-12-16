import Capacitor
import UIKit

/// Opens the system's menus for the web app's own (src/common/utils/nativeMenu.ts).
/// A menu opens from a button UIKit owns, so the plugin lays an invisible one
/// over the web element the menu belongs to and opens it with
/// `performPrimaryAction()`, public from iOS 17.4 on, as WebKit does for
/// `<select>`. Before that, the web app keeps its own menus.
@objc(MenuPlugin)
public class MenuPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MenuPlugin"
    public let jsName = "Menu"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dismiss", returnType: CAPPluginReturnNone)
    ]

    private var anchor: MenuAnchorButton?

    @objc func isAvailable(_ call: CAPPluginCall) {
        if #available(iOS 17.4, *) {
            call.resolve(["available": true])
        } else {
            call.resolve(["available": false])
        }
    }

    /// Resolves once the menu has closed, with the `id` of the action picked,
    /// or without one when it was dismissed.
    @objc func show(_ call: CAPPluginCall) {
        guard let frame = call.getObject("anchor").flatMap(Self.rect),
              let sections = call.getArray("sections") else {
            call.reject("A menu needs an anchor and sections")
            return
        }
        let title = call.getString("title") ?? ""

        DispatchQueue.main.async {
            guard #available(iOS 17.4, *), let webView = self.bridge?.webView else {
                call.reject("Menus need iOS 17.4")
                return
            }
            // A menu replaces the one before it.
            self.anchor?.dismiss()

            let anchor = MenuAnchorButton(frame: frame)
            anchor.onEnd = { [weak self, weak anchor] picked in
                if let anchor, self?.anchor === anchor { self?.anchor = nil }
                call.resolve(picked.map { ["picked": $0] } ?? [:])
            }
            anchor.menu = UIMenu(
                title: title,
                children: Self.elements(of: sections, anchor: anchor)
            )
            webView.addSubview(anchor)
            self.anchor = anchor
            anchor.performPrimaryAction()
        }
    }

    /// Closes the open menu, as when the web app closed it on its side.
    @objc func dismiss(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.anchor?.dismiss()
        }
    }

    // MARK: Building the menu

    /// Separate sections are separated as the web menu's dividers separate
    /// them: as inline menus.
    private static func elements(of sections: JSArray, anchor: MenuAnchorButton) -> [UIMenuElement] {
        let built = sections.compactMap { section in
            (section as? JSArray)?.compactMap { node in
                (node as? JSObject).flatMap { element(of: $0, anchor: anchor) }
            }
        }.filter { !$0.isEmpty }
        if built.count == 1 { return built[0] }
        return built.map { UIMenu(title: "", options: .displayInline, children: $0) }
    }

    private static func element(of node: JSObject, anchor: MenuAnchorButton) -> UIMenuElement? {
        guard let title = node["title"] as? String else { return nil }
        let image = (node["symbol"] as? String).flatMap(UIImage.symbolOrAsset(named:))
        let subtitle = node["subtitle"] as? String

        if let sections = node["sections"] as? JSArray {
            return UIMenu(
                title: title,
                subtitle: subtitle,
                image: image,
                children: elements(of: sections, anchor: anchor)
            )
        }

        guard let id = node["id"] as? String else { return nil }
        var attributes: UIMenuElement.Attributes = []
        if node["disabled"] as? Bool == true { attributes.insert(.disabled) }
        if node["destructive"] as? Bool == true { attributes.insert(.destructive) }
        return UIAction(
            title: title,
            subtitle: subtitle,
            image: image,
            attributes: attributes,
            state: node["checked"] as? Bool == true ? .on : .off
        ) { [weak anchor] _ in
            anchor?.end(picked: id)
        }
    }

    private static func rect(_ object: JSObject) -> CGRect? {
        guard let x = number(object["x"]), let y = number(object["y"]),
              let width = number(object["width"]), let height = number(object["height"]) else {
            return nil
        }
        return CGRect(x: x, y: y, width: max(width, 1), height: max(height, 1))
    }

    private static func number(_ value: JSValue?) -> CGFloat? {
        (value as? NSNumber).map { CGFloat($0.doubleValue) }
    }
}

/// The invisible button a menu opens from, over the web element it belongs to.
/// It leaves once the menu has closed and reports what was picked, once.
private final class MenuAnchorButton: UIButton {
    var onEnd: ((String?) -> Void)?

    override init(frame: CGRect) {
        super.init(frame: frame)
        showsMenuAsPrimaryAction = true
        backgroundColor = .clear
        isAccessibilityElement = false
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    func dismiss() {
        if let interaction = contextMenuInteraction {
            // Ends through contextMenuInteraction(_:willEndFor:animator:).
            interaction.dismissMenu()
        } else {
            end(picked: nil)
        }
    }

    func end(picked: String?) {
        guard let onEnd else { return }
        self.onEnd = nil
        removeFromSuperview()
        onEnd(picked)
    }

    override func contextMenuInteraction(
        _ interaction: UIContextMenuInteraction,
        willEndFor configuration: UIContextMenuConfiguration,
        animator: UIContextMenuInteractionAnimating?
    ) {
        super.contextMenuInteraction(interaction, willEndFor: configuration, animator: animator)
        // An action picked runs as the menu finishes closing; a turn of the
        // run loop later, a menu that ended without one was dismissed.
        let endUnpicked = { DispatchQueue.main.async { self.end(picked: nil) } }
        if let animator {
            animator.addCompletion(endUnpicked)
        } else {
            endUnpicked()
        }
    }
}
