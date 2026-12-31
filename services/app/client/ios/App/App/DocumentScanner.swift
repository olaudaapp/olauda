import UIKit
import VisionKit

/// VisionKit's document camera, for pages of a worksheet or a handout: the
/// system finds each page, straightens and cleans it up. The pages of one scan
/// become one PDF, written into a folder of its own in the temporary directory,
/// which the web view reads it from; the next scan clears the last one's.
final class DocumentScanner: NSObject {
    enum Outcome {
        case scanned(FilePicker.Picked)
        case cancelled
        case failed
    }

    static var isSupported: Bool { VNDocumentCameraViewController.isSupported }

    /// A4's width in points: pages keep their shape, at a size PDF viewers
    /// open at a readable zoom.
    private static let pageWidth: CGFloat = 595
    /// The longer side of a page in pixels, the same as for a photo
    /// (`imageConversion.ts`). At the camera's full size, a few pages are
    /// already more than one file may hold.
    private static let maxDimension: CGFloat = 2048
    private static let root = FileManager.default.temporaryDirectory
        .appendingPathComponent("scanned", isDirectory: true)

    private let presenter: UIViewController
    private let completion: (Outcome) -> Void
    private var finished = false

    init(presenter: UIViewController, completion: @escaping (Outcome) -> Void) {
        self.presenter = presenter
        self.completion = completion
    }

    func start() {
        try? FileManager.default.removeItem(at: Self.root)
        let camera = VNDocumentCameraViewController()
        camera.delegate = self
        var top = presenter
        while let presented = top.presentedViewController { top = presented }
        top.present(camera, animated: true)
    }

    private func finish(_ outcome: Outcome) {
        guard !finished else { return }
        finished = true
        completion(outcome)
    }

    private static func jpeg(of page: UIImage) -> Data? {
        let longerSide = max(page.size.width, page.size.height) * page.scale
        let factor = min(1, maxDimension / longerSide) * page.scale
        let size = CGSize(
            width: (page.size.width * factor).rounded(),
            height: (page.size.height * factor).rounded()
        )
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format)
            .jpegData(withCompressionQuality: 0.8) { context in
                context.cgContext.interpolationQuality = .high
                page.draw(in: CGRect(origin: .zero, size: size))
            }
    }

    private static func writePDF(of scan: VNDocumentCameraScan) -> FilePicker.Picked? {
        guard scan.pageCount > 0 else { return nil }
        let name = NSLocalizedString("Scan", comment: "File name of scanned pages") + ".pdf"
        let folder = root.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let target = folder.appendingPathComponent(name)
        let renderer = UIGraphicsPDFRenderer(bounds: .zero)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try renderer.writePDF(to: target) { context in
                for index in 0..<scan.pageCount {
                    // Lets go of each page's pixels before the next one's.
                    autoreleasepool {
                        // Drawn from JPEG data, the PDF embeds the JPEG as it
                        // is rather than the page's uncompressed pixels.
                        guard let data = jpeg(of: scan.imageOfPage(at: index)),
                              let page = UIImage(data: data)
                        else { return }
                        let bounds = CGRect(
                            x: 0,
                            y: 0,
                            width: pageWidth,
                            height: pageWidth * page.size.height / page.size.width
                        )
                        context.beginPage(withBounds: bounds, pageInfo: [:])
                        page.draw(in: bounds)
                    }
                }
            }
        } catch {
            return nil
        }
        return FilePicker.Picked(url: target, name: name, mimeType: "application/pdf")
    }
}

extension DocumentScanner: VNDocumentCameraViewControllerDelegate {
    func documentCameraViewController(
        _ controller: VNDocumentCameraViewController,
        didFinishWith scan: VNDocumentCameraScan
    ) {
        controller.dismiss(animated: true)
        DispatchQueue.global(qos: .userInitiated).async {
            let file = Self.writePDF(of: scan)
            DispatchQueue.main.async { self.finish(file.map(Outcome.scanned) ?? .failed) }
        }
    }

    func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        controller.dismiss(animated: true)
        finish(.cancelled)
    }

    func documentCameraViewController(
        _ controller: VNDocumentCameraViewController,
        didFailWithError error: Error
    ) {
        controller.dismiss(animated: true)
        finish(.failed)
    }
}
