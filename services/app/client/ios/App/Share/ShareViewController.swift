import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private let spinner = UIActivityIndicatorView(style: .large)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        spinner.center = view.center
        spinner.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(spinner)
        spinner.startAnimating()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard spinner.isAnimating else { return }
        guard let items = extensionContext?.inputItems as? [NSExtensionItem],
              let group = Bundle.main.object(forInfoDictionaryKey: "ShareGroup") as? String,
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
        else {
            finish("share.unreadable")
            return
        }
        let providers = items.flatMap { $0.attachments ?? [] }
        let root = container.appendingPathComponent("Library/Caches/Shared", isDirectory: true)
        let staging = root.appendingPathComponent(UUID().uuidString, isDirectory: false)
        Task {
            do {
                guard (1...12).contains(providers.count) else { throw CocoaError(.fileReadUnsupportedScheme) }
                for (index, provider) in providers.enumerated() {
                    try await Self.copyFile(provider, into: staging.appendingPathComponent(String(index)))
                }
                // The app can only see complete selections, even if it resumes during a copy.
                try FileManager.default.moveItem(at: staging, to: staging.appendingPathExtension("ready"))
                finish("share.ready")
            } catch {
                try? FileManager.default.removeItem(at: staging)
                finish("share.unreadable")
            }
        }
    }

    private static func copyFile(_ provider: NSItemProvider, into folder: URL) async throws {
        let types: [UTType] = [.image, .pdf] + [
            "org.openxmlformats.wordprocessingml.document",
            "org.openxmlformats.presentationml.presentation",
            "org.openxmlformats.spreadsheetml.sheet"
        ].compactMap { UTType($0) }
        guard let type = provider.registeredTypeIdentifiers.compactMap({ UTType($0) }).first(where: { candidate in
            types.contains { candidate.conforms(to: $0) }
        }) else { throw CocoaError(.fileReadUnknown) }

        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            // The provider only guarantees access until its completion handler returns.
            provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { source, error in
                do {
                    if let error { throw error }
                    guard let source else { throw CocoaError(.fileReadUnknown) }
                    let info = try source.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
                    guard info.isRegularFile == true, let size = info.fileSize, size <= 32 * 1024 * 1024
                    else { throw CocoaError(.fileReadTooLarge) }
                    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                    var target = folder.appendingPathComponent(source.lastPathComponent)
                    if target.pathExtension.isEmpty, let ext = type.preferredFilenameExtension {
                        target.appendPathExtension(ext)
                    }
                    try FileManager.default.copyItem(at: source, to: target)
                    continuation.resume()
                } catch {
                    continuation.resume(throwing: error)
                }
            }
        }
    }

    private func finish(_ key: String) {
        spinner.stopAnimating()
        let alert = UIAlertController(title: "Olauda", message: NSLocalizedString(key, comment: ""), preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: NSLocalizedString("share.done", comment: ""), style: .default) { _ in
            self.extensionContext?.completeRequest(returningItems: nil)
        })
        present(alert, animated: true)
    }
}
