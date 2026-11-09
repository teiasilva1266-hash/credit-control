# vinext-starter

A clean full-stack starter running on [vinext](https://github.com/cloudflare/vinext), with optional Cloudflare D1 and Drizzle support.

## Prerequisites

- Node.js `>=22.13.0`
- Portable: Windows, macOS, or Linux; no Bash required
- Managed Linux: managed Linux runtime with Bash, `flock`, `curl`, `sha256sum`, and GNU `timeout`
- Git is required only for publishing

## Sites Lifecycle

The Sites initializer copies the shared starter and selects managed-linux only when `SITES_MANAGED_LINUX_CONTAINER=1`; otherwise it selects portable. It saves the selection only in ignored `.sites-runtime/execution-profile.json`. Both profiles copy/configure first, then use the plugin's separate `install-dependencies.mjs` step to measure installation independently. Edit source under `app/` and follow the Sites skill for installation, preview, builds, and publishing.

Run `node <plugin-root>/scripts/configure-execution-profile.mjs` only when the profile is unknown for the current checkout and environment. Profile changes do not alter tracked source or require reinstalling otherwise-valid dependencies; restart an existing preview to use the new selection. Do not commit or upload `.sites-runtime/`.

This starter does not use `wrangler.jsonc`.

`install:ci` runs `npm ci` once against the shared lockfile, disables parent-workspace discovery, and includes required dev/optional dependencies despite production/omit settings. Sharp defaults to prebuilt binaries unless explicitly configured otherwise. Do not overlap installers.

- **Portable:** Preserve host HOME, npm cache, registry, proxy, temporary paths, retry/concurrency settings, and lifecycle-script policy. Use `--prefer-offline --no-audit --no-fund`.
- **Managed Linux:** Use the existing project-local HOME/cache/tmp setup and Linux install lock, tarball preflight, and timeout. Restore the image-seeded npm cache only when its lockfile hash matches; retain network fallback. Builds keep their existing timeout. These helpers are not invoked by the portable profile.

`scripts/sites-env.mjs` preserves the caller's HOME, npm cache, proxy, XDG, and temporary-directory configuration while defaulting Wrangler and Miniflare state to the checkout. If npm reports an unwritable cache, select a writable path with `npm_config_cache` for that install. The `dev` and `start` scripts also keep Wrangler logs inside the checkout. Generated `.sites-runtime/` and `.wrangler/` directories are disposable and ignored by Git.

On portable, `npm run dev` uses `vinext dev` with HMR, starting at port 5173. Vinext records the running server in ignored `.vinext/` state, rejects an ordinary duplicate launch, and recovers stale state after a stopped process; exactly simultaneous starts can race. Pass `--port <port>` or `--hostname <host>` after `npm run dev --` when needed; keep portable previews on loopback.

For browser QA on managed Linux, use `sites-preview start`. The project's dev script runs Vite and accepts the supervisor's `--host 0.0.0.0 --port 4173 --strictPort` arguments. The internal browser uses `http://terminal.local:4173/`; it is not a user-facing URL. The supervisor owns the preview lifecycle. The ignored local profile survives the supervisor's cleared process environment.

The portable profile simulates ChatGPT sign-in only for loopback development requests. Visit `/signin-with-chatgpt?return_to=/` to sign in as `local_seedy` (`seedy@sites.test`, display name `Seedy`) and `/signout-with-chatgpt?return_to=/` to sign out. The development cookie preserves that identity across server restarts. Mock auth is disabled in the managed-linux profile and is not included in production builds; hosted authentication remains dispatch-owned.

The Worker uses `vinext/server/fetch-handler`, including Vinext's config-aware image handling. After building, `npm start` runs that Worker locally through Wrangler on `127.0.0.1`, sharing `.wrangler/state` with dev preview and local D1 migrations; it does not deploy the site or simulate sign-in. Use the URL printed by the server. Pass `npm start -- --port <port>` to select a different built-preview port.

Local previews use Miniflare's placeholder `Request.cf` metadata without a network lookup. Set `CLOUDFLARE_CF_FETCH_ENABLED=true` to opt into fetching preview metadata; this setting does not change hosted request metadata.

Local tool usage metrics are disabled by default. Set `WRANGLER_SEND_METRICS=true` to opt in.

## Included Shape

- edit site code under `app/`
- `app/chatgpt-auth.ts` provides optional dispatch-owned ChatGPT sign-in helpers
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `db/index.ts` reads the D1 binding from the Cloudflare Worker environment
- `db/schema.ts` starts intentionally empty
- `@cloudflare/workers-types` provides Worker types; `cloudflare-env.d.ts` declares optional `DB`/`BUCKET` bindings—update these declarations if binding names change
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

Signed-in visitors receive both `oai-authenticated-user-id` and `oai-authenticated-user-email`. Private Sites require every visitor to sign in; public Sites may also have anonymous visitors, for whom neither header is present.

The user ID is stable for the same user on the same Site and different across Sites. Use it as the durable user key; use email and name for display or contact purposes.

SIWC-authenticated workspace sites may also receive `oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty `name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by `oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const userId = requestHeaders.get("oai-authenticated-user-id");
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use the returned `userId` as the stable user key for user-owned records; do not use email as a durable identifier.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send anonymous visitors through Sign in with ChatGPT.
- In a Server Component, start sign-in with `<a href={chatGPTSignInPath(returnTo)} target="_top">`. The auth helper module is server-only; do not import it into a Client Component.
- Do not use `fetch`, XHR, a client-side router, or a framework link that can prefetch the sign-in route. SIWC must start as a top-level navigation.
- Never request the AuthAPI authorization endpoint directly. The dispatch-owned `/signin-with-chatgpt` route must start the SIWC flow.
- Use `chatGPTSignOutPath(returnTo)` for browser sign-out links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the OAuth cookies, and identity header injection. Do not implement app routes for those reserved paths. Routes that do not import and call the helper remain anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the Sites hosting platform's access policy controls for workspace-wide restrictions, or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write actions tied to the current ChatGPT user. Leave public content anonymous.

## Local D1 migrations

For a D1-backed local preview, generate SQL with `npm run db:generate`. Build once through the Sites skill's build entrypoint (or `npm run build` for standalone use) to generate `dist/server/wrangler.json`, rebuilding if bindings change. From the project root, apply each pending migration in order:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_example.sql
```

Replace the filename with the pending migration and `DB` with your D1 binding name if different. Use `.wrangler/state`, not `.wrangler/state/v3`; Wrangler adds the versioned directories. Do not replay migrations already applied locally. This updates only the preview database; publishing applies production migrations separately.

## Diagnostic Commands

- `npm run install:ci`: perform the one locked dependency install
- `npm run dev`: start the Vite/Vinext development server
- `npm run build`: build the deployable Sites artifact
- `npm run start`: preview the built Worker locally with D1/R2 support
- `npm run db:generate`: generate Drizzle migrations after schema changes

When using the Sites plugin, follow its skill instructions for installation, builds, and publishing. These npm commands remain available for standalone use.

The portable build runs Vinext directly without a host `timeout` command. The managed-linux build uses `scripts/build-verified.sh` and its existing `SITES_BUILD_TIMEOUT` setting.

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)


