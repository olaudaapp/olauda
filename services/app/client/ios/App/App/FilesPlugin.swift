import Capacitor
import QuickLook
import UIKit
import UniformTypeIdentifiers

/// Opens files with the system (src/common/utils/nativeFiles.ts): `preview`
/// shows one in Quick Look, where it can be read, searched, printed and shared,
/// and `share` offers it to the share sheet, which saves it to Photos or Files
/// or hands it to another app. Both download the file first and resolve once it
/// is on screen, so the web app can show that it is loading until then.
/// `shareData` shares a file the web app holds itself.
@objc(FilesPlugin)
public class FilesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FilesPlugin"
    public let jsName = "Files"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "preview", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareData", returnType: CAPPluginReturnPromise)
    ]

    /// Quick Look keeps its data source and delegate weakly. Only touched on the main thread.
    private var previewed: PreviewedFile?

    @objc func preview(_ call: CAPPluginCall) {
        download(for: call) { file in
            guard let presenter = self.topController() else {
                call.reject("Nothing to present from")
                return
            }
            let previewed = PreviewedFile(file)
            let controller = QLPreviewController()
            controller.dataSource = previewed
            controller.delegate = previewed
            self.previewed = previewed
            presenter.present(controller, animated: true) { call.resolve() }
        }
    }

    @objc func share(_ call: CAPPluginCall) {
        download(for: call) { self.presentShareSheet(of: $0, for: call) }
    }

    @objc func shareData(_ call: CAPPluginCall) {
        guard let encoded = call.getString("data"), let data = Data(base64Encoded: encoded),
              let name = call.getString("name") else {
            call.reject("A file needs data and a name")
            return
        }
        do {
            let file = try OpenedFiles.reserve(name)
            try data.write(to: file, options: .completeFileProtection)
            DispatchQueue.main.async { self.presentShareSheet(of: file, for: call) }
        } catch {
            call.reject("Cannot write the file")
        }
    }

    private func presentShareSheet(of file: URL, for call: CAPPluginCall) {
        guard let presenter = topController(), let webView = bridge?.webView else {
            call.reject("Nothing to present from")
            return
        }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.completionWithItemsHandler = { _, _, _, _ in OpenedFiles.clear() }
        // An iPad shows the sheet as a popover, which has to point somewhere.
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = webView
            if let anchor = Self.rect(call.getObject("anchor")) {
                popover.sourceRect = anchor
            } else {
                popover.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
                popover.permittedArrowDirections = []
            }
        }
        presenter.present(sheet, animated: true) { call.resolve() }
    }

    private static func rect(_ object: JSObject?) -> CGRect? {
        func number(_ key: String) -> CGFloat? {
            (object?[key] as? NSNumber).map { CGFloat($0.doubleValue) }
        }
        guard let x = number("x"), let y = number("y"),
              let width = number("width"), let height = number("height") else { return nil }
        return CGRect(x: x, y: y, width: width, height: height)
    }

    /// Downloads the call's file and continues on the main thread, or rejects.
    private func download(for call: CAPPluginCall, then show: @escaping (URL) -> Void) {
        guard let address = call.getString("url"), let url = URL(string: address), url.scheme == "https" || url.scheme == "http"
        else {
            call.reject("A file needs a url")
            return
        }
        let name = call.getString("name")

        URLSession.shared.downloadTask(with: url) { downloaded, response, _ in
            guard let downloaded, let response = response as? HTTPURLResponse, response.statusCode == 200 else {
                call.reject("Cannot download the file")
                return
            }
            do {
                // The download is gone once this handler returns.
                let file = try OpenedFiles.reserve(OpenedFiles.name(name, for: response))
                try FileManager.default.moveItem(at: downloaded, to: file)
                DispatchQueue.main.async { show(file) }
            } catch {
                call.reject("Cannot keep the file")
            }
        }.resume()
    }
}

/// The file Quick Look shows.
private final class PreviewedFile: NSObject, QLPreviewControllerDataSource, QLPreviewControllerDelegate {
    private let file: URL

    init(_ file: URL) {
        self.file = file
    }

    func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }

    func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
        file as NSURL
    }

    func previewControllerDidDismiss(_ controller: QLPreviewController) {
        OpenedFiles.clear()
    }
}

/// Where the files opened lie, each in a folder of its own so it keeps its name,
/// which is what the system shows and saves it under. They stay no longer than
/// they are open.
private enum OpenedFiles {
    private static let root = FileManager.default.temporaryDirectory
        .appendingPathComponent("opened", isDirectory: true)

    static func clear() {
        try? FileManager.default.removeItem(at: root)
    }

    /// A place for a file called `name`; one left from before makes room.
    static func reserve(_ name: String) throws -> URL {
        clear()
        let folder = root.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder.appendingPathComponent(safe(name))
    }

    /// The name the file was uploaded under, with the extension of what was
    /// actually delivered: a photo may have been converted since, and the
    /// system goes by the extension.
    static func name(_ uploaded: String?, for response: HTTPURLResponse) -> String {
        let name = uploaded.flatMap { $0.isEmpty ? nil : $0 } ?? response.suggestedFilename ?? "Olauda"
        guard let type = response.mimeType.flatMap({ UTType(mimeType: $0) }), type != .data,
              let preferred = type.preferredFilenameExtension else { return name }
        let current = (name as NSString).pathExtension
        if let named = UTType(filenameExtension: current), named.conforms(to: type) { return name }
        let isExtension = UTType(filenameExtension: current)?.isDeclared == true
        let base = isExtension ? (name as NSString).deletingPathExtension : name
        return "\(base).\(preferred)"
    }

    private static func safe(_ name: String) -> String {
        let cleaned = name
            .components(separatedBy: CharacterSet(charactersIn: "/:\\").union(.controlCharacters))
            .joined(separator: "-")
        // Room for the longest name a file may have, which counts bytes.
        guard cleaned.utf8.count > 200 else {
            return cleaned.hasPrefix(".") ? "Olauda\(cleaned)" : cleaned
        }
        let ending = (cleaned as NSString).pathExtension
        let base = String((cleaned as NSString).deletingPathExtension.prefix(50))
        return ending.isEmpty ? base : "\(base).\(ending)"
    }
}
