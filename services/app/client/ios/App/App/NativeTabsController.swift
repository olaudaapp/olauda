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
/// web app puts the selection back if the navigation fails. The page's actions
/// stand above the bar's end (NativePageActionsView).
final class NativeTabsController: UITabBarController, UITabBarControllerDelegate {
    var onSelect: ((String) -> Void)?
    var onReselect: ((String) -> Void)?
    /// How far the bar reaches up from the bottom edge, in points.
    var onFootprintChange: ((CGFloat) -> Void)?
    let pageActions = NativePageActionsView()

    private(set) var footprint: CGFloat = 0
    // Not `tabs`, which UITabBarController has from iOS 18 on.
    private var shownTabs: [NativeTab] = []
    private var isBarHidden = true
    /// Whether the bar is the compact one of a landscape iPhone, as the tab
    /// images were last drawn for.
    private var isBarCompact = false
    /// Whether the page belongs to a tab, so its actions stand above the bar
    /// even while an overlay hides it, rather than at the bottom edge.
    private var arePageActionsAboveBar = true
    private var arePageActionsHidden = true
    private lazy var pageActionsBottom = pageActions.bottomAnchor.constraint(equalTo: view.bottomAnchor)

    // As the web dock lays out the page's actions (AppNativeTabBar.vue): the
    // tab bar's margin to the screen's edges, and the gap above the bar.
    private static let pageActionsMargin: CGFloat = 24
    private static let pageActionsGap: CGFloat = 8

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
        pageActions.setShown(false, animated: false)
        placePageActions()
    }

    /// At the end of the row above the bar, as wide as its buttons. Its
    /// buttons give it its size, so it follows any change to them.
    private func placePageActions() {
        pageActions.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(pageActions)
        // The margin, or the safe area where that reaches further in.
        let atMargin = pageActions.trailingAnchor.constraint(
            equalTo: view.trailingAnchor,
            constant: -Self.pageActionsMargin
        )
        atMargin.priority = .defaultHigh
        NSLayoutConstraint.activate([
            pageActions.trailingAnchor.constraint(
                lessThanOrEqualTo: view.trailingAnchor,
                constant: -Self.pageActionsMargin
            ),
            pageActions.trailingAnchor.constraint(lessThanOrEqualTo: view.safeAreaLayoutGuide.trailingAnchor),
            atMargin,
            pageActionsBottom
        ])
    }

    override func viewWillLayoutSubviews() {
        super.viewWillLayoutSubviews()
        // Laid out anew on rotation, once the traits have changed.
        let compact = traitCollection.verticalSizeClass == .compact
        guard compact != isBarCompact else { return }
        isBarCompact = compact
        for case let placeholder as TabPlaceholder in viewControllers ?? [] {
            guard let tab = shownTabs.first(where: { $0.id == placeholder.tabID }) else { continue }
            applyImages(of: tab, to: placeholder)
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        updateFootprint()
        layoutPageActions()
    }

    private func updateFootprint() {
        guard !isBarHidden else { return }
        let barTop = tabBar.convert(tabBar.bounds, to: view).minY
        let reach = view.bounds.maxY - barTop
        guard reach > 0, abs(reach - footprint) >= 0.5 else { return }
        footprint = reach
        onFootprintChange?(reach)
    }

    private func layoutPageActions() {
        // Above the tab placeholders' views, which UIKit adds as tabs open.
        if view.subviews.last !== pageActions { view.bringSubviewToFront(pageActions) }
        updatePageActionsBottom()
    }

    private func updatePageActionsBottom() {
        // The bar's last footprint, which stays put while the bar is hidden.
        let inset = arePageActionsAboveBar && footprint > 0
            ? footprint + Self.pageActionsGap
            : max(Self.pageActionsGap, min(Self.pageActionsMargin, view.safeAreaInsets.bottom))
        // Set only on a change, as it lays the view out again.
        if pageActionsBottom.constant != -inset { pageActionsBottom.constant = -inset }
    }

    func showPageActions(_ actions: [NativePageAction], aboveBar: Bool) {
        arePageActionsAboveBar = aboveBar
        updatePageActionsBottom()
        pageActions.show(actions, animated: !arePageActionsHidden)
    }

    func setPageActionsHidden(_ hidden: Bool, animated: Bool) {
        guard hidden != arePageActionsHidden else { return }
        arePageActionsHidden = hidden
        pageActions.setShown(!hidden, animated: animated)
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
                applyImages(of: tab, to: placeholder)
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

    private func applyImages(of tab: NativeTab, to placeholder: TabPlaceholder) {
        placeholder.tabBarItem.image = tabImage(of: tab.symbols)
        placeholder.tabBarItem.selectedImage = tabImage(of: tab.selectedSymbols)
    }

    // Apple's sizes for a custom tab bar image: in the regular bar, and in
    // the compact one a landscape iPhone shows.
    private static let customImageSize: CGFloat = 25
    private static let compactCustomImageSize: CGFloat = 18

    /// The first of `names` found. A system symbol scales with the bar by
    /// itself; an image of the app's own is drawn at the bar's size for one.
    private func tabImage(of names: [String]) -> UIImage? {
        for name in names {
            if let symbol = UIImage(systemName: name) { return symbol }
            if let image = UIImage(named: name) {
                let side = isBarCompact ? Self.compactCustomImageSize : Self.customImageSize
                return Self.resized(image, to: CGSize(width: side, height: side))
            }
        }
        return nil
    }

    private static func resized(_ image: UIImage, to size: CGSize) -> UIImage {
        guard image.size != size else { return image }
        return UIGraphicsImageRenderer(size: size).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }.withRenderingMode(.alwaysTemplate)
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
