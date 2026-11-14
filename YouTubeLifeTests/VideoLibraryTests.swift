import XCTest
@testable import YouTubeLife

final class VideoLibraryTests: XCTestCase {
    func testCanonicalLinksAndRejectsUnrelatedHosts() {
        let id = "dQw4w9WgXcQ"
        for input in [id, "https://youtu.be/\(id)?t=9", "https://m.youtube.com/watch?v=\(id)", "https://youtube.com/shorts/\(id)"] {
            XCTAssertEqual(SavedVideo.from(input)?.id, id)
        }
        for input in ["https://youtube.com.evil.example/watch?v=\(id)", "https://example.com/watch?v=\(id)", "javascript:alert(1)", "https://youtu.be/short", "https://youtube.com/watch?v=bad"] {
            XCTAssertNil(SavedVideo.from(input))
        }
    }

    func testPersistenceDeduplicationAndSeparateLists() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let file = directory.appendingPathComponent("lists.json")
        let store = VideoLibrary(file: file)
        let first = SavedVideo.from("dQw4w9WgXcQ", title: "Primeiro")!
        let second = SavedVideo.from("abcdefghijk", title: "Segundo")!
        XCTAssertTrue(try store.add(first, to: " Minha lista "))
        XCTAssertFalse(try store.add(first, to: "Minha lista"))
        XCTAssertTrue(try store.add(second, to: "Minha lista"))
        XCTAssertTrue(try store.add(first, to: "Ver mais tarde"))
        let reopened = VideoLibrary(file: file)
        XCTAssertEqual(reopened.lists["Minha lista"]?.count, 2)
        try reopened.remove(from: "Minha lista", offsets: IndexSet(integer: 0))
        XCTAssertEqual(VideoLibrary(file: file).lists["Minha lista"], [second])
        XCTAssertEqual(reopened.lists["Ver mais tarde"], [first])
        XCTAssertThrowsError(try reopened.add(first, to: "   "))
    }

    func testCorruptFileIsPreserved() throws {
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: file) }
        let original = Data("arquivo inválido".utf8)
        try original.write(to: file)
        let store = VideoLibrary(file: file)
        XCTAssertNotNil(store.errorMessage)
        XCTAssertThrowsError(try store.add(SavedVideo.from("abcdefghijk")!, to: "Minha lista"))
        XCTAssertEqual(try Data(contentsOf: file), original)
    }
}
