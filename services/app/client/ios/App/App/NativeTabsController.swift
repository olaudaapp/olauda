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

/// Where the bar stands on screen, for the web app to lay pages out around it.
struct NativeTabBarPlace: Equatable {
    enum Edge: String {
        case bottom, side, top
    }

    var edge = Edge.bottom
    /// How far the bar reaches up from the bottom edge, in points. Elsewhere
    /// than at the bottom, only the home indicator does.
    var reach: CGFloat = 0
    /// How wide the bar is at the top, in the middle of the web app's header,
    /// and how far below the status bar it is centred there.
    var width: CGFloat = 0
    var center: CGFloat = 0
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
/// between them (NativePageActionsView). On an iPhone Duo the system may move
/// the bar to the screen's side, below the status bar, which stands there as
/// well; the actions then make a column above it. On an iPad with room for it,
/// the system puts the bar at the top, where it stands in the middle of the web
/// app's header, and the actions have the bottom edge to themselves.
final class NativeTabsController: UITabBarController, UITabBarControllerDelegate {
    var onSelect: ((String) -> Void)?
    var onReselect: ((String) -> Void)?
    var onBarPlaceChange: ((NativeTabBarPlace) -> Void)?
    var onPageActionsBesideBarChange: ((Bool) -> Void)?
    /// The page's own actions.
    let leadingPageActions = NativePageActionsView()
    /// The actions that stay at the outer end, such as the button to create
    /// something.
    let trailingPageActions = NativePageActionsView()
    var pageActionRows: [NativePageActionsView] { [leadingPageActions, trailingPageActions] }
    private(set) var arePageActionsBesideBar = false

    private(set) var barPlace = NativeTabBarPlace()
    private var footprint: CGFloat { barPlace.reach }
    /// Where the bar's glass shows, in the view's coordinates, when it was
    /// last on screen: the bar itself spans the screen's width.
    private var visibleBarFrame: CGRect?
    /// How far a bar at the side reached up when it was last on screen.
    private var sideBarReach: CGFloat?
    private var barMeasurement: DispatchWorkItem?
    /// How far down the status bar and the camera reach at the side
    /// (AppShellController).
    var sideStatusBarBottom: CGFloat = 0 {
        didSet {
            guard sideStatusBarBottom != oldValue else { return }
            placePageActions(at: currentPageActionsPlacement())
        }
    }
    // Not `tabs`, which UITabBarController has from iOS 18 on.
    private var shownTabs: [NativeTab] = []
    private var isBarHidden = true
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
    /// How far below the status bar the system centres a bar at the top, until
    /// it is measured.
    private static let usualTopBarCenter: CGFloat = 22
    /// How far from the edge a bar at the side is centred.
    private static let sideCenterInset = pageActionsMargin + NativePageActionsView.buttonHeight / 2

    override func viewDidLoad() {
        super.viewDidLoad()
        delegate = self
        view.backgroundColor = .clear
        // Their buttons give the rows their size, so they follow any change
        // to them; only where they stand is set here. Added before anything
        // below can lay the view out, which places them: hiding the bar does
        // so at once on an iPhone Duo.
        for row in pageActionRows {
            row.setShown(false, animated: false)
            row.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(row)
        }
        if #available(iOS 18.0, *) {
            mode = .tabBar
            // From iOS 18 on, a regular width puts the tabs at the top, also
            // on a large iPhone on its side, where they belong at the bottom.
            if traitCollection.userInterfaceIdiom != .pad {
                traitOverrides.horizontalSizeClass = .compact
            }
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
        measureBar()
        layoutPageActions()
        if isBarAtSide || isBarAtTop { measureBarOnceSettled() }
    }

    /// Whether the system puts its bars at the screen's side, as on an iPhone
    /// Duo, which also holds while none is shown.
    var isBarAtSide: Bool {
        guard #available(iOS 27.1, *) else { return false }
        return traitCollection.verticalBarEdge != .unspecified
    }

    /// Where a bar at the side is centred, which keeps the same margin to the
    /// edge as the page's actions.
    @available(iOS 27.1, *)
    var sideCenterX: CGFloat {
        traitCollection.verticalBarEdge == .leading
            ? Self.sideCenterInset
            : view.bounds.width - Self.sideCenterInset
    }

