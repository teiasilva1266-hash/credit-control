import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var library: VideoLibrary
    @Environment(\.openURL) private var openURL
    @StateObject private var browser = BrowserModel()
    @State private var query = ""
    @State private var showLibrary = false
    @State private var selectedVideo: SavedVideo?
    @State private var showInfo = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                HStack {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                    TextField("Pesquisar ou colar link do vídeo", text: $query)
                        .submitLabel(.search).autocorrectionDisabled()
                        .onSubmit { browser.search(query) }
                    Button { browser.search(query) } label: { Image(systemName: "arrow.right.circle.fill") }
                        .accessibilityLabel("Pesquisar")
                }
                .padding(12).background(.thinMaterial)
                if browser.loading { ProgressView().frame(maxWidth: .infinity).padding(4) }
                if let message = browser.errorMessage {
                    VStack(spacing: 12) {
                        Text(message).multilineTextAlignment(.center)
                        Button("Recarregar") { browser.errorMessage = nil; browser.webView.reload() }
                    }.padding()
                }
                BrowserView(model: browser)
                HStack {
                    Button { browser.webView.goBack() } label: { Image(systemName: "chevron.left") }
                        .disabled(!browser.canGoBack).accessibilityLabel("Voltar")
                    Spacer()
                    Button { browser.home() } label: { Label("Início", systemImage: "house") }
                    Spacer()
                    Button { showLibrary = true } label: { Label("Listas", systemImage: "list.bullet") }
                    Spacer()
                    Button { selectedVideo = browser.currentVideo } label: { Image(systemName: "ellipsis.circle") }
                        .disabled(browser.currentVideo == nil).accessibilityLabel("Opções do vídeo aberto")
                }.padding().background(.bar)
            }
            .navigationTitle("YouTube Life").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button { showInfo = true } label: { Image(systemName: "info.circle") }
                        .accessibilityLabel("Sobre esta versão")
                }
            }
        }
        .sheet(isPresented: $showLibrary) {
            LibraryView { video in
                browser.load(video.url)
                showLibrary = false
            }
        }
        .sheet(item: $selectedVideo) { video in VideoOptions(video: video) }
        .sheet(isPresented: $showInfo) {
            NavigationStack {
                List {
                    Section("YouTube Life · iPhone · protótipo 0.1") {
                        Text("Adaptação inicial inspirada nos recursos da V7 Android. Usa o site móvel do YouTube para pesquisar e reproduzir vídeos.")
                        Text("As listas ficam neste iPhone e não são sincronizadas com o Android nem com a conta YouTube.")
                        Text("Login, reprodução, tela cheia e Picture in Picture precisam ser verificados em um iPhone real. O serviço pode limitar recursos do navegador integrado.")
                        Text("Esta versão recebe atualizações pelo canal de instalação da Apple. O atualizador de APK do Drive funciona apenas no Android.")
                    }
                    Section("Conta YouTube") {
                        Link("Abrir YouTube no navegador", destination: URL(string: "https://www.youtube.com")!)
                        Text("A sessão do navegador externo é independente da sessão deste aplicativo.")
                    }
                }
                .navigationTitle("Sobre")
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fechar") { showInfo = false } } }
            }
        }
        .alert("Abrir no navegador?", isPresented: Binding(
            get: { browser.externalURL != nil },
            set: { if !$0 { browser.externalURL = nil } }
        )) {
            Button("Abrir") { if let url = browser.externalURL { openURL(url) }; browser.externalURL = nil }
            Button("Cancelar", role: .cancel) { browser.externalURL = nil }
        } message: { Text(browser.externalURL?.host ?? "Link externo") }
        .alert("Minhas listas", isPresented: Binding(
            get: { library.errorMessage != nil },
            set: { if !$0 { library.errorMessage = nil } }
        )) { Button("OK", role: .cancel) { library.errorMessage = nil } }
        message: { Text(library.errorMessage ?? "") }
    }
}

