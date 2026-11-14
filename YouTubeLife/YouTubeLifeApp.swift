import SwiftUI

@main
struct YouTubeLifeApp: App {
    @StateObject private var library = VideoLibrary()
    var body: some Scene {
        WindowGroup {
            ContentView().environmentObject(library).tint(.red)
        }
    }
}
