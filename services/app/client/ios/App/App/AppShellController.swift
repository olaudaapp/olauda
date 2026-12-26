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
        if #available(iOS 26.0, *) {
            // Clips nothing; the view takes on the screen's corners to know them.
            view.cornerConfiguration = .corners(radius: .containerConcentric())
        }
        // Before the web view loads: its plugins are registered then.
        web.tabs = tabs
        embed(web)
        embed(tabs)
        if let shell = view as? ShellView {
            shell.webView = web.view
            shell.tabs = tabs
            shell.setNeedsUpdateConstraints()
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        if #available(iOS 27.1, *), traitCollection.userInterfaceIdiom == .phone {
            layOutAroundScreenShape()
        } else if #available(iOS 26.0, *), traitCollection.userInterfaceIdiom == .pad {
            layOutAroundWindowControls()
        }
    }

    /// An iPad's window has its buttons in the corner the web app's header
    /// starts in.
    @available(iOS 26.0, *)
    private func layOutAroundWindowControls() {
        let insets = view.edgeInsets(for: .safeArea(cornerAdaptation: .horizontal))
        web.screenShape = ScreenShape(windowControlsWidth: max(0, insets.left - view.safeAreaInsets.left))
    }

    /// The height of the web app's header row below the safe area
    /// (--header-height in src/assets/css/style.css).
    private static let headerHeight: CGFloat = 48
    /// How far from the left the circle the header starts with is centred on
    /// its own (AppHeader.vue).
    private static let headerCircleCenter: CGFloat = 36

    /// With its bars at the side, an iPhone Duo has no status bar above the
    /// web app's header, which then stands in the screen's rounded corner. The
    /// circle it starts with shares its centre with the corner, so the gap
    /// between them stays the same all around. The outer display's corners at
    /// the hinge are nearly square; there the circle stays where it is and
    /// keeps the same distance from the top.
    @available(iOS 27.1, *)
    private var cornerCenter: CGFloat {
        guard tabs.isBarAtSide else { return 0 }
        return max(view.effectiveRadius(corner: .topLeft), Self.headerCircleCenter)
    }

    /// Tells the web app and the bar about the screen's corner, its hinge, and
    /// the camera and the status bar at its side.
    @available(iOS 27.1, *)
    private func layOutAroundScreenShape() {
        var shape = ScreenShape(cornerCenter: cornerCenter)
        // Known while it lies flat as well, so nothing moves once it bends. One
        // across the page divides nothing that stands side by side.
        let hinges = view.reservedRegions(kind: .division, options: .includeInactive)
        if let hinge = hinges.first(where: { $0.frame.height > $0.frame.width }) {
            shape.hingeCenter = hinge.frame.midX
            shape.hingeClearance = hinge.isActive ? hinge.frame.width / 2 : 0
        }
        web.screenShape = shape

        // Part of the web view's safe area, so every page follows it.
        let top = max(0, shape.cornerCenter - Self.headerHeight / 2)
        if web.additionalSafeAreaInsets.top != top { web.additionalSafeAreaInsets.top = top }

        let covered = view.reservedRegions(kind: .occlusion).map(\.frame)
        let sideCenter = tabs.sideCenterX
        tabs.sideStatusBarBottom = covered
            .filter { $0.minX <= sideCenter && sideCenter <= $0.maxX }
            .map(\.maxY)
            .max() ?? 0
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

    /// UIKit runs this again when the regions read here change, as when the
    /// hinge bends; the controller lays out around them.
    override func updateConstraints() {
        super.updateConstraints()
        guard #available(iOS 27.1, *) else { return }
        _ = reservedRegions(kind: .division, options: .includeInactive)
        _ = reservedRegions(kind: .occlusion)
        setNeedsLayout()
    }

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard let hit = super.hitTest(point, with: event) else { return nil }
        guard let tabs, let webView, hit.isDescendant(of: tabs.view) else {
            return hit
        }
        if tabs.isControl(hit) { return hit }
        return webView.hitTest(convert(point, to: webView), with: event)
    }
}
