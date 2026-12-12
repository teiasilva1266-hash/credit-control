# Credit Control — plano de migração isolada para Firebase

## Proteção do sistema atual
- Todo o trabalho desta migração ocorre na branch `firebase-migration`.
- A branch `main`, o Worker `credit-control`, o D1 existente e quaisquer dados de produção ficam intocados.
- Não executar migração de dados nem apagar integrações durante a fase de preparação.

## Diagnóstico confirmado no código
- O app é Next/Vinext e usa APIs server-side.
- A persistência atual está acoplada ao binding `env.DB` (Cloudflare D1/SQLite).
- As rotas `app/api/data/route.ts`, `app/api/backups/route.ts` e `app/api/errors/route.ts` acessam D1 diretamente.
- `app/chatgpt-auth.ts` autentica por cabeçalhos injetados pelo ChatGPT ou por JWT do Cloudflare Access; ainda não há Firebase Auth.
- O schema atual guarda o conjunto de dados da conta em JSON na tabela `credit_accounts`, com controle de versão, transferências e backups.
- Backups atuais usam D1 e, opcionalmente, R2. O projeto não tem um destino Firebase implementado nesta branch.

## Arquitetura-alvo a validar
1. Firebase Authentication para identidade e sessão.
2. Cloud Firestore para dados por usuário, com transações/controle de versão.
3. Backups exportáveis em JSON e cópias independentes, sem depender do banco principal.
4. Regras de segurança que garantam isolamento por UID e validação no servidor.
5. Hospedagem compatível com o runtime Next/Vinext. Não presumir que Firebase Hosting execute sozinho todas as rotas server-side sem adaptar o deploy.

## Etapas obrigatórias
1. Implementar adaptador de autenticação Firebase sem remover os modos atuais ainda.
2. Implementar adaptador de persistência Firestore mantendo o contrato das APIs e a lógica financeira existente.
3. Migrar backups, auditoria de erros e transferências.
4. Adicionar testes de isolamento entre usuários, concorrência, backup/restauração e integridade financeira.
5. Executar build e testes em ambiente isolado.
6. Só então preparar deploy e migração explícita de dados, com backup validado e plano de reversão.

## Bloqueios atuais
- O projeto Firebase `credit-control-novo` foi identificado, mas não há configuração/credenciais Firebase confirmadas nesta integração.
- Não há evidência de que Firestore, Firebase Authentication ou Hosting estejam configurados.
- Não há build/teste executado por esta sessão.
- Portanto, esta branch ainda é apenas uma cópia isolada do código; não está pronta para produção.

## Regra de segurança
Nenhuma alteração financeira, importação de clientes, publicação ou desconexão de serviço será feita até que a alternativa esteja implementada, testada e validada.