    /// Whether the system puts the bar at the top, as on an iPad unless its
    /// window is narrow.
    var isBarAtTop: Bool {
        guard #available(iOS 18.0, *) else { return false }
        return traitCollection.userInterfaceIdiom == .pad && traitCollection.horizontalSizeClass == .regular
    }

    /// Whether `hit`, a view of this controller's, belongs to the bar or the
    /// page's actions. Its own container views, whatever classes UIKit gives
    /// them, are empty space.
    func isControl(_ hit: UIView) -> Bool {
        if pageActionRows.contains(where: { hit.isDescendant(of: $0) }) { return true }
        guard isBarAtSide || isBarAtTop else { return hit.isDescendant(of: tabBar) }
        // There, UIKit draws the bar outside `tabBar`, next to the views that
        // hold the selected tab's empty one.
        return hit !== tabBar && !holdsTabContent(hit)
    }

    private func holdsTabContent(_ candidate: UIView) -> Bool {
        guard let content = selectedViewController?.viewIfLoaded else { return true }
        return content.isDescendant(of: candidate) || candidate.isDescendant(of: content)
    }

    /// The bar's footprint, and where its glass shows. Both keep their last
    /// values while the bar is hidden, so nothing moves under an overlay.
    private func measureBar() {
        if isBarAtTop, barPlace.edge != .top {
            // Told before the bar is first on screen, so the header it will
            // stand in does not move then.
            updateBarPlace(NativeTabBarPlace(
                edge: .top,
                reach: view.safeAreaInsets.bottom,
                center: Self.usualTopBarCenter
            ))
        }
        guard !isBarHidden else { return }
        if isBarAtSide {
            if let bar = visibleFloatingBarFrame() { sideBarReach = view.bounds.maxY - bar.minY }
            updateBarPlace(NativeTabBarPlace(edge: .side, reach: view.safeAreaInsets.bottom))
            return
        }
        if isBarAtTop {
            guard let bar = visibleFloatingBarFrame() else { return }
            // Not this view's own safe area, which leaves out the bar as well.
            let statusBarBottom = parent?.view.safeAreaInsets.top ?? 0
            updateBarPlace(NativeTabBarPlace(
                edge: .top,
                reach: view.safeAreaInsets.bottom,
                width: bar.width,
                center: bar.midY - statusBarBottom
            ))
            return
        }
        // The bar lays out its glass after this view has laid it out.
        tabBar.layoutIfNeeded()
        visibleBarFrame = Self.visibleFrame(of: tabBar, in: view)
        let barTop = tabBar.convert(tabBar.bounds, to: view).minY
        updateBarPlace(NativeTabBarPlace(edge: .bottom, reach: view.bounds.maxY - barTop))
    }

    private func updateBarPlace(_ place: NativeTabBarPlace) {
        guard place.edge != barPlace.edge
            || abs(place.reach - barPlace.reach) >= 0.5
            || abs(place.width - barPlace.width) >= 0.5
            || abs(place.center - barPlace.center) >= 0.5 else { return }
        barPlace = place
        onBarPlaceChange?(place)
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

    /// Where a bar at the side or the top shows: whatever UIKit draws there that
    /// is smaller than the screen both ways, as its containers are not.
    private func visibleFloatingBarFrame() -> CGRect? {
        var pending = view.subviews.filter { container in
            !holdsTabContent(container) && !pageActionRows.contains { $0 === container }
        }
        var visible = CGRect.null
        while let next = pending.popLast() {
            guard next !== tabBar, !next.isHidden, next.alpha > 0.01 else { continue }
            let frame = next.convert(next.bounds, to: view)
            if frame.isEmpty || frame.width >= view.bounds.width - 1 || frame.height >= view.bounds.height - 1 {
                pending.append(contentsOf: next.subviews)
            } else {
                visible = visible.union(frame)
            }
        }
        return visible.isNull ? nil : visible
    }

    /// UIKit lays a bar at the side or the top out after this view, and moves it
    /// there with an animation, without this view being laid out again.
    private func measureBarOnceSettled() {
        barMeasurement?.cancel()
        let measurement = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.measureBar()
            self.placePageActions(at: self.currentPageActionsPlacement())
        }
        barMeasurement = measurement
        DispatchQueue.main.async(execute: measurement)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: measurement)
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
        /// In a column at the screen's side, above the bar there.
        case aboveSideBar(centerX: CGFloat, gap: CGFloat, bottomInset: CGFloat)

