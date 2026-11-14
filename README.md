# YouTube Life para iPhone — base de adaptação 0.1

## Estado real

Este pacote contém código-fonte de um protótipo iOS. Não contém IPA, não foi compilado em Xcode e não foi testado em iPhone. Não é uma conversão completa do aplicativo Android nem um arquivo que possa ser instalado diretamente pelo Drive.

Base examinada: YouTube-Life-atualizador-v7.apk, pacote com.biomes.vanced, versionCode 7, versionName MOD-atualizador-7. O arquivo YouTube-Life-Atual.apk do Drive foi baixado e comparado: conteúdo idêntico ao V7. MD5 de ambos: 3f8bf48275ee44480e5d2d82a175caa1.

O APK contém bytecode DEX, recursos Android e bibliotecas específicas de Android. Não foi encontrado um projeto multiplataforma exportável para iOS. O pacote de manutenção V6 contém as classes Java dos menus e listas; seu comportamento local orientou esta implementação Swift, sem incorporar o binário Android.

## O que foi escrito

- Projeto Xcode independente, SwiftUI, iOS 16 ou posterior, sem dependências externas.
- Navegação pelo site móvel do YouTube usando WKWebView; campo de pesquisa aceita texto ou link de vídeo.
- Menu nativo para o vídeo aberto: adicionar à lista, Ver mais tarde, compartilhar e copiar link.
- Biblioteca local com nomes de listas, persistência atômica, prevenção de duplicidades e remoção por gesto na lista.
- Erros de gravação são apresentados; arquivo de listas ilegível é preservado, sem sobrescrita.
- Menus de itens já salvos na biblioteca.
- Configuração para reprodução inline e Picture in Picture quando o serviço e o iOS permitirem.
- Testes XCTest para links, persistência, duplicidades, listas independentes e preservação de arquivo corrompido. Os testes foram incluídos, mas não executados neste ambiente Linux.

## Diferenças e pendências

- A navegação e o player vêm do site móvel. Não são a interface nem o mecanismo de reprodução do APK V7.
- O menu nativo inferior atua sobre o vídeo aberto. Os três pontos dos resultados pertencem ao site e não foram integrados às listas locais.
- Login dentro do navegador integrado não foi implementado nem validado; o provedor pode recusá-lo. Há opção para abrir o YouTube no navegador externo, cuja sessão é separada.
- As listas começam vazias no iPhone. Não há importação automática dos dados Android ou sincronização com playlists da conta YouTube.
- Não há fila automática, download de vídeos, garantia de áudio em segundo plano, reprodução sem anúncios ou ativação de benefícios de assinatura.
- Picture in Picture e tela cheia dependem do player do site, do sistema e de teste real.
- O atualizador de APK da V7 não se aplica ao iOS. O canal de atualização deve ser definido conforme a assinatura e a distribuição Apple escolhidas.
- Nenhum recurso descrito foi comprovado em aparelho. Compilação, testes unitários e testes de reprodução permanecem pendentes.

## Compilar e testar

Em um Mac com Xcode e SDK iOS, abra YouTubeLife.xcodeproj. Selecione o esquema YouTubeLife e um simulador iPhone. Execute Product > Test e depois Product > Run. Não é necessária conta Apple para o simulador.

Pelo terminal no Mac:

```sh
xcodebuild -project YouTubeLife.xcodeproj -scheme YouTubeLife -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

Para os testes, substitua o destino genérico por um simulador iPhone instalado e use a ação `test`.

## Instalar no iPhone

É necessário compilar para aparelho e configurar assinatura Apple. Para desenvolvimento local, selecione uma equipe em Signing & Capabilities e um iPhone no Xcode. Para uma entrega pelo celular via TestFlight, será necessário acesso a uma equipe do Apple Developer Program e App Store Connect. O identificador de pacote padrão neste projeto é apenas uma base e deve ser ajustado para a equipe escolhida.

Nenhuma conta, certificado, perfil de provisionamento ou senha foi incluído. Nenhum arquivo foi enviado à Apple nem publicado em loja. Não há link TestFlight disponível.

## Validação antes de entregar um instalável

1. Compilar e executar os testes em Xcode.
2. Abrir, pesquisar e reproduzir vídeos no iPhone alvo; verificar orientação, tela cheia, conexão perdida e retorno ao app.
3. Conferir que o menu atua sobre o vídeo correto após navegação e busca.
4. Criar listas, salvar, reabrir o app, tentar duplicidade e remover itens.
5. Verificar compartilhar, copiar link e abertura de links externos.
6. Definir e verificar autenticação; não presumir que a sessão do Safari seja compartilhada.
7. Configurar assinatura e canal de instalação; validar instalação e atualização no aparelho.

## Referências técnicas

- https://developer.apple.com/documentation/webkit/wkwebviewconfiguration
- https://developer.apple.com/documentation/webkit/wkwebsitedatastore
- https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases/

