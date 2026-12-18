import Capacitor
import UIKit
import WebKit

/// Opens the system's menus for the web app's own (src/common/utils/nativeMenu.ts).
/// A menu opens from a button UIKit owns, so the plugin lays an invisible one
/// over the web element the menu belongs to and opens it with
/// `performPrimaryAction()`, public from iOS 17.4 on, as WebKit does for
/// `<select>`. Before that, the web app keeps its own menus.
///
/// An item the user holds lifts and shows its menu beneath it, as a context
/// menu does. WebKit tracks that hold on links, so the item holds an empty
/// one (BaseContextMenuArea); WebKit asks its UI delegate for the menu, and
/// the plugin asks the web app, which answers with the item's menu. WebKit
/// lifts the link's box as a plain rectangle; above the menu the item shows
/// on the system's rounded platter instead (HeldItemPreview).
@objc(MenuPlugin)
public class MenuPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MenuPlugin"
    public let jsName = "Menu"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "answerContextMenu", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "declineContextMenu", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dismiss", returnType: CAPPluginReturnNone)
    ]

    /// How long WebKit waits for the web app's answer to a hold before the
    /// hold shows no menu.
    private static let answerTimeout: TimeInterval = 1
    /// UIKit runs a picked item's action once the menu has finished closing,
    /// after WebKit reports that it ends; a menu no action came from by then
    /// was dismissed. Well past the closing animation, as a pick reported
    /// late is lost, and a dismissal reported late only keeps the web app's
    /// menu open out of sight for that long.
    private static let pickWindow: TimeInterval = 1

    private var anchor: MenuAnchorButton?
    private var heldItemMenus: HeldItemMenus?
    /// WebKit's completion handlers for holds the web app has not answered yet.
    private var pendingHolds: [String: (UIContextMenuConfiguration?) -> Void] = [:]
    /// The menu of the item held, from the answer until it ended.
    private var heldItemMenu: HeldItemMenu?

    override public func load() {
        guard #available(iOS 17.4, *), let webView = bridge?.webView else { return }
        let menus = HeldItemMenus(passingOnTo: webView.uiDelegate, plugin: self)
        webView.uiDelegate = menus
        heldItemMenus = menus
    }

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
                children: SystemMenu.elements(of: sections) { [weak anchor] id in
                    anchor?.end(picked: id)
                }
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
            if self.heldItemMenu != nil, let webView = self.bridge?.webView {
                Self.contextMenuInteractions(in: webView).forEach { $0.dismissMenu() }
            }
        }
    }

    // MARK: Held items

    /// Shows the menu of the item held beneath it, and the item above it.
    /// Resolves once the menu ended, with the `id` of the action picked, or
    /// `committed` when the lifted item was tapped to open it.
    @objc func answerContextMenu(_ call: CAPPluginCall) {
        guard let request = call.getString("request"),
              let sections = call.getArray("sections") else {
            call.reject("An answer needs a request and sections")
            return
        }
        let item = call.getObject("item").flatMap(Self.rect)

        DispatchQueue.main.async {
            guard let completion = self.pendingHolds.removeValue(forKey: request) else {
                // WebKit stopped waiting for it.
                call.resolve()
                return
            }
            let menu = HeldItemMenu(call: call)
            self.heldItemMenu = menu
            // Taken now, as the item looks while held, before the menu opens.
            var previewProvider: UIContextMenuContentPreviewProvider?
            if let item, let preview = self.bridge?.webView.flatMap({ HeldItemPreview(of: item, in: $0) }) {
                previewProvider = { preview }
            }
            completion(UIContextMenuConfiguration(identifier: nil, previewProvider: previewProvider) { _ in
                UIMenu(
                    title: "",
                    children: SystemMenu.elements(of: sections) { [weak menu] id in
                        menu?.end(["picked": id])
                    }
                )
            })
        }
    }

    /// The hold has no menu the system can show.
    @objc func declineContextMenu(_ call: CAPPluginCall) {
        let request = call.getString("request")
        DispatchQueue.main.async {
            if let request, let completion = self.pendingHolds.removeValue(forKey: request) {
                completion(nil)
            }
            call.resolve()
        }
    }

    /// Asks the web app for the menu of the item held (HeldItemMenus).
    fileprivate func requestContextMenu(_ completion: @escaping (UIContextMenuConfiguration?) -> Void) {
        // A hold that ended without WebKit saying so leaves nothing open.
        heldItemMenu?.end([:])
        heldItemMenu = nil

        let request = UUID().uuidString
        pendingHolds[request] = completion
        notifyListeners("contextMenuRequest", data: ["request": request])
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.answerTimeout) { [weak self] in
            self?.pendingHolds.removeValue(forKey: request)?(nil)
        }
    }

    fileprivate func contextMenuCommitted() {
        heldItemMenu?.end(["committed": true])
    }

    fileprivate func contextMenuEnded() {
        guard let menu = heldItemMenu else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.pickWindow) { [weak self] in
            menu.end([:])
            if self?.heldItemMenu === menu { self?.heldItemMenu = nil }
        }
    }

    /// WebKit's own, for the menu of a held link, which it keeps to itself.
    private static func contextMenuInteractions(in view: UIView) -> [UIContextMenuInteraction] {
        view.interactions.compactMap { $0 as? UIContextMenuInteraction }
            + view.subviews.flatMap { contextMenuInteractions(in: $0) }
    }

    // MARK: Reading the call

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

