import Capacitor
import UIKit

extension CAPPlugin {
    /// The controller on top, which the shell's own controller may have
    /// presented something above: what a plugin presents its own from.
    func topController() -> UIViewController? {
        var top = bridge?.viewController?.view.window?.rootViewController
        while let next = top?.presentedViewController, !next.isBeingDismissed {
            top = next
        }
        return top
    }
}