## Assistente do sistema

Assistente interno com consultas e orientações programadas, sem modelo generativo, API externa ou instalação local. Usa os dados já carregados da conta autenticada e os mesmos cálculos de `buildReports`. Permite selecionar cliente, consultar hoje/mês atual/histórico e navegar para os módulos do sistema. Não executa gravações nem envia mensagens. Conversas não persistem ao sair da tela. Integrações anteriores com OpenAI e Ollama foram removidas.

## Relatórios

Central com clientes, empréstimos, acordos, recebimentos, parcelas em aberto, atrasos, evolução mensal e relatório completo. Recebimentos usam a data do pagamento; parcelas usam vencimento; saldo é a posição atual. Exportação CSV inclui todas as linhas filtradas. Impressão/PDF inclui todas as páginas da tabela. Nenhuma migração ou alteração em dados financeiros é necessária.


## Backups automáticos

`BUCKET` é o armazenamento R2 separado do banco D1, provisionado pelo Sites. Cópias JSON imutáveis por conta, versão e SHA-256 são criadas ao ler dados e antes/depois de toda gravação. Não há expiração ou exclusão automática. A cópia anterior é obrigatória antes de mudar os dados; falha bloqueia a alteração. Uma falha após a gravação informa a pendência ao usuário e uma nova abertura tenta novamente. Sem alterações, não é necessário criar cópias repetidas.

