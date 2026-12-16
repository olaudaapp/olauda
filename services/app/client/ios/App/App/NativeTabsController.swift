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
/// stand at the bar's leading end, and those that stay at the outer end, such
/// as the button to create something, at its trailing end: above the bar, so
/// the two rows and the bar make a U, or in the bar's row on a landscape
/// iPhone, where the bar is short, at the screen's edges with the bar centred
/// between them (NativePageActionsView).
final class NativeTabsController: UITabBarController, UITabBarControllerDelegate {
    var onSelect: ((String) -> Void)?
    var onReselect: ((String) -> Void)?
    /// How far the bar reaches up from the bottom edge, in points.
    var onFootprintChange: ((CGFloat) -> Void)?
    var onPageActionsBesideBarChange: ((Bool) -> Void)?
    /// The page's own actions.
    let leadingPageActions = NativePageActionsView()
    /// The actions that stay at the outer end, such as the button to create
    /// something.
    let trailingPageActions = NativePageActionsView()
    var pageActionRows: [NativePageActionsView] { [leadingPageActions, trailingPageActions] }
    private(set) var arePageActionsBesideBar = false

    private(set) var footprint: CGFloat = 0
    /// Where the bar's glass shows, in the view's coordinates, when it was
    /// last on screen: the bar itself spans the screen's width.
    private var visibleBarFrame: CGRect?
    // Not `tabs`, which UITabBarController has from iOS 18 on.
    private var shownTabs: [NativeTab] = []
    private var isBarHidden = true
    /// Whether the bar is the compact one of a landscape iPhone, as the tab
    /// images were last drawn for.
    private var isBarCompact = false
    /// Whether the page belongs to a tab, so its actions stand by the bar
    /// even while an overlay hides it, rather than at the bottom edge.
    private var arePageActionsAboveBar = true
    private var arePageActionsHidden = true
    private var pageActionsPlacement: PageActionsPlacement?
    private var pageActionsConstraints: [NSLayoutConstraint] = []

