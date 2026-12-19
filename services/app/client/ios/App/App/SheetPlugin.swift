import Capacitor
import SwiftUI
import UIKit

/// Shows the web app's help (BaseHelpModal, src/common/utils/nativeSheet.ts)
/// as the system's own sheet. `showHelp` resolves once the sheet has closed.
@objc(SheetPlugin)
public class SheetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SheetPlugin"
    public let jsName = "Sheet"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showHelp", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dismiss", returnType: CAPPluginReturnNone)
    ]

    /// The sheet on screen and the call waiting for it to close. Only touched
    /// on the main thread.
    private var presented: UIViewController?
    private var pending: CAPPluginCall?

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": true])
    }

    @objc func showHelp(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? ""
        let description = call.getString("description")
        let sections = (call.getArray("sections") as? [[String: Any]] ?? []).map {
            HelpSheet.Section(
                title: $0["title"] as? String ?? "",
                text: $0["text"] as? String ?? ""
            )
        }

        DispatchQueue.main.async {
            let content = UIHostingController(
                rootView: HelpSheet(description: description, sections: sections)
            )
            self.presentSheet(content, title: title, for: call)
        }
    }

    /// Closes the sheet, as when the web app closes its dialog for a reason of
    /// its own.
    @objc func dismiss(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.close()
        }
    }

    // MARK: Presenting

    private func presentSheet(_ content: UIViewController, title: String, for call: CAPPluginCall) {
        content.title = title
        // The title as the page's heading, as the system's own sheets of
        // information show it; it shrinks into the bar once scrolled.
        content.navigationItem.largeTitleDisplayMode = .always
        content.navigationItem.rightBarButtonItem = UIBarButtonItem(
            systemItem: .close,
            primaryAction: UIAction { [weak self] _ in self?.close() }
        )
        let navigation = UINavigationController(rootViewController: content)
        navigation.navigationBar.prefersLargeTitles = true
        if let sheet = navigation.sheetPresentationController {
            sheet.detents = [.medium(), .large()]
            sheet.prefersGrabberVisible = true
            sheet.prefersScrollingExpandsWhenScrolledToEdge = true
        }
        navigation.presentationController?.delegate = self

        // A sheet replaces the one before it.
        if let previous = presented {
            finish()
            previous.dismiss(animated: false)
        }
        guard let host = topController() else {
            call.reject("Nothing to present from")
            return
        }
        presented = navigation
        pending = call
        host.present(navigation, animated: true)
    }

    /// The controller on top, which the shell's own controller may have
    /// presented something above.
    private func topController() -> UIViewController? {
        var top = bridge?.viewController?.view.window?.rootViewController
        while let next = top?.presentedViewController, !next.isBeingDismissed {
            top = next
        }
        return top
    }

    private func close() {
        guard let controller = presented else { return }
        finish()
        controller.dismiss(animated: true)
    }

    private func finish() {
        guard let call = pending else { return }
        pending = nil
        presented = nil
        call.resolve()
    }
}

extension SheetPlugin: UIAdaptivePresentationControllerDelegate {
    /// Swiped down.
    public func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        guard presentationController.presentedViewController === presented else { return }
        finish()
    }
}

/// Help as BaseHelpModal shows it: an introduction, then titled sections.
private struct HelpSheet: View {
    struct Section: Identifiable {
        let id = UUID()
        let title: String
        let text: String
    }

    let description: String?
    let sections: [Section]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                if let description {
                    Text(Self.formatted(description))
                }
                ForEach(sections) { section in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(section.title)
                            .font(.title3.weight(.semibold))
                            .accessibilityAddTraits(.isHeader)
                        Text(Self.formatted(section.text))
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal)
            .padding(.bottom)
        }
    }

    /// The translations mark words with <strong> or <b> and nothing else
    /// (src/i18n/locales), which become bold here.
    static func formatted(_ html: String) -> AttributedString {
        let markdown = html
            .replacingOccurrences(of: #"</?(strong|b)>"#, with: "**", options: .regularExpression)
        let options = AttributedString.MarkdownParsingOptions(
            interpretedSyntax: .inlineOnlyPreservingWhitespace
        )
        return (try? AttributedString(markdown: markdown, options: options)) ?? AttributedString(html)
    }
}
