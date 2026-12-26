import Capacitor
import UIKit

/// A page's action, as the web app describes it (src/shell/utils/nativePageActions.ts).
struct NativePageAction {
    /// Stays the same for as long as the web's button does.
    let id: String
    /// What VoiceOver reads.
    let label: String
    /// The button's text, for an action that shows one.
    let title: String?
    /// An SF Symbol, or an image of the app's own.
    let symbol: String?
    /// The symbol that stands in for the text where there is no room for it.
    let compactSymbol: String?
    let highlighted: Bool
    let disabled: Bool
    /// One of the actions that stay at the outer end, such as the button to
    /// create something, rather than the page's own.
    let trailing: Bool
    /// The sections of the menu the action opens, as MenuPlugin reads them,
    /// for an action that opens one.
    let menu: JSArray?
}

/// Page actions as the system's glass buttons, in a row that
/// NativeTabsController places at one end of the tab bar, or in a column above
/// a bar at the screen's side. A tap, or an item picked
/// from an action's menu, is reported, not handled: the web app runs what its
/// own button or menu item runs.
final class NativePageActionsView: UIView {
    /// As tall as the web's docked page actions ('lg' in
    /// src/shell/composables/usePageActions.ts), which the web keeps room for.
    static let buttonHeight: CGFloat = 48
    static let spacing: CGFloat = 8
    /// How small a button is when it starts to appear or has gone.
    private static let shrunk = CGAffineTransform(scaleX: 0.4, y: 0.4)

    var onSelect: ((_ id: String, _ button: UIView) -> Void)?

    private let row = UIStackView()
    /// The buttons shown, in order; those still leaving are only in `row`.
    private var buttons: [PageActionButton] = []

    var isEmpty: Bool { buttons.isEmpty }

    /// Whether the buttons stand on top of each other, each as a circle.
    var isColumn = false {
        didSet {
            guard isColumn != oldValue else { return }
            row.axis = isColumn ? .vertical : .horizontal
            for button in buttons { button.isCompact = isColumn }
        }
    }

    /// How tall the buttons are as a column.
    var columnHeight: CGFloat {
        guard !buttons.isEmpty else { return 0 }
        return Self.buttonHeight * CGFloat(buttons.count) + Self.spacing * CGFloat(buttons.count - 1)
    }

    /// How wide the row is once its buttons have come and gone, for deciding
    /// where it fits before it is laid out.
    var settledWidth: CGFloat {
        guard !buttons.isEmpty else { return 0 }
        let widths = buttons.map { max(Self.buttonHeight, $0.intrinsicContentSize.width) }
        return widths.reduce(0, +) + Self.spacing * CGFloat(buttons.count - 1)
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        row.axis = .horizontal
        row.alignment = .center
        row.spacing = Self.spacing
        row.translatesAutoresizingMaskIntoConstraints = false
        addSubview(row)
        // The row's buttons give it its size, so it follows any change to
        // them, such as a new title, without being measured.
        NSLayoutConstraint.activate([
            row.leadingAnchor.constraint(equalTo: leadingAnchor),
            row.trailingAnchor.constraint(equalTo: trailingAnchor),
            row.topAnchor.constraint(equalTo: topAnchor),
            row.bottomAnchor.constraint(equalTo: bottomAnchor)
        ])
        // Nothing else holds an empty row's size, which the row beside it
        // counts on being none.
        for collapsed in [widthAnchor.constraint(equalToConstant: 0), heightAnchor.constraint(equalToConstant: 0)] {
            collapsed.priority = .fittingSizeLevel
            collapsed.isActive = true
        }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    /// Shows `actions`. A button stays for as long as its action does, so
    /// only the actions that come or go appear or leave: a leaving one
    /// shrinks away before its room closes, and an appearing one grows into
    /// the room that opens for it.
    func show(_ actions: [NativePageAction], animated: Bool) {
        var shown: [String: PageActionButton] = [:]
        for button in buttons { shown[button.actionID] = button }
        let next = actions.map { action -> PageActionButton in
            let button = shown.removeValue(forKey: action.id) ?? makeButton()
            button.apply(action)
            return button
        }
        let leaving = buttons.filter { button in !next.contains { $0 === button } }
        let entering = next.filter { $0.superview == nil }
        let staying = next.filter { $0.superview != nil }
        buttons = next

        keepInOrder(staying)
        // Each in front of the button that follows it, which is placed
        // already when they are placed from the end.
        for (index, button) in next.enumerated().reversed() where button.superview == nil {
            let following = next.indices.contains(index + 1)
                ? row.arrangedSubviews.firstIndex(of: next[index + 1])
                : nil
            button.isHidden = true
            button.alpha = 0
            button.transform = Self.shrunk
            row.insertArrangedSubview(button, at: following ?? row.arrangedSubviews.count)
        }
        for button in leaving {
            button.isUserInteractionEnabled = false
        }

        let fade = {
            for button in leaving {
                button.alpha = 0
                button.transform = Self.shrunk
            }
        }
        // A stack view counts repeated hides of a view, so each is set once.
        let arrange = {
            for button in leaving where !button.isHidden { button.isHidden = true }
            for button in entering where button.isHidden { button.isHidden = false }
            self.superview?.layoutIfNeeded()
        }
        let grow = {
            for button in entering {
                button.alpha = 1
                button.transform = .identity
            }
        }
        let removeLeaving = { (_: Bool) in
            leaving.forEach { $0.removeFromSuperview() }
        }
        guard animated, window != nil else {
            fade()
            arrange()
            grow()
            removeLeaving(true)
            return
        }

        // The new buttons start out where they will be, without room yet.
        UIView.performWithoutAnimation { superview?.layoutIfNeeded() }
        let options: UIView.AnimationOptions = [.beginFromCurrentState, .allowUserInteraction]
        UIView.animate(withDuration: 0.2, delay: 0, options: options.union(.curveEaseIn), animations: fade)
        UIView.animate(
            withDuration: 0.5,
            delay: leaving.isEmpty ? 0 : 0.1,
            usingSpringWithDamping: 0.85,
            initialSpringVelocity: 0,
            options: options,
            animations: arrange,
            completion: removeLeaving
        )
        UIView.animate(
            withDuration: 0.55,
            delay: 0.12,
            usingSpringWithDamping: 0.6,
            initialSpringVelocity: 0,
            options: options,
            animations: grow
        )
    }

    /// Hides the row, as while an overlay is open, shrinking it a little as
    /// it fades, and brings it back with a slight bounce.
    func setShown(_ shown: Bool, animated: Bool) {
        isUserInteractionEnabled = shown
        accessibilityElementsHidden = !shown
        let change = {
            self.alpha = shown ? 1 : 0
            self.transform = shown ? .identity : CGAffineTransform(scaleX: 0.8, y: 0.8)
        }
        guard animated else {
            change()
            return
        }
        UIView.animate(
            withDuration: shown ? 0.5 : 0.3,
            delay: 0,
            usingSpringWithDamping: shown ? 0.7 : 1,
            initialSpringVelocity: 0,
            options: [.beginFromCurrentState, .allowUserInteraction],
            animations: change
        )
    }

    /// Only the buttons are UI: the gaps between them are the page's.
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard let hit = super.hitTest(point, with: event) else { return nil }
        return buttons.contains(where: { hit.isDescendant(of: $0) }) ? hit : nil
    }

