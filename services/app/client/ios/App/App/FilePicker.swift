import PhotosUI
import UIKit
import UniformTypeIdentifiers

/// The system's pickers for files to upload, offered like the web view's own
/// picker offers them: a new photo, the photo library or files. Picked files
/// are copied into a folder of their own in the temporary directory, which the
/// web view reads them from; the next pick clears the last one's.
final class FilePicker: NSObject {
    struct Picked {
        let url: URL
        let name: String
        let mimeType: String
    }

    /// What the web app's picker accepts (src/modules/tasks/utils/acceptedFiles.ts).
    private static let documentTypes: [UTType] = [.image, .pdf] + [
        "org.openxmlformats.wordprocessingml.document",
        "org.openxmlformats.presentationml.presentation",
        "org.openxmlformats.spreadsheetml.sheet"
    ].compactMap { UTType($0) }

    private static let root = FileManager.default.temporaryDirectory
        .appendingPathComponent("picked", isDirectory: true)

    private let presenter: UIViewController
    private let completion: ([Picked]) -> Void
    private let folder = FilePicker.root.appendingPathComponent(UUID().uuidString, isDirectory: true)
    private var finished = false

    init(presenter: UIViewController, completion: @escaping ([Picked]) -> Void) {
        self.presenter = presenter
        self.completion = completion
    }

    func start() {
        try? FileManager.default.removeItem(at: Self.root)

        let sheet = UIAlertController(title: nil, message: nil, preferredStyle: .actionSheet)
        if UIImagePickerController.isSourceTypeAvailable(.camera) {
            sheet.addAction(UIAlertAction(
                title: NSLocalizedString("Take Photo", comment: "Picking files to upload: the camera"),
                style: .default
            ) { _ in self.showCamera() })
        }
        sheet.addAction(UIAlertAction(
            title: NSLocalizedString("Photo Library", comment: "Picking files to upload: the photos"),
            style: .default
        ) { _ in self.showPhotoLibrary() })
        sheet.addAction(UIAlertAction(
            title: NSLocalizedString("Choose Files", comment: "Picking files to upload: the Files app"),
            style: .default
        ) { _ in self.showDocuments() })
        // Also runs when a popover (iPad) is dismissed by tapping outside it.
        sheet.addAction(UIAlertAction(
            title: NSLocalizedString("Cancel", comment: "Picking files to upload: picks nothing"),
            style: .cancel
        ) { _ in self.finish([]) })

        if let popover = sheet.popoverPresentationController {
            let view = presenter.view!
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
            popover.permittedArrowDirections = []
        }
        topPresenter.present(sheet, animated: true)
    }

    private var topPresenter: UIViewController {
        var top = presenter
        while let presented = top.presentedViewController { top = presented }
        return top
    }

    private func finish(_ files: [Picked]) {
        guard !finished else { return }
        finished = true
        completion(files)
    }

    /// Copies a picked file into this pick's folder; nil when that fails.
    private func keep(_ source: URL, as suggestedName: String? = nil) -> Picked? {
        let ext = source.pathExtension
        var name = suggestedName ?? source.deletingPathExtension().lastPathComponent
        if !ext.isEmpty { name += ".\(ext)" }
        let fileManager = FileManager.default
        do {
            let directory = folder.appendingPathComponent(UUID().uuidString, isDirectory: true)
            try fileManager.createDirectory(at: directory, withIntermediateDirectories: true)
            let target = directory.appendingPathComponent(name)
            try fileManager.copyItem(at: source, to: target)
            let mimeType = UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
            return Picked(url: target, name: name, mimeType: mimeType)
        } catch {
            return nil
        }
    }

    private func showCamera() {
        let camera = UIImagePickerController()
        camera.sourceType = .camera
        camera.mediaTypes = [UTType.image.identifier]
        camera.delegate = self
        topPresenter.present(camera, animated: true)
    }

    private func showPhotoLibrary() {
        var configuration = PHPickerConfiguration()
        configuration.filter = .images
        configuration.selectionLimit = 0
        // HEIC photos arrive as JPEG, which every browser shows.
        configuration.preferredAssetRepresentationMode = .compatible
        let library = PHPickerViewController(configuration: configuration)
        library.delegate = self
        topPresenter.present(library, animated: true)
    }

    private func showDocuments() {
        let documents = UIDocumentPickerViewController(forOpeningContentTypes: Self.documentTypes, asCopy: true)
        documents.allowsMultipleSelection = true
        documents.delegate = self
        topPresenter.present(documents, animated: true)
    }
}

extension FilePicker: UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    func imagePickerController(
        _ picker: UIImagePickerController,
        didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
        picker.dismiss(animated: true)
        let image = info[.originalImage] as? UIImage
        guard let data = image?.jpegData(compressionQuality: 0.9) else {
            finish([])
            return
        }
        let photo = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID().uuidString).jpg")
        defer { try? FileManager.default.removeItem(at: photo) }
        guard (try? data.write(to: photo)) != nil, let picked = keep(photo, as: "photo") else {
            finish([])
            return
        }
        finish([picked])
    }

    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true)
        finish([])
    }
}

extension FilePicker: PHPickerViewControllerDelegate {
    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        var picked: [Int: Picked] = [:]
        let lock = NSLock()
        let group = DispatchGroup()
        for (position, result) in results.enumerated() {
            let provider = result.itemProvider
            group.enter()
            provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
                // The file is gone once this returns, so it is copied here.
                if let url, let file = self.keep(url, as: provider.suggestedName) {
                    lock.lock()
                    picked[position] = file
                    lock.unlock()
                }
                group.leave()
            }
        }
        group.notify(queue: .main) {
            self.finish(picked.keys.sorted().compactMap { picked[$0] })
        }
    }
}

extension FilePicker: UIDocumentPickerDelegate {
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finish(urls.compactMap { keep($0) })
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finish([])
    }
}
