import UIKit

/// A page's action, as the web app describes it (src/shell/utils/nativePageActions.ts).
struct NativePageAction: Equatable {
    let id: String
    /// What VoiceOver reads.
    let label: String
    /// The button's text, for an action that shows one.
    let title: String?
    /// An SF Symbol, or an image of the app's own.
    let symbol: String?
    let highlighted: Bool
    let disabled: Bool
}

/// The page's actions as the system's glass buttons, in a row that
/// NativeTabsController places beside the tab bar. A tap is reported, not
/// handled: the web app runs the action its own button runs.
final class NativePageActionsView: UIView {
    /// As tall as the web's docked page actions ('lg' in
    /// src/shell/composables/usePageActions.ts), which the web keeps room for.
    static let buttonHeight: CGFloat = 48
    private static let spacing: CGFloat = 8

    var onSelect: ((_ id: String, _ button: UIView) -> Void)?

    private let row = UIStackView()
    private var buttons: [PageActionButton] = []

    override init(frame: CGRect) {
        super.init(frame: frame)
        row.axis = .horizontal
        row.alignment = .center
        row.spacing = Self.spacing
        row.translatesAutoresizingMaskIntoConstraints = false
        addSubview(row)
        NSLayoutConstraint.activate([
            row.leadingAnchor.constraint(equalTo: leadingAnchor),
            row.trailingAnchor.constraint(equalTo: trailingAnchor),
            row.topAnchor.constraint(equalTo: topAnchor),
            row.bottomAnchor.constraint(equalTo: bottomAnchor)
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    /// The room the row takes.
    var fittingSize: CGSize {
        buttons.isEmpty ? .zero : row.systemLayoutSizeFitting(UIView.layoutFittingCompressedSize)
    }

    /// Shows `actions`. The buttons there turn into the new ones from the
    /// row's outer end, where it is anchored, as the web dock's do; the rest
    /// leave or enter on their own. `relayout` places the row anew.
    func show(_ actions: [NativePageAction], animated: Bool, relayout: @escaping () -> Void) {
        let kept = min(buttons.count, actions.count)
        let leaving = Array(buttons.dropLast(kept))
        let staying = Array(buttons.suffix(kept))
        let entering = actions.dropLast(kept).map { _ in makeButton() }

        // Before the first button that stays, behind any still leaving.
        var index = staying.first.flatMap { row.arrangedSubviews.firstIndex(of: $0) }
            ?? row.arrangedSubviews.count
        for button in entering {
            button.isHidden = true
            button.alpha = 0
            button.transform = CGAffineTransform(scaleX: 0.5, y: 0.5)
            row.insertArrangedSubview(button, at: index)
            index += 1
        }
        buttons = entering + staying
        for (button, action) in zip(buttons, actions) {
            button.apply(action)
        }
        for button in leaving {
            button.isUserInteractionEnabled = false
        }

        let change = {
            for button in leaving {
                button.isHidden = true
                button.alpha = 0
                button.transform = CGAffineTransform(scaleX: 0.5, y: 0.5)
            }
            for button in entering {
                button.isHidden = false
                button.alpha = 1
                button.transform = .identity
            }
            relayout()
        }
        let removeLeaving = { (_: Bool) in
            leaving.forEach { $0.removeFromSuperview() }
        }
        guard animated, window != nil else {
            change()
            removeLeaving(true)
            return
        }
        UIView.performWithoutAnimation(relayout)
        UIView.animate(
            withDuration: 0.45,
            delay: 0,
            usingSpringWithDamping: 0.8,
            initialSpringVelocity: 0,
            options: [.beginFromCurrentState, .allowUserInteraction],
            animations: change,
            completion: removeLeaving
        )
    }

    func setShown(_ shown: Bool, animated: Bool) {
        isUserInteractionEnabled = shown
        accessibilityElementsHidden = !shown
        UIView.animate(withDuration: animated ? 0.25 : 0, delay: 0, options: [.beginFromCurrentState]) {
            self.alpha = shown ? 1 : 0
        }
    }

    /// Only the buttons are UI: the gaps between them are the page's.
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard let hit = super.hitTest(point, with: event) else { return nil }
        return buttons.contains(where: { hit.isDescendant(of: $0) }) ? hit : nil
    }

    private func makeButton() -> PageActionButton {
        let button = PageActionButton()
        button.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            button.heightAnchor.constraint(equalToConstant: Self.buttonHeight),
            button.widthAnchor.constraint(greaterThanOrEqualToConstant: Self.buttonHeight)
        ])
        // A symbol alone fills a circle, not more.
        button.setContentHuggingPriority(.required, for: .horizontal)
        button.addAction(UIAction { [weak self, weak button] _ in
            guard let self, let button else { return }
            self.onSelect?(button.actionID, button)
        }, for: .primaryActionTriggered)
        return button
    }
}

private final class PageActionButton: UIButton {
    private(set) var actionID = ""

    func apply(_ action: NativePageAction) {
        actionID = action.id
        configuration = Self.configuration(for: action)
        // Prominent glass takes its color from the tint: the web's action
        // color, black in light mode and white in dark mode.
        tintColor = action.highlighted ? .label : nil
        isEnabled = !action.disabled
        accessibilityLabel = action.label
    }

    private static func configuration(for action: NativePageAction) -> UIButton.Configuration {
        var configuration: UIButton.Configuration
        if #available(iOS 26.0, *) {
            configuration = action.highlighted ? .prominentGlass() : .glass()
        } else {
            configuration = action.highlighted ? .filled() : .gray()
        }
        configuration.cornerStyle = .capsule
        configuration.baseForegroundColor = action.highlighted ? .systemBackground : .label
        configuration.image = action.symbol.flatMap(UIImage.symbolOrAsset(named:))
        configuration.preferredSymbolConfigurationForImage =
            UIImage.SymbolConfiguration(pointSize: 20, weight: .medium)
        configuration.imagePadding = 6
        if let title = action.title {
            var attributes = AttributeContainer()
            attributes.font = UIFont.systemFont(ofSize: 17, weight: .medium)
            configuration.attributedTitle = AttributedString(title, attributes: attributes)
            configuration.contentInsets = NSDirectionalEdgeInsets(top: 0, leading: 20, bottom: 0, trailing: 20)
        } else {
            configuration.contentInsets = .zero
        }
        return configuration
    }
}
