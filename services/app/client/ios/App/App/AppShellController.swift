import UIKit

/// The window's root: the web view, which shows every page, with the system's
/// tab bar laid over it. The bar's controller stays the size of the screen and
/// its tabs hold nothing, so the web view never moves between tabs, and hiding
/// the bar changes no safe area the page lays itself out by: a page never
/// reflows under a modal that hides it.
class AppShellController: UIViewController {
    let web = AppViewController()
    let tabs = NativeTabsController()

    override func loadView() {
        view = ShellView()
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // Before the web view loads: its plugins are registered then.
        web.tabs = tabs
        embed(web)
        embed(tabs)
        if let shell = view as? ShellView {
            shell.webView = web.view
            shell.tabs = tabs
        }
    }

    private func embed(_ child: UIViewController) {
        addChild(child)
        child.view.frame = view.bounds
        child.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(child.view)
        child.didMove(toParent: self)
    }

    // The web app sets the status bar and the home indicator through
    // Capacitor, which keeps them on the web view's controller.

    override var childForStatusBarStyle: UIViewController? { web }
    override var childForStatusBarHidden: UIViewController? { web }
    override var childForHomeIndicatorAutoHidden: UIViewController? { web }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        web.supportedInterfaceOrientations
    }
}

/// Hands every touch that does not land on the tab bar or the page's actions
/// to the web view below, so the empty, screen-sized tab controller over it
/// never swallows one.
private final class ShellView: UIView {
    weak var webView: UIView?
    weak var tabs: NativeTabsController?

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard let hit = super.hitTest(point, with: event) else { return nil }
        guard let tabs, let webView, hit.isDescendant(of: tabs.view) else {
            return hit
        }
        // Only the bar and the page's actions are UI. The tab controller's
        // own container views, whatever classes UIKit gives them, are empty
        // space.
        if hit.isDescendant(of: tabs.tabBar)
            || tabs.pageActionRows.contains(where: { hit.isDescendant(of: $0) }) {
            return hit
        }
        return webView.hitTest(convert(point, to: webView), with: event)
    }
}
