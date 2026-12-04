# Plano de publicação segura — Cloudflare Workers Builds

Data: 2026-12-04
Branch de trabalho: `migration/render-staging`
Status: preparação documental; nenhuma conexão GitHub/Cloudflare foi criada e nenhum deploy foi executado.

## Decisão

Usar **Cloudflare Workers Builds** para automatizar build e publicação a partir do GitHub. Isso elimina a necessidade de executar comandos de deploy manualmente a cada atualização.

A publicação de teste deve ocorrer em um Worker separado, com nome próprio (por exemplo, `credit-control-staging`) e recursos de dados isolados. O Worker de produção `credit-control`, o D1 de produção e o domínio atual permanecem intocados.

## Fluxo desejado

1. GitHub continua sendo a origem do código.
2. A branch `migration/render-staging` é a única origem de alterações de teste.
3. Um Worker de staging separado é conectado a essa branch pelo Workers Builds.
4. Cada push nessa branch aciona build e deploy automático somente no Worker de staging.
5. O teste usa um D1 de staging vazio e independente; nunca reutiliza o binding do D1 de produção.
6. Depois dos testes, a promoção para produção será uma etapa separada, sujeita a aprovação explícita.

## Por que não conectar a branch de teste ao Worker atual

Workers Builds executa o comando de deploy para a branch de produção configurada. Builds de outras branches podem gerar Previews. Embora os Previews atuais tenham configuração separada, não devemos presumir que seus bindings estejam isolados: é necessário conferir explicitamente variáveis, secrets e recursos vinculados.

Para evitar qualquer risco de escrever no D1 de produção, o primeiro destino será um Worker independente, não o Worker atual.

## Configuração que precisa ser confirmada antes de conectar

O repositório usa Node >=22.13.0, pnpm 11.25.0, Vite 8, Vinext e Wrangler 4.92.0. O script `start` atual é para Wrangler local e não deve ser tratado como comando de deploy.

Antes de configurar Workers Builds, verificar no repositório:
- caminho e conteúdo exatos do arquivo Wrangler;
- nome atual do Worker e entry point;
- comando de build real e diretório de saída;
- bindings D1/R2 e nomes de variáveis;
- forma como o projeto instala dependências com pnpm.

Os comandos de CI não serão adivinhados. Em princípio, o deploy usará a versão de Wrangler já fixada no `package.json`, com configuração explícita para o Worker de staging.

## Regras de segurança

- Não conectar nem alterar o Worker `credit-control` de produção nesta etapa.
- Não alterar o D1 de produção `credit-control-db`.
- Não ativar deploy automático em `main`.
- Não importar o backup V146 até que o Worker de staging e seu banco independente estejam verificados.
- Não armazenar tokens, senhas ou secrets no Git.
- Não contratar recursos pagos sem autorização específica.
- Não publicar no domínio principal nesta fase.

## Critérios para considerar a configuração pronta

- Worker de staging com nome e URL próprios.
- Banco de staging independente confirmado por binding.
- Build e deploy automáticos após push em `migration/render-staging`.
- Testes de login, leitura, gravação, cálculos financeiros, backup e restauração.
- Verificação de que produção e seus dados não foram alterados.

## Referências oficiais

- Workers Builds: https://developers.cloudflare.com/workers/ci-cd/builds/
- Git integration: https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/
- Build branches e previews: https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/
- Build configuration: https://developers.cloudflare.com/workers/ci-cd/builds/configuration/

## Implementação alternativa preparada no GitHub

Em 2026-12-04 foi adicionada uma configuração de staging em `vite.config.ts`:
- `CREDIT_CONTROL_DEPLOY_TARGET=staging` seleciona o Worker `credit-control-staging`.
- O build de staging exige `CLOUDFLARE_ACCOUNT_ID` e `CREDIT_CONTROL_STAGING_D1_DATABASE_ID`.
- Se qualquer valor estiver ausente, o build falha de forma explícita; não há fallback para o banco de produção.
- O modo local padrão continua usando a configuração já existente, sem alterar o destino de produção.

Foi adicionado `.github/workflows/credit-control-staging.yml`:
- executa instalação congelada, testes e lint ao receber push na branch de staging;
- só tenta build/deploy se os três secrets abaixo estiverem configurados;
- o deploy é direcionado ao arquivo Wrangler gerado pelo build e só roda nessa branch;
- sem secrets, a execução valida o código e informa que nenhum deploy foi feito.

### Secrets necessários no repositório GitHub

Configurar em Settings → Secrets and variables → Actions:
- `CLOUDFLARE_API_TOKEN`: token com permissões necessárias para publicar Workers e consultar o D1 vinculado;
- `CLOUDFLARE_ACCOUNT_ID`: ID da conta Cloudflare que contém o projeto;
- `CREDIT_CONTROL_STAGING_D1_DATABASE_ID`: ID do banco D1 exclusivo de staging.

Não reutilizar o ID `bc9eb927-0c84-4592-b604-8256274872f9`, que pertence ao banco de produção `credit-control-db`.

### Bloqueio administrativo encontrado

A conexão Cloudflare atualmente vinculada à conta pessoal permite leitura, mas a tentativa de criar o D1 de staging retornou HTTP 401, erro Cloudflare 10000: falta o escopo `d1.write`. A janela de reconexão do aplicativo também apresenta erro de URL de configuração. Nenhum banco de staging foi criado e nenhum deploy foi executado.

Para criação do D1 via API, a conexão precisa conceder D1 Write. Alternativamente, criar manualmente um D1 chamado `credit-control-staging-db` no painel Cloudflare e copiar seu ID para o secret acima. Isso não requer alterar o banco atual.
