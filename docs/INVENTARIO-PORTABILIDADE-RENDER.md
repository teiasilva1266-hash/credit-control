# Inventário de portabilidade — staging Render

Data: 2026-12-03
Base: branch `migration/render-staging`, commit de referência documentado no plano de migração.
Status: inventário inicial baseado nos arquivos efetivamente lidos; não é ainda uma migração executável.

## Evidências do código

### Runtime e build
- O projeto usa Next.js 16.3.4, React 19.2.6, Vinext 1.0.0-beta.5, Vite 8 e `@cloudflare/vite-plugin`.
- O script `start` inicia Wrangler em modo local usando `dist/server/wrangler.json`; não é um comando de servidor Node adequado ao Render.
- O runtime exige Node >=22.13.0 e pnpm 11.25.0.

### Banco e persistência
- `db/schema.ts` define tabelas SQLite via `drizzle-orm/sqlite-core`: `credit_accounts`, `credit_account_transfers` e `credit_account_backups`.
- `app/api/data/route.ts` importa `env` de `cloudflare:workers` e executa SQL diretamente em `env.DB`.
- O backup usa `env.BUCKET ?? env.DB`, portanto há dois caminhos de armazenamento (R2 e D1) que precisam ser substituídos por interfaces portáveis.
- A gravação usa controle otimista por `version` e incremento condicional; a migração deve preservar atomicidade e conflito HTTP 409.

### Autenticação
- `app/chatgpt-auth.ts` importa `env` de `cloudflare:workers` e `headers` de `next/headers`.
- Os modos atuais são `chatgpt-legacy` (cabeçalhos de identidade do ambiente ChatGPT) e `cloudflare-access` (validação RS256 do JWT e JWKS do Cloudflare Access).
- Nenhum desses cabeçalhos deve ser considerado confiável no Render sem uma camada de identidade/proxy que impeça falsificação e valide a origem. Não implementar bypass nem autenticação simulada.

## Plano de implementação obrigatório

1. Fazer inventário completo de imports e bindings Cloudflare no repositório (incluindo rotas, middleware, jobs e testes).
2. Criar uma camada de persistência no servidor e implementar adaptador PostgreSQL com transações, índices, constraints e controle de versão equivalente.
3. Criar migrações PostgreSQL explícitas; não converter SQLite para PostgreSQL por substituição textual.
4. Separar o armazenamento de backups do banco principal, com checksum e verificação de restauração.
5. Definir autenticação de staging real, com validação server-side e configuração de secrets fora do repositório.
6. Implementar importador V146 idempotente em banco vazio, validando schema, checksum, contagens, IDs e referências. Preservar pagamentos sem vínculo, sem reatribuição automática.
7. Configurar build e start Node próprios para Render; remover Wrangler/Vinext do caminho de execução de produção somente após equivalência funcional.
8. Executar testes de domínio financeiro, testes de API, TypeScript, lint, build e testes manuais de login, leitura, gravação, backup, restauração e exportação.

## Estado da infraestrutura Render consultada

- Workspace: Teia's workspace.
- Há um serviço estático existente chamado `camera-360-pro`, não relacionado ao Credit Control.
- Não há instância PostgreSQL no workspace.
- Nenhum serviço, banco ou deploy do Credit Control foi criado.

## Bloqueios para um pacote realmente instalável

- Ainda é necessário fazer o inventário completo de dependências Cloudflare e adaptar os pontos de entrada.
- A camada PostgreSQL e suas migrações ainda não foram implementadas.
- A autenticação de staging ainda não foi definida/configurada.
- O backup V146 precisa ser importado e validado em banco isolado após a implementação.

## Preservação

Nenhuma alteração foi feita no Worker de produção, no D1, na branch `main` ou nos backups de origem. Nenhum deploy foi iniciado.