    // As the web dock lays out the page's actions (AppNativeTabBar.vue): the
    // margin to the screen's edges without a bar, and the gap to the bar.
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
        // Their buttons give the rows their size, so they follow any change
        // to them; only where they stand is set here.
        for row in pageActionRows {
            row.setShown(false, animated: false)
            row.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(row)
        }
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
        measureBar()
        layoutPageActions()
    }

    /// The bar's footprint, and where its glass shows. Both keep their last
    /// values while the bar is hidden, so nothing moves under an overlay.
    private func measureBar() {
        guard !isBarHidden else { return }
        // The bar lays out its glass after this view has laid it out.
        tabBar.layoutIfNeeded()
        visibleBarFrame = Self.visibleFrame(of: tabBar, in: view)
        let barTop = tabBar.convert(tabBar.bounds, to: view).minY
        let reach = view.bounds.maxY - barTop
        guard reach > 0, abs(reach - footprint) >= 0.5 else { return }
        footprint = reach
        onFootprintChange?(reach)
    }

    /// Where `bar` shows anything, in `container`'s coordinates. From iOS 26
    /// on, the bar spans the screen's width and draws only its glass, which
    /// leaves room at its ends in landscape, so the views that span the width
    /// as well are looked into rather than counted.
    private static func visibleFrame(of bar: UIView, in container: UIView) -> CGRect? {
        var pending = [bar]
        var visible = CGRect.null
        while let next = pending.popLast() {
            guard !next.isHidden, next.alpha > 0.01 else { continue }
            let frame = next.convert(next.bounds, to: container)
            if frame.width >= container.bounds.width - 1 {
                pending.append(contentsOf: next.subviews)
            } else if !frame.isEmpty {
                visible = visible.union(frame)
            }
        }
        return visible.isNull ? nil : visible
    }

    private func layoutPageActions() {
        // Above the tab placeholders' views, which UIKit adds as tabs open.
        if !view.subviews.suffix(2).elementsEqual(pageActionRows, by: ===) {
            for row in pageActionRows { view.bringSubviewToFront(row) }
        }
        placePageActions(at: currentPageActionsPlacement())
    }

    func showPageActions(_ actions: [NativePageAction], aboveBar: Bool) {
        arePageActionsAboveBar = aboveBar
        leadingPageActions.show(actions.filter { !$0.trailing }, animated: !arePageActionsHidden)
        trailingPageActions.show(actions.filter(\.trailing), animated: !arePageActionsHidden)
        placePageActions(at: currentPageActionsPlacement())
    }

    func setPageActionsHidden(_ hidden: Bool, animated: Bool) {
        guard hidden != arePageActionsHidden else { return }
        arePageActionsHidden = hidden
        for row in pageActionRows { row.setShown(!hidden, animated: animated) }
    }

    /// Where the rows of page actions stand. Horizontal positions count from
    /// the leading edge, so they hold in either layout direction.
    private enum PageActionsPlacement: Equatable {
        /// In the row above the bar, flush with its ends.
        case aboveBar(start: CGFloat, end: CGFloat, bottomInset: CGFloat)
        /// In the bar's row, at the screen's edges.
        case besideBar(start: CGFloat, end: CGFloat, centerY: CGFloat)
        /// Without a bar, side by side at the end of the bottom edge.
        case atBottomEdge(end: CGFloat, gap: CGFloat, bottomInset: CGFloat)
    }

    private func currentPageActionsPlacement() -> PageActionsPlacement {
        let width = view.bounds.width
        let isRightToLeft = view.effectiveUserInterfaceLayoutDirection == .rightToLeft
        let safeArea = view.safeAreaInsets
        let startInset = isRightToLeft ? safeArea.right : safeArea.left
        let endInset = isRightToLeft ? safeArea.left : safeArea.right
        let gap = Self.pageActionsGap

        // The bar's last footprint, which stays put while the bar is hidden.
        guard arePageActionsAboveBar, footprint > 0 else {
            return .atBottomEdge(
                end: width - max(Self.pageActionsMargin, endInset),
                gap: leadingPageActions.isEmpty || trailingPageActions.isEmpty ? 0 : NativePageActionsView.spacing,
                bottomInset: max(gap, min(Self.pageActionsMargin, safeArea.bottom))
            )
        }
        guard let bar = visibleBarFrame else {
            return .aboveBar(
                start: max(Self.pageActionsMargin, startInset),
                end: width - max(Self.pageActionsMargin, endInset),
                bottomInset: footprint + gap
            )
        }
        let barStart = isRightToLeft ? width - bar.maxX : bar.minX
        let barEnd = isRightToLeft ? width - bar.minX : bar.maxX

        // A landscape iPhone's bar is short and its screen low, so the actions
        // join the bar's row at the screen's edges, unless they would reach
        // the bar.
        if traitCollection.verticalSizeClass == .compact {
            let start = max(Self.pageActionsMargin, startInset)
            let end = width - max(Self.pageActionsMargin, endInset)
            if leadingPageActions.settledWidth <= barStart - gap - start,
               trailingPageActions.settledWidth <= end - (barEnd + gap) {
                return .besideBar(start: start, end: end, centerY: bar.midY)
            }
        }
        return .aboveBar(
            start: max(barStart, startInset),
            end: min(barEnd, width - endInset),
            bottomInset: footprint + gap
        )
    }

    private func placePageActions(at placement: PageActionsPlacement) {
        // Set only on a change, as it lays the view out again.
        guard placement != pageActionsPlacement else { return }
        pageActionsPlacement = placement
        let leading = leadingPageActions
        let trailing = trailingPageActions
        NSLayoutConstraint.deactivate(pageActionsConstraints)
        switch placement {
        case let .aboveBar(start, end, bottomInset):
            pageActionsConstraints = [
                leading.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: start),
                trailing.trailingAnchor.constraint(equalTo: view.leadingAnchor, constant: end),
                leading.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -bottomInset),
                trailing.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -bottomInset)
            ]
        case let .besideBar(start, end, centerY):
            pageActionsConstraints = [
                leading.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: start),
                trailing.trailingAnchor.constraint(equalTo: view.leadingAnchor, constant: end),
                leading.centerYAnchor.constraint(equalTo: view.topAnchor, constant: centerY),
                trailing.centerYAnchor.constraint(equalTo: view.topAnchor, constant: centerY)
            ]
        case let .atBottomEdge(end, rowGap, bottomInset):
            pageActionsConstraints = [
                trailing.trailingAnchor.constraint(equalTo: view.leadingAnchor, constant: end),
                leading.trailingAnchor.constraint(equalTo: trailing.leadingAnchor, constant: -rowGap),
                leading.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -bottomInset),
                trailing.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -bottomInset)
            ]
        }
        NSLayoutConstraint.activate(pageActionsConstraints)

        let besideBar: Bool
        if case .besideBar = placement { besideBar = true } else { besideBar = false }
        if besideBar != arePageActionsBesideBar {
            arePageActionsBesideBar = besideBar
            onPageActionsBesideBarChange?(besideBar)
        }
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