/// A web menu's items as the system's (src/common/utils/nativeMenu.ts), for
/// MenuPlugin and the page's actions (NativePageActionsView).
enum SystemMenu {
    /// Separate sections are separated as the web menu's dividers separate
    /// them: as inline menus. `select` gets the `id` of the item picked.
    static func elements(of sections: JSArray, select: @escaping (String) -> Void) -> [UIMenuElement] {
        let built = sections.compactMap { section in
            (section as? JSArray)?.compactMap { node in
                (node as? JSObject).flatMap { element(of: $0, select: select) }
            }
        }.filter { !$0.isEmpty }
        if built.count == 1 { return built[0] }
        return built.map { UIMenu(title: "", options: .displayInline, children: $0) }
    }

    private static func element(of node: JSObject, select: @escaping (String) -> Void) -> UIMenuElement? {
        guard let title = node["title"] as? String else { return nil }
        let image = (node["symbol"] as? String).flatMap(UIImage.symbolOrAsset(named:))
        let subtitle = node["subtitle"] as? String

        if let sections = node["sections"] as? JSArray {
            return UIMenu(
                title: title,
                subtitle: subtitle,
                image: image,
                children: elements(of: sections, select: select)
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
        ) { _ in
            select(id)
        }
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

/// The menu of a held item, which reports how it ended to the web app once.
private final class HeldItemMenu {
    private var call: CAPPluginCall?

    init(call: CAPPluginCall) {
        self.call = call
    }

    func end(_ outcome: [String: Any]) {
        call?.resolve(outcome)
        call = nil
    }
}

/// The web view's UI delegate in place of Capacitor's, which gets everything
/// else: a hold on a link asks the web app for the menu of the item the link
/// belongs to. A link outside an item gets no menu, as nothing in the app is
/// a page to open elsewhere, unless WebKit offers its own for a web address.
private final class HeldItemMenus: NSObject {
    private let passingOnTo: WKUIDelegate?
    private weak var plugin: MenuPlugin?

    init(passingOnTo: WKUIDelegate?, plugin: MenuPlugin) {
        self.passingOnTo = passingOnTo
        self.plugin = plugin
    }

    override func responds(to aSelector: Selector!) -> Bool {
        super.responds(to: aSelector) || passingOnTo?.responds(to: aSelector) == true
    }

    override func forwardingTarget(for aSelector: Selector!) -> Any? {
        passingOnTo?.responds(to: aSelector) == true ? passingOnTo : super.forwardingTarget(for: aSelector)
    }
}

extension HeldItemMenus: WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        contextMenuConfigurationForElement elementInfo: WKContextMenuElementInfo,
        completionHandler: @escaping (UIContextMenuConfiguration?) -> Void
    ) {
        guard let plugin else {
            completionHandler(nil)
            return
        }
        plugin.requestContextMenu(completionHandler)
    }

    /// A tap on the lifted item opens it, as a tap on the item does.
    func webView(
        _ webView: WKWebView,
        contextMenuForElement elementInfo: WKContextMenuElementInfo,
        willCommitWithAnimator animator: UIContextMenuInteractionCommitAnimating
    ) {
        animator.preferredCommitStyle = .dismiss
        plugin?.contextMenuCommitted()
    }

    func webView(_ webView: WKWebView, contextMenuDidEndForElement elementInfo: WKContextMenuElementInfo) {
        plugin?.contextMenuEnded()
    }
}

/// The held item above its menu: a snapshot of it at its own size, scaled
/// down as a whole where the system has less room. The system rounds its
/// platter more than the app's cards are, so the platter stays clear and the
/// item is a card of the app's own rounding inside it, kept clear of the
/// platter's corners.
private final class HeldItemPreview: UIViewController {
    private static let cornerRadius: CGFloat = 16
    /// Room around the card, so a platter rounded up to about twice as much
    /// still leaves its corners whole.
    private static let inset: CGFloat = 6

    private let card = UIView()
    private let snapshot: UIView
    private let itemSize: CGSize

    init?(of frame: CGRect, in webView: WKWebView) {
        guard let snapshot = webView.resizableSnapshotView(
            from: frame,
            afterScreenUpdates: false,
            withCapInsets: .zero
        ) else {
            return nil
        }
        self.snapshot = snapshot
        itemSize = frame.size
        super.init(nibName: nil, bundle: nil)
        card.backgroundColor = webView.backgroundColor
        preferredContentSize = CGSize(
            width: frame.width + 2 * Self.inset,
            height: frame.height + 2 * Self.inset
        )
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    override func loadView() {
        view = UIView()
        view.backgroundColor = .clear
        card.layer.cornerRadius = Self.cornerRadius
        card.layer.cornerCurve = .continuous
        card.clipsToBounds = true
        snapshot.frame = CGRect(origin: .zero, size: itemSize)
        card.addSubview(snapshot)
        view.addSubview(card)
    }

    /// A resizable snapshot stretches; scaled as a whole, the item keeps its
    /// shape, and the card keeps its rounding.
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let room = view.bounds.insetBy(dx: Self.inset, dy: Self.inset)
        let scale = max(0, min(room.width / itemSize.width, room.height / itemSize.height, 1))
        card.bounds = CGRect(x: 0, y: 0, width: itemSize.width * scale, height: itemSize.height * scale)
        card.center = CGPoint(x: view.bounds.midX, y: view.bounds.midY)
        snapshot.transform = CGAffineTransform(scaleX: scale, y: scale)
        snapshot.center = CGPoint(x: card.bounds.midX, y: card.bounds.midY)
    }
}
