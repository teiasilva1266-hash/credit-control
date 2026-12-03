---
name: cloudflare-worker-deploy
description: Prepara, publica e verifica uma nova versão do Worker existente do Credit Control na Cloudflare, conferindo build, conta, binding D1, variáveis e testes antes e depois do deploy.
---

# Cloudflare Worker Deploy — Credit Control

Publique somente uma versão revisada do Worker existente. Uma publicação remota é uma alteração de produção: faça preflight e testes antes de executá-la. A autorização para publicar não inclui autorização para mudar dados ou regras financeiras.

## Limites fixos

- Repositório: `teiasilva1266-hash/credit-control`; branch de referência: `main`.
- Worker de produção existente: `credit-control`.
- Banco D1 existente: `credit-control-db`; binding: `DB`; UUID esperado neste projeto: `bc9eb927-0c84-4592-b604-8256274872f9`.
- Nunca crie outro Worker, banco, conta ou infraestrutura paralela. Nunca substitua o D1.
- Não recrie o aplicativo, altere clientes, empréstimos, acordos, parcelas ou pagamentos, nem modifique cálculos ou regras financeiras.
- Nunca limpe dados, execute reset, `DROP` ou migration destrutiva.
- Não publique em conta diferente da conta autorizada e confirmada. Não exponha valores de secrets, tokens ou credenciais.

## Preflight

1. Inspecione o estado do repositório, branch, commit e alterações locais. Não publique um checkout sujo ou diferente da revisão aprovada sem explicar o risco. Confirme que a revisão pretendida está no branch esperado.
2. Determine scripts e versões a partir de `package.json`, lockfile, CI e arquivos do projeto; não invente comando de build. No estado atual conhecido, o projeto usa pnpm 11.25.0, Node >=22.13.0, `pnpm build`, `pnpm test`, `pnpm exec eslint tests` e `pnpm exec tsc --noEmit`. Confirme esses comandos no checkout antes de executá-los.
3. Identifique o entrypoint e configuração efetivos. O projeto usa Vite, vinext e `@cloudflare/vite-plugin`; a configuração atual declara `./build/sites-worker.ts`. Não suponha que haja `wrangler.toml` ou que o entrypoint seja um arquivo padrão. Faça o build e inspecione o manifesto/configuração gerada que Wrangler usará.
4. Confirme identidade Cloudflare com `wrangler whoami` ou integração oficial, conta e permissões necessárias. Se houver mais de uma conta possível, compare a conta identificada com o repositório e a configuração; não escolha pelo nome parecido.
5. Confirme que `credit-control` já existe na conta alvo. Leia a configuração publicada do Worker e compare o binding `DB`, o tipo D1 e o UUID com `credit-control-db`. Pare se houver qualquer divergência; não crie nem substitua recursos.
6. Confira somente os nomes e a presença dos secrets/variáveis exigidos pelo código e ambiente. Nunca imprima valores. Não crie nem altere secrets sem autorização específica.
7. Revise migrations pendentes antes de qualquer publicação. Liste e leia o SQL inteiro, compare com o schema e avalie compatibilidade retroativa. Uma migration destrutiva é proibida; não continue se uma migration necessária puder apagar ou corromper dados.
8. Execute build, testes e verificações definidos pelo projeto/CI. Registre falhas. Não publique se a compilação, os testes financeiros, a verificação de tipos ou as verificações críticas falharem. Não altere testes/cálculos para mascarar falhas.

## Publicação

Use a versão instalada e autenticada do Wrangler ou o mecanismo oficial já adotado no repositório. Consulte `wrangler --help` e a configuração de produção efetiva para confirmar sintaxe e destino. Mire explicitamente no Worker `credit-control` existente e no ambiente de produção correto. Não use criação de Worker, outro nome, outra conta, outro D1 ou comando que aplique migrations automaticamente sem revisão.

Se o projeto não tiver comando de publicação inequívoco, configuração completa ou autorização para a mudança remota, pare após preflight com o comando/caminho recomendado e a razão objetiva. Não altere produção para testar uma hipótese.

## Verificação após a publicação

1. Leia a resposta do deploy e a lista de deployments/versionamento do Worker. Registre horário, identificador de deployment, version ID, revisão Git publicada se comprovável, conta, Worker e URL/hostname observado.
2. Confirme a versão ativa e que o binding continua apontando para o UUID D1 esperado.
3. Execute testes de funcionamento não destrutivos nos caminhos disponíveis: carregamento, autenticação apropriada, leitura sem dados sensíveis e fluxo de persistência em ambiente isolado quando houver suporte.
4. Uma resposta HTTP 200, página carregada ou deploy aceito não comprova integridade do banco nem dos cálculos. Verifique erros, consultas/schema essenciais, invariantes financeiras existentes e regressões nos testes. Não altere registros reais para fazer smoke test.
5. Se o deploy falhar, preserve logs/request IDs, classifique o erro e tente uma alternativa oficial segura apenas quando ela não repetir a publicação ou ampliar o impacto. Não faça rollback cego; avalie a versão anterior e compatibilidade antes de qualquer reversão.

## Registro da publicação

Entregue um resumo com conta confirmada, Worker, banco/UUID e binding, commit/revisão, resultado de build/testes, deployment ID e version ID, URL confirmada, verificações pós-deploy e falhas ou limitações. Marque qualquer campo não verificável como desconhecido; não invente URL, commit ou sucesso.
