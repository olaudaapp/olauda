import Capacitor
import SafariServices
import UIKit
import WebKit

/// Opens the web links of a page over the app instead of leaving it for the
/// browser, which is what Capacitor does with them. A link another app claims,
/// such as a video's, opens there; every other one shows in Safari's own view,
/// the homepage's help and terms in a sheet.
/// It has no methods: the web view asks every plugin about each navigation.
/// Links of other kinds (mail, phone, calendars) stay Capacitor's to hand over.
@objc(ExternalLinkPlugin)
public class ExternalLinkPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ExternalLinkPlugin"
    public let jsName = "ExternalLink"
    public let pluginMethods: [CAPPluginMethod] = []

    private static let homepageHost = "olauda.com"

    /// `true` keeps the web view where it is, `nil` leaves the decision to
    /// Capacitor.
    override public func shouldOverrideLoad(_ navigationAction: WKNavigationAction) -> NSNumber? {
        guard let url = navigationAction.request.url,
              let scheme = url.scheme?.lowercased(), ["http", "https"].contains(scheme),
              navigationAction.targetFrame?.isMainFrame != false,
              let config = bridge?.config,
              !url.absoluteString.hasPrefix(config.serverURL.absoluteString)
        else { return nil }

        open(url)
        return true
    }

    private func open(_ url: URL) {
        UIApplication.shared.open(url, options: [.universalLinksOnly: true]) { [weak self] opened in
            guard !opened, let presenter = self?.topController() else { return }
            let safari = SFSafariViewController(url: url)
            // Apple keeps the sheet for an app's own documents and wants
            // websites shown full screen.
            if url.host == Self.homepageHost {
                safari.modalPresentationStyle = .pageSheet
            }
            presenter.present(safari, animated: true)
        }
    }
}