`/api/backups` exige a identidade autenticada, mantém o prefixo da conta no servidor e oferece listagem paginada, download e restauração. Restauração exige confirmação explícita e a versão corrente; salva a situação anterior, valida SHA-256 e aplica atualização com controle de concorrência. Não há rota de remoção de backups. O código continua versionado no repositório original; estas cópias são dos dados. Exportar para armazenamento externo cobre riscos que afetem toda a hospedagem.

## Consulta de clientes, comprovantes e auditoria

A busca global abre uma visão por cliente com contratos, saldo, atrasos e pagamentos, inclusive histórico de contratos arquivados. Comprovantes são emitidos após salvar ou pelo histórico de pagamentos, com impressão/PDF pelo navegador, download HTML com texto escapado e compartilhamento iniciado pelo usuário. Novos pagamentos guardam a identificação do cliente/parcela no momento do registro; registros antigos usam os cadastros atuais e informam essa limitação.

O servidor enriquece os novos eventos de auditoria com entidade, cliente e alterações antes/depois, sem alterar os cálculos financeiros. Eventos antigos continuam visíveis sem inventar detalhes. A restauração preserva a união dos eventos atuais e da cópia restaurada. O status de backup no painel usa a confirmação real retornada por R2 para a versão atual; falhas são mostradas como pendentes e podem apresentar a última cópia confirmada. Não há sincronização em tempo real entre aparelhos nesta atualização.

## Agente interno de recuperação — 10/10/2026

- Varredura: 38 testes anteriores passaram; suíte ampliada para 49 testes. TypeScript validado.
- Corrigidos: tratamento de indisponibilidade na leitura de dados, classificação de falha técnica na gravação, acesso ao tema quando localStorage está bloqueado e exportação antes de carregar dados.
- Agente gratuito e programado: repete GET uma única vez em falha de rede/5xx; nunca repete POST financeiro, exclusão ou restauração. Retenta montagem da tela uma vez, sem recarregar a página em laço. Ao voltar a conexão, atualiza dados apenas sem formulário/ação em andamento.
- Receptor autenticado e separado das contas financeiras, com agregação atômica por código/área/status, horário Brasília, revisão e reabertura em nova ocorrência. Sem mensagens, stack, payload, nomes, valores ou tokens nos diagnósticos.
- Atua enquanto o aplicativo está aberto. Não reescreve código ou corrige dados automaticamente. Falha de conexão também pode impedir o envio do diagnóstico; nesse caso não há garantia de registro.
- Verificação: testes de dados e recuperação, isolamento entre usuários, privacidade, origem e autenticação; build de produção. Sem teste visual em navegador real nesta sessão.

## Acesso de outros usuários e apresentação — 11/10/2026

- Configuração anterior permitia somente o proprietário. Acesso público ao endereço autorizado pelo proprietário para que terceiros utilizem o sistema; dados financeiros continuam exigindo identidade autenticada.
- /entrar informa a conta atual, oferece entrada ChatGPT e saída para troca. A autenticação é controlada pelo provedor; não existe senha independente do app.
- /conhecer é uma apresentação honesta da versão piloto, sem preços nem checkout fictício.
- Testes: 50 cenários passaram, incluindo nova conta vazia, cadastro independente, rejeição de identificadores de outra conta e download de backup alheio, além da rejeição de acesso anônimo às APIs.
- Avaliação comercial: adequado para validar um piloto; ainda sem cobrança, licenciamento pago, equipe compartilhada, SLA ou auditoria independente de segurança. Confirmar operação com duas contas reais e dispositivos reais.
- Opção inicial recomendada: apresentação própria + Mercado Pago Planos de assinatura. Alternativa: Stripe Payment Links/Billing. O checkout cobra, mas não substitui a implementação de autorização de assinantes, cancelamento/reembolso e conciliação de eventos.
- Referências: https://www.mercadopago.com.br/developers/pt/docs/subscription-plans/overview ; https://stripe.com/br/payments/payment-links ; https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-sobre-seguranca-da-informacao-para-agentes-de-tratamento-de-pequeno-porte
- Antes de venda: definir titular comercial e contato de suporte, preço e periodicidade, termos e política de privacidade; abrir/validar conta de vendedor e integrar credenciais de teste pelo canal seguro. Nenhuma conta de vendedor, cobrança ou anúncio pago foi criado nesta alteração.