    /// Moves `staying` back into their order if the web reordered its
    /// buttons, which pages do not do as they change.
    private func keepInOrder(_ staying: [PageActionButton]) {
        let places = staying.compactMap { row.arrangedSubviews.firstIndex(of: $0) }
        guard places != places.sorted() else { return }
        for button in staying {
            row.removeArrangedSubview(button)
            row.addArrangedSubview(button)
        }
    }

    private func makeButton() -> PageActionButton {
        let button = PageActionButton()
        button.isCompact = isColumn
        button.translatesAutoresizingMaskIntoConstraints = false
        // Below required: a hidden button in a stack view is zero wide, or
        // zero tall in a column.
        for size in [
            button.heightAnchor.constraint(equalToConstant: Self.buttonHeight),
            button.widthAnchor.constraint(greaterThanOrEqualToConstant: Self.buttonHeight)
        ] {
            size.priority = UILayoutPriority(999)
            size.isActive = true
        }
        // A symbol alone fills a circle, not more. Below the minimum width,
        // which would otherwise give way and leave the symbol's own width.
        button.setContentHuggingPriority(.defaultHigh, for: .horizontal)
        button.addAction(UIAction { [weak self, weak button] _ in
            // A button with a menu opens it instead.
            guard let self, let button, button.menu == nil else { return }
            self.onSelect?(button.actionID, button)
        }, for: .primaryActionTriggered)
        button.onSelectMenuItem = { [weak self, weak button] id in
            guard let self, let button else { return }
            self.onSelect?(id, button)
        }
        return button
    }
}

private final class PageActionButton: UIButton {
    private(set) var actionID = ""
    /// Shows a symbol alone where the action has one.
    var isCompact = false {
        didSet {
            guard isCompact != oldValue, let action else { return }
            configuration = Self.configuration(for: action, compact: isCompact)
        }
    }
    private var action: NativePageAction?
    var onSelectMenuItem: ((String) -> Void)?

    func apply(_ action: NativePageAction) {
        self.action = action
        actionID = action.id
        configuration = Self.configuration(for: action, compact: isCompact)
        isEnabled = !action.disabled
        accessibilityLabel = action.label
        // The system's menu opens from the button itself, as a press, and
        // picks the item the finger is lifted on.
        menu = action.menu.map { sections in
            UIMenu(children: SystemMenu.elements(of: sections) { [weak self] id in
                self?.onSelectMenuItem?(id)
            })
        }
        showsMenuAsPrimaryAction = menu != nil
    }

    private static func configuration(for action: NativePageAction, compact: Bool) -> UIButton.Configuration {
        var configuration: UIButton.Configuration
        // Highlighted, as an action that is on: the app's tint fills the
        // button, as the system's own buttons show it.
        if #available(iOS 26.0, *) {
            configuration = action.highlighted ? .prominentGlass() : .glass()
        } else {
            configuration = action.highlighted ? .filled() : .gray()
        }
        configuration.cornerStyle = .capsule
        if !action.highlighted {
            configuration.baseForegroundColor = .label
        }
        let symbol = action.symbol ?? (compact ? action.compactSymbol : nil)
        configuration.image = symbol.flatMap(UIImage.symbolOrAsset(named:))
        configuration.preferredSymbolConfigurationForImage =
            UIImage.SymbolConfiguration(pointSize: 20, weight: .medium)
        configuration.imagePadding = 6
        if let title = action.title, !compact || configuration.image == nil {
            let padding: CGFloat = compact ? 8 : 20
            var attributes = AttributeContainer()
            attributes.font = UIFont.systemFont(ofSize: compact ? 13 : 17, weight: .medium)
            configuration.attributedTitle = AttributedString(title, attributes: attributes)
            configuration.contentInsets = NSDirectionalEdgeInsets(top: 0, leading: padding, bottom: 0, trailing: padding)
        } else {
            configuration.contentInsets = .zero
        }
        return configuration
    }
}
