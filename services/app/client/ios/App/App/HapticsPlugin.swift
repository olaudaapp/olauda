import Capacitor
import UIKit

/// Plays the haptics of UIKit's own controls for what the user just did
/// (src/common/utils/haptics.ts), so a switch, a step between choices or a
/// swipe passing its point feels the way it does everywhere else on the
/// device. The system decides whether they play: they follow the System
/// Haptics setting and stay quiet where they would disturb.
@objc(HapticsPlugin)
public class HapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HapticsPlugin"
    public let jsName = "Haptics"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "prepare", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "perform", returnType: CAPPluginReturnNone)
    ]

    // Kept rather than made per call: a generator only plays without delay
    // while it is prepared, which it stays for a few seconds.
    private var selection: UISelectionFeedbackGenerator?
    private var impacts: [UIImpactFeedbackGenerator.FeedbackStyle: UIImpactFeedbackGenerator] = [:]

    /// Wakes the Taptic Engine when a gesture that may call for `feedback`
    /// begins, so it plays on the instant the gesture gets there.
    @objc func prepare(_ call: CAPPluginCall) {
        guard let feedback = Feedback(of: call) else { return }

        DispatchQueue.main.async {
            switch feedback.haptic {
            case .selection:
                self.selectionGenerator().prepare()
            case let .impact(style):
                self.impactGenerator(style).prepare()
            }
        }
    }

    @objc func perform(_ call: CAPPluginCall) {
        guard let feedback = Feedback(of: call) else { return }

        // Prepared again right away, for the next step of the same gesture.
        DispatchQueue.main.async {
            switch feedback.haptic {
            case .selection:
                let generator = self.selectionGenerator()
                generator.selectionChanged()
                generator.prepare()
            case let .impact(style):
                let generator = self.impactGenerator(style)
                generator.impactOccurred()
                generator.prepare()
            }
        }
    }

    // Attached to the web view from iOS 17.5 on, a generator plays its
    // feedback through whatever the user touches the app with, an Apple
    // Pencil Pro included.

    private func selectionGenerator() -> UISelectionFeedbackGenerator {
        if let generator = selection { return generator }

        let generator: UISelectionFeedbackGenerator
        if #available(iOS 17.5, *), let view = bridge?.webView {
            generator = UISelectionFeedbackGenerator(view: view)
        } else {
            generator = UISelectionFeedbackGenerator()
        }
        selection = generator
        return generator
    }

    private func impactGenerator(_ style: UIImpactFeedbackGenerator.FeedbackStyle) -> UIImpactFeedbackGenerator {
        if let generator = impacts[style] { return generator }

        let generator: UIImpactFeedbackGenerator
        if #available(iOS 17.5, *), let view = bridge?.webView {
            generator = UIImpactFeedbackGenerator(style: style, view: view)
        } else {
            generator = UIImpactFeedbackGenerator(style: style)
        }
        impacts[style] = generator
        return generator
    }
}

/// What the user should feel, as the web app names it (`HapticFeedback`).
private enum Feedback: String {
    case selection
    case toggleOn
    case toggleOff
    case thresholdActivate
    case thresholdDeactivate
    case longPress
    case dragStart

    init?(of call: CAPPluginCall) {
        self.init(rawValue: call.getString("feedback") ?? "")
    }

    /// The UIKit feedback that plays it: the picker's tick for a step between
    /// choices, a light tap for a switch snapping over or a swipe drawing
    /// back, and a firmer one where something takes hold, as a swipe passing
    /// its point or an item a held finger lifts.
    var haptic: Haptic {
        switch self {
        case .selection:
            return .selection
        case .toggleOn, .toggleOff, .thresholdDeactivate:
            return .impact(.light)
        case .thresholdActivate, .longPress, .dragStart:
            return .impact(.medium)
        }
    }
}

private enum Haptic {
    case selection
    case impact(UIImpactFeedbackGenerator.FeedbackStyle)
}
