import AuthenticationServices
import Capacitor
import SafariServices
import UIKit

/// Opens a page of the authorization server in the system's browser for
/// signing in and hands back the link it returns to: a sign-in's code, or the
/// outcome of an account action (src/api/nativeSession.ts).
///
/// From iOS 17.4 on, ASWebAuthenticationSession takes the app's own https
/// link straight back, without asking whether to open the app. Earlier
/// versions show the page in Safari, and the link arrives as a Universal
/// Link once the user follows it.
@objc(AuthSessionPlugin)
public class AuthSessionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AuthSessionPlugin"
    public let jsName = "AuthSession"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise)
    ]

    private var pendingCall: CAPPluginCall?
    private var session: ASWebAuthenticationSession?
    private var safari: SFSafariViewController?
    private var callbackHost = ""
    private var callbackPath = ""

    override public func load() {
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleUniversalLink(_:)),
            name: .capacitorOpenUniversalLink,
            object: nil
        )
    }

    @objc func start(_ call: CAPPluginCall) {
        guard let address = call.getString("url"), let url = URL(string: address),
              let host = call.getString("host"), let path = call.getString("path")
        else {
            call.reject("url, host and path are required")
            return
        }

        DispatchQueue.main.async {
            // A browser still open belongs to a request the app gave up on.
            self.finish(with: nil)
            self.pendingCall = call
            self.callbackHost = host
            self.callbackPath = path

            if #available(iOS 17.4, *) {
                self.startSession(url: url)
            } else {
                self.startSafari(url: url)
            }
        }
    }

    @available(iOS 17.4, *)
    private func startSession(url: URL) {
        let session = ASWebAuthenticationSession(
            url: url,
            callback: .https(host: callbackHost, path: callbackPath)
        ) { [weak self] callbackURL, _ in
            // A cancel arrives as an error without a link.
            DispatchQueue.main.async { self?.finish(with: callbackURL) }
        }
        session.presentationContextProvider = self
        // Share Safari's session so Google/Apple sign-in and account actions
        // work without re-entering credentials; nativeSession.ts passes
        // prompt=login after sign-out so a previous session isn't reused.
        session.prefersEphemeralWebBrowserSession = false
        self.session = session
        if !session.start() {
            finish(with: nil)
        }
    }

    private func startSafari(url: URL) {
        let safari = SFSafariViewController(url: url)
        safari.delegate = self
        self.safari = safari
        bridge?.viewController?.present(safari, animated: true)
    }

    @objc private func handleUniversalLink(_ notification: Notification) {
        guard let object = notification.object as? [String: Any],
              let url = object["url"] as? URL,
              url.host == callbackHost, url.path == callbackPath
        else { return }

        DispatchQueue.main.async {
            guard self.safari != nil else { return }
            self.finish(with: url)
        }
    }

    private func finish(with url: URL?) {
        session?.cancel()
        session = nil
        safari?.dismiss(animated: true)
        safari = nil

        guard let call = pendingCall else { return }
        pendingCall = nil
        call.resolve(["url": url?.absoluteString ?? NSNull()])
    }
}

extension AuthSessionPlugin: ASWebAuthenticationPresentationContextProviding {
    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}

extension AuthSessionPlugin: SFSafariViewControllerDelegate {
    public func safariViewControllerDidFinish(_ controller: SFSafariViewController) {
        finish(with: nil)
    }
}