        var isColumn: Bool {
            if case .aboveSideBar = self { return true }
            return false
        }

        /// Whether the page keeps no row at its bottom for them.
        var isBesidePage: Bool {
            switch self {
            case .besideBar, .aboveSideBar: return true
            case .aboveBar, .atBottomEdge: return false
            }
        }
    }

    private func currentPageActionsPlacement() -> PageActionsPlacement {
        let width = view.bounds.width
        let isRightToLeft = view.effectiveUserInterfaceLayoutDirection == .rightToLeft
        let safeArea = view.safeAreaInsets
        let startInset = isRightToLeft ? safeArea.right : safeArea.left
        let endInset = isRightToLeft ? safeArea.left : safeArea.right
        let gap = Self.pageActionsGap
        let rowGap = leadingPageActions.isEmpty || trailingPageActions.isEmpty ? 0 : NativePageActionsView.spacing
        let atBottomEdge = PageActionsPlacement.atBottomEdge(
            end: width - max(Self.pageActionsMargin, endInset),
            gap: rowGap,
            bottomInset: max(gap, min(Self.pageActionsMargin, safeArea.bottom))
        )

        if isBarAtSide { return sidePageActionsPlacement(rowGap: rowGap) ?? atBottomEdge }

        // The bar's last footprint, which stays put while the bar is hidden.
        guard arePageActionsAboveBar, !isBarAtTop, footprint > 0 else { return atBottomEdge }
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

    /// The column above the bar at the side, or at the bottom of that side on
    /// a page without the bar, unless it would reach the status bar.
    private func sidePageActionsPlacement(rowGap: CGFloat) -> PageActionsPlacement? {
        guard #available(iOS 27.1, *) else { return nil }
        let barReach = arePageActionsAboveBar ? sideBarReach : nil
        let bottomInset = barReach.map { $0 + Self.pageActionsGap } ?? Self.pageActionsMargin
        let height = leadingPageActions.columnHeight + rowGap + trailingPageActions.columnHeight
        let top = sideStatusBarBottom + Self.pageActionsGap
        guard height <= view.bounds.height - bottomInset - top else { return nil }
        return .aboveSideBar(
            centerX: sideCenterX,
            gap: rowGap,
            bottomInset: bottomInset
        )
    }

    private func placePageActions(at placement: PageActionsPlacement) {
        // Set only on a change, as it lays the view out again.
        guard placement != pageActionsPlacement else { return }
        pageActionsPlacement = placement
        let leading = leadingPageActions
        let trailing = trailingPageActions
        NSLayoutConstraint.deactivate(pageActionsConstraints)
        for row in pageActionRows { row.isColumn = placement.isColumn }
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
        case let .aboveSideBar(centerX, rowGap, bottomInset):
            pageActionsConstraints = [
                leading.centerXAnchor.constraint(equalTo: view.leadingAnchor, constant: centerX),
                trailing.centerXAnchor.constraint(equalTo: view.leadingAnchor, constant: centerX),
                leading.bottomAnchor.constraint(equalTo: trailing.topAnchor, constant: -rowGap),
                trailing.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -bottomInset)
            ]
        }
        NSLayoutConstraint.activate(pageActionsConstraints)

        let besideBar = placement.isBesidePage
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

    /// The first of `names` found, a system symbol or one of the app's own
    /// (Assets.xcassets), which the bar sizes and aligns alike.
    private func tabImage(of names: [String]) -> UIImage? {
        names.lazy.compactMap(UIImage.symbolOrAsset(named:)).first
    }
}

extension UIImage {
    /// The system's SF Symbol `name`, or else the app's own symbol of that name,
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
