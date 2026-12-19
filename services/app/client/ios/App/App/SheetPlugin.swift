import Capacitor
import SwiftUI
import UIKit

/// Shows the web app's dialogs that hold nothing but text as the system's own
/// (src/common/utils/nativeSheet.ts): a help text as a sheet, a list of facts
/// as a sheet of grouped rows, a question as an alert. Each call resolves once
/// what it showed has closed, with the `action` the user picked, if any.
/// Anything with a field, a switch or a picture stays a web dialog.
@objc(SheetPlugin)
public class SheetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SheetPlugin"
    public let jsName = "Sheet"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showHelp", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showDetails", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showAlert", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dismiss", returnType: CAPPluginReturnNone)
    ]

    /// What is on screen and the call waiting for it to close. Only touched on
    /// the main thread.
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
            let content = HelpSheet(description: description, sections: sections)
            self.presentSheet(UIHostingController(rootView: content), title: title, for: call)
        }
    }

    @objc func showDetails(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? ""
        let fields = (call.getArray("fields") as? [[String: Any]] ?? []).map { field in
            DetailsSheet.Field(
                label: field["label"] as? String ?? "",
                values: (field["values"] as? [[String: Any]] ?? []).map {
                    DetailsSheet.Value(
                        text: $0["text"] as? String ?? "",
                        note: $0["note"] as? String,
                        muted: $0["muted"] as? Bool ?? false,
                        action: $0["action"] as? String
                    )
                }
            )
        }

        DispatchQueue.main.async {
            // The plugin lives as long as the app, so holding it is no cycle.
            let content = DetailsSheet(fields: fields) { action in
                self.close(picking: action)
            }
            self.presentSheet(UIHostingController(rootView: content), title: title, for: call)
        }
    }

    @objc func showAlert(_ call: CAPPluginCall) {
        let title = call.getString("title")
        let message = call.getString("message")
        let actions = call.getArray("actions") as? [[String: Any]] ?? []

        DispatchQueue.main.async {
            let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
            for action in actions {
                let id = action["id"] as? String ?? ""
                let style: UIAlertAction.Style
                switch action["style"] as? String {
                case "destructive": style = .destructive
                case "cancel": style = .cancel
                default: style = .default
                }
                let alertAction = UIAlertAction(title: action["title"] as? String, style: style) { _ in
                    // The alert has closed by the time its action runs.
                    self.finish(picking: style == .cancel ? nil : id)
                }
                alert.addAction(alertAction)
                if action["preferred"] as? Bool == true {
                    alert.preferredAction = alertAction
                }
            }
            self.present(alert, for: call)
        }
    }

    /// Closes what the plugin shows, as when the web app closes its dialog
    /// for a reason of its own; the waiting call resolves without an action.
    @objc func dismiss(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.close(picking: nil)
        }
    }

    // MARK: Presenting

    private func presentSheet(_ content: UIViewController, title: String, for call: CAPPluginCall) {
        content.title = title
        content.navigationItem.rightBarButtonItem = UIBarButtonItem(
            systemItem: .close,
            primaryAction: UIAction { [weak self] _ in self?.close(picking: nil) }
        )
        let navigation = UINavigationController(rootViewController: content)
        navigation.navigationBar.prefersLargeTitles = false
        if let sheet = navigation.sheetPresentationController {
            sheet.detents = [.medium(), .large()]
            sheet.prefersGrabberVisible = true
            sheet.prefersScrollingExpandsWhenScrolledToEdge = true
        }
        navigation.presentationController?.delegate = self
        present(navigation, for: call)
    }

    private func present(_ controller: UIViewController, for call: CAPPluginCall) {
        // A dialog replaces the one before it, which counts as dismissed.
        if let previous = presented {
            finish(picking: nil)
            previous.dismiss(animated: false)
        }
        guard let host = topController() else {
            call.reject("Nothing to present from")
            return
        }
        presented = controller
        pending = call
        host.present(controller, animated: true)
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

    private func close(picking action: String?) {
        guard let controller = presented else { return }
        finish(picking: action)
        controller.dismiss(animated: true)
    }

    private func finish(picking action: String?) {
        guard let call = pending else { return }
        pending = nil
        presented = nil
        if let action {
            call.resolve(["action": action])
        } else {
            call.resolve()
        }
    }
}

extension SheetPlugin: UIAdaptivePresentationControllerDelegate {
    /// Swiped down.
    public func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        guard presentationController.presentedViewController === presented else { return }
        finish(picking: nil)
    }
}

// MARK: - Content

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
            VStack(alignment: .leading, spacing: 20) {
                if let description {
                    Text(Self.formatted(description))
                }
                ForEach(sections) { section in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(section.title).font(.headline)
                        Text(Self.formatted(section.text))
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding()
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

/// Facts in grouped rows, one group per label, as the system's own About
/// pages list them. A value with an `action` is a row the user can tap.
private struct DetailsSheet: View {
    struct Field: Identifiable {
        let id = UUID()
        let label: String
        let values: [Value]
    }

    struct Value: Identifiable {
        let id = UUID()
        let text: String
        let note: String?
        let muted: Bool
        let action: String?
    }

    let fields: [Field]
    let pick: (String) -> Void

    var body: some View {
        List {
            ForEach(fields) { field in
                Section(field.label) {
                    ForEach(field.values) { value in
                        if let action = value.action {
                            Button { pick(action) } label: {
                                HStack {
                                    row(value)
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                        .font(.footnote.weight(.semibold))
                                        .foregroundStyle(.tertiary)
                                }
                            }
                            .foregroundStyle(.primary)
                        } else {
                            row(value)
                        }
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
    }

    private func row(_ value: Value) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(value.text)
                .foregroundStyle(value.muted ? .secondary : .primary)
            if let note = value.note {
                Text(note)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
    }
}
