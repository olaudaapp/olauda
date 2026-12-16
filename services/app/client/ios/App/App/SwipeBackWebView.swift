import UIKit
import WebKit

/// The app's web view. A swipe back within the page (SwipeBackPlugin) holds
/// the page's drawing until WebKit's animation ends, so what the page last
/// drew is the page swiped away. WebKit takes its snapshot of the page before
/// away right then, which let that page flash for a frame before the step was
/// drawn. A copy of the snapshot stays until the page has drawn it.
final class SwipeBackWebView: WKWebView {
    /// WebKit's names for the views of its swipe.
    private static let transitionName = "SwipeTransitionContainer"
    private static let snapshotName = "SwipeSnapshot"

    private var itemBeforeSwipe: WKBackForwardListItem?

    override func didAddSubview(_ subview: UIView) {
        super.didAddSubview(subview)
        if subview.layer.name == Self.transitionName {
            itemBeforeSwipe = backForwardList.currentItem
        }
    }

    override func willRemoveSubview(_ subview: UIView) {
        super.willRemoveSubview(subview)
        // A swipe let go never held the page's drawing.
        guard subview.layer.name == Self.snapshotName,
              backForwardList.currentItem !== itemBeforeSwipe else { return }
        coverUntilDrawn(with: subview)
    }

    private func coverUntilDrawn(with snapshot: UIView) {
        let cover = UIView(frame: snapshot.frame)
        cover.isUserInteractionEnabled = false
        cover.backgroundColor = snapshot.backgroundColor
        cover.layer.contents = snapshot.layer.contents
        cover.layer.contentsGravity = snapshot.layer.contentsGravity
        cover.layer.contentsScale = snapshot.layer.contentsScale
        addSubview(cover)
        // The page's second frame from now: the first draws the step, and by
        // the second it has reached the screen.
        callAsyncJavaScript(
            "await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))",
            in: nil,
            in: .defaultClient
        ) { _ in
            cover.removeFromSuperview()
        }
    }
}
