import UIKit

/// A tab of the bar, as the web app describes it (src/shell/utils/nativeTabBar.ts).
struct NativeTab: Equatable {
    let id: String
    let title: String
    /// SF Symbols, or images of the app's own (Assets.xcassets): the first
    /// one found is shown.
    let symbols: [String]
    let selectedSymbols: [String]
}

/// The system's tab bar, over the web view (AppShellController). Its tabs hold
/// nothing: the web app's router stays the one place that knows which page is
/// open. The bar shows the tab it is told, and reports a tap as a request.
/// It selects the tapped tab at once, as the system's own bar does, and the
/// web app puts the selection back if the navigation fails.
final class NativeTabsController: UITabBarController, UITabBarControllerDelegate {
    var onSelect: ((String) -> Void)?
    var onReselect: ((String) -> Void)?
    /// How far the bar reaches up from the bottom edge, in points.
    var onFootprintChange: ((CGFloat) -> Void)?

    private(set) var footprint: CGFloat = 0
    // Not `tabs`, which UITabBarController has from iOS 18 on.
    private var shownTabs: [NativeTab] = []
    private var isBarHidden = true

    override func viewDidLoad() {
        super.viewDidLoad()
        delegate = self
        view.backgroundColor = .clear
        if #available(iOS 18.0, *) {
            // From iOS 18 on, a regular width puts the tabs at the top. The
            // web app shows its sidebar there and wants this bar only below
            // it, where it belongs at the bottom.
            traitOverrides.horizontalSizeClass = .compact
        }
        if #unavailable(iOS 26.0) {
            // Before Liquid Glass, a bar at the end of a scroll view turns
            // transparent. This one cannot see the web view's scrolling, so
            // it keeps its regular background throughout.
            let appearance = UITabBarAppearance()
            appearance.configureWithDefaultBackground()
            tabBar.standardAppearance = appearance
            tabBar.scrollEdgeAppearance = appearance
        }
        applyBarHidden(true, animated: false)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        guard !isBarHidden else { return }
        let barTop = tabBar.convert(tabBar.bounds, to: view).minY
        let reach = view.bounds.maxY - barTop
        guard reach > 0, abs(reach - footprint) >= 0.5 else { return }
        footprint = reach
        onFootprintChange?(reach)
    }

    /// Shows `newTabs`, keeping the tabs that stay, and selects `selected`.
    func showTabs(_ newTabs: [NativeTab], selected: String?) {
        if newTabs != shownTabs {
            let existing = Dictionary(
                (viewControllers ?? []).compactMap { controller in
                    (controller as? TabPlaceholder).map { ($0.tabID, $0) }
                },
                uniquingKeysWith: { first, _ in first }
            )
            let controllers = newTabs.map { (tab) -> TabPlaceholder in
                let placeholder = existing[tab.id] ?? TabPlaceholder(tabID: tab.id)
                placeholder.tabBarItem.title = tab.title
                placeholder.tabBarItem.image = Self.firstSymbol(of: tab.symbols)
                placeholder.tabBarItem.selectedImage = Self.firstSymbol(of: tab.selectedSymbols)
                return placeholder
            }
            setViewControllers(controllers, animated: false)
            shownTabs = newTabs
        }
        selectTab(selected)
    }

    func selectTab(_ id: String?) {
        guard let id, let index = shownTabs.firstIndex(where: { $0.id == id }) else { return }
        if selectedIndex != index { selectedIndex = index }
    }

    func setBarHidden(_ hidden: Bool, animated: Bool) {
        guard hidden != isBarHidden else { return }
        isBarHidden = hidden
        applyBarHidden(hidden, animated: animated)
        if !hidden { view.setNeedsLayout() }
    }

    private func applyBarHidden(_ hidden: Bool, animated: Bool) {
        if #available(iOS 18.0, *) {
            setTabBarHidden(hidden, animated: animated)
            return
        }
        if !hidden { tabBar.isHidden = false }
        UIView.animate(withDuration: animated ? 0.25 : 0) {
            self.tabBar.alpha = hidden ? 0 : 1
        } completion: { _ in
            // Unless it was shown again in the meantime.
            if self.isBarHidden { self.tabBar.isHidden = true }
        }
    }

    // MARK: UITabBarControllerDelegate

    func tabBarController(_ tabBarController: UITabBarController, shouldSelect viewController: UIViewController) -> Bool {
        guard let tab = viewController as? TabPlaceholder else { return false }
        if viewController === selectedViewController {
            onReselect?(tab.tabID)
            return false
        }
        onSelect?(tab.tabID)
        return true
    }

    private static func firstSymbol(of names: [String]) -> UIImage? {
        for name in names {
            if let image = UIImage.symbolOrAsset(named: name) { return image }
        }
        return nil
    }
}

extension UIImage {
    /// The system's SF Symbol `name`, or else the app's own image of that name,
    /// such as the Home drawing no system symbol has (src/common/utils/iosIcons.ts).
    static func symbolOrAsset(named name: String) -> UIImage? {
        UIImage(systemName: name) ?? UIImage(named: name)
    }
}

/// A tab's content: nothing, so the web view below shows through.
private final class TabPlaceholder: UIViewController {
    let tabID: String

    init(tabID: String) {
        self.tabID = tabID
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    override func loadView() {
        let view = UIView()
        view.backgroundColor = .clear
        // VoiceOver passes over it to the web page below.
        view.isAccessibilityElement = false
        self.view = view
    }
}
