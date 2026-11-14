import Foundation
import Combine

struct SavedVideo: Codable, Identifiable, Equatable {
    let id: String
    let title: String
    var url: URL { URL(string: "https://www.youtube.com/watch?v=\(id)")! }

    static func from(_ input: String, title: String = "") -> SavedVideo? {
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        var id: String?
        if validID(text) { id = text }
        else if let parts = URLComponents(string: text),
                ["https", "http"].contains(parts.scheme?.lowercased() ?? ""),
                let host = parts.host?.lowercased() {
            let path = parts.path.split(separator: "/").map(String.init)
            if host == "youtu.be" { id = path.first }
            else if host == "youtube.com" || host.hasSuffix(".youtube.com") {
                if let first = path.first, ["shorts", "embed", "live"].contains(first), path.count == 2 {
                    id = path[1]
                } else if parts.path == "/watch" {
                    id = parts.queryItems?.first(where: { $0.name == "v" })?.value
                }
            }
        }
        guard let id, validID(id) else { return nil }
        let name = title.trimmingCharacters(in: .whitespacesAndNewlines)
        return SavedVideo(id: id, title: name.isEmpty ? "Vídeo \(id)" : name)
    }

    private static func validID(_ id: String) -> Bool {
        id.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil
    }
}

enum LibraryFailure: LocalizedError {
    case emptyName
    case unreadable
    var errorDescription: String? {
        switch self {
        case .emptyName: return "Digite um nome para a lista."
        case .unreadable: return "Não foi possível ler suas listas. O arquivo foi preservado; tente abrir o aplicativo novamente."
        }
    }
}

final class VideoLibrary: ObservableObject {
    @Published private(set) var lists: [String: [SavedVideo]] = [:]
    @Published var errorMessage: String?
    private let file: URL
    private var readable = true
    var names: [String] { lists.keys.sorted { $0.localizedStandardCompare($1) == .orderedAscending } }

    init(file: URL? = nil) {
        self.file = file ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("YouTubeLife/lists-v1.json")
        do {
            let data = try Data(contentsOf: self.file)
            lists = try JSONDecoder().decode([String: [SavedVideo]].self, from: data)
        } catch let error as NSError where error.domain == NSCocoaErrorDomain && error.code == NSFileReadNoSuchFileError {
            lists = [:]
        } catch {
            readable = false
            errorMessage = LibraryFailure.unreadable.localizedDescription
        }
    }

    @discardableResult
    func add(_ video: SavedVideo, to rawName: String) throws -> Bool {
        let name = rawName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { throw LibraryFailure.emptyName }
        guard readable else { throw LibraryFailure.unreadable }
        var updated = lists
        var videos = updated[name, default: []]
        guard !videos.contains(where: { $0.id == video.id }) else { return false }
        videos.append(video)
        updated[name] = videos
        try persist(updated)
        return true
    }

    func remove(from name: String, offsets: IndexSet) throws {
        var updated = lists
        guard var videos = updated[name] else { return }
        for index in offsets.sorted(by: >) where videos.indices.contains(index) { videos.remove(at: index) }
        updated[name] = videos
        try persist(updated)
    }

    private func persist(_ value: [String: [SavedVideo]]) throws {
        guard readable else { throw LibraryFailure.unreadable }
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        let data = try JSONEncoder().encode(value)
        try data.write(to: file, options: .atomic)
        lists = value
    }
}