struct VideoOptions: View {
    @EnvironmentObject private var library: VideoLibrary
    @Environment(\.dismiss) private var dismiss
    let video: SavedVideo
    @State private var showPicker = false
    @State private var feedback: String?

    var body: some View {
        NavigationStack {
            List {
                Section { Text(video.title).font(.headline) }
                Button { showPicker = true } label: { Label("Adicionar à lista", systemImage: "text.badge.plus") }
                Button {
                    do {
                        let added = try library.add(video, to: "Ver mais tarde")
                        feedback = added ? "Vídeo salvo em Ver mais tarde." : "Este vídeo já está nessa lista."
                    } catch { feedback = error.localizedDescription }
                } label: { Label("Ver mais tarde", systemImage: "clock") }
                ShareLink(item: video.url) { Label("Compartilhar", systemImage: "square.and.arrow.up") }
                Button {
                    UIPasteboard.general.url = video.url
                    feedback = "Link copiado."
                } label: { Label("Copiar link", systemImage: "doc.on.doc") }
            }
            .navigationTitle("Opções do vídeo").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fechar") { dismiss() } } }
        }
        .sheet(isPresented: $showPicker) { SaveVideoView(video: video) }
        .alert("YouTube Life", isPresented: Binding(get: { feedback != nil }, set: { if !$0 { feedback = nil } })) {
            Button("OK", role: .cancel) { feedback = nil }
        } message: { Text(feedback ?? "") }
    }
}

struct SaveVideoView: View {
    @EnvironmentObject private var library: VideoLibrary
    @Environment(\.dismiss) private var dismiss
    let video: SavedVideo
    @State private var name = ""
    @State private var feedback: String?
    @State private var saved = false
    var body: some View {
        NavigationStack {
            Form {
                Section("Escolha uma lista neste iPhone") {
                    ForEach(Array(Set(library.names + ["Ver mais tarde"])).sorted(), id: \.self) { list in
                        Button(list) { save(list) }
                    }
                }
                Section("Nova lista") {
                    TextField("Nome da lista", text: $name)
                    Button("Criar e adicionar vídeo") { save(name) }
                        .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
            .navigationTitle("Adicionar à lista").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Fechar") { dismiss() } } }
        }
        .alert("YouTube Life", isPresented: Binding(get: { feedback != nil }, set: { if !$0 { feedback = nil } })) {
            Button("OK") { if saved { dismiss() }; feedback = nil }
        } message: { Text(feedback ?? "") }
    }
    private func save(_ name: String) {
        do {
            let added = try library.add(video, to: name)
            saved = true
            feedback = added ? "Vídeo salvo." : "Este vídeo já está nessa lista."
        } catch { saved = false; feedback = error.localizedDescription }
    }
}

struct LibraryView: View {
    @EnvironmentObject private var library: VideoLibrary
    @Environment(\.dismiss) private var dismiss
    let play: (SavedVideo) -> Void
    @State private var selectedVideo: SavedVideo?
    var body: some View {
        NavigationStack {
            List {
                if library.names.isEmpty {
                    Text("Abra um vídeo e use os três pontos na barra inferior para salvar na sua lista.")
                        .foregroundStyle(.secondary)
                }
                ForEach(library.names, id: \.self) { name in
                    Section(name) {
                        ForEach(library.lists[name, default: []]) { video in
                            HStack {
                                Button { play(video) } label: {
                                    Label(video.title, systemImage: "play.circle.fill").lineLimit(2)
                                }.buttonStyle(.borderless)
                                Spacer()
                                Button { selectedVideo = video } label: { Image(systemName: "ellipsis") }
                                    .buttonStyle(.borderless).accessibilityLabel("Opções de \(video.title)")
                            }
                        }
                        .onDelete { offsets in
                            do { try library.remove(from: name, offsets: offsets) }
                            catch { library.errorMessage = error.localizedDescription }
                        }
                    }
                }
            }
            .navigationTitle("Minhas listas")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fechar") { dismiss() } } }
        }
        .sheet(item: $selectedVideo) { VideoOptions(video: $0) }
    }
}
