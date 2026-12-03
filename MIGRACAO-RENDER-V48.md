# Credit Control V48 — migração independente para Render

## Estado desta preparação

- Código-base: snapshot original V48, isolado na branch `migration/v48-render-staging`.
- Dados de origem: `credit-control-backup-v146.json`.
- Destino: PostgreSQL no Render, em ambiente novo e separado.
- Nenhum recurso do Render foi criado e nenhum sistema publicado foi alterado.
- O importador recusa gravar se já existir qualquer carteira no banco de destino.

## Limites de integridade

A API V48 continua usando o módulo `lib/credit.ts` sem alteração. O adaptador troca somente a camada D1/R2 por PostgreSQL; os dados completos são guardados como JSON textual. Não há replay de pagamentos, recálculo de juros, alteração de parcelas nem tentativa de adivinhar vínculos históricos.

O backup V146 tem 78 clientes, 105 empréstimos, 23 acordos, 347 pagamentos e 146 eventos de auditoria. Existem 52 pagamentos históricos com referências não vinculadas no resumo de migração. Esses itens são preservados como chegaram; não são descartados nem vinculados artificialmente.

## Credenciais

O acesso externo usa HTTP Basic Auth. Na criação do serviço, informe no painel Render:

- `CC_BASIC_AUTH_USER`
- `CC_BASIC_AUTH_PASSWORD`
- `CC_OWNER_EMAIL`
- `CC_OWNER_DISPLAY_NAME`

Não coloque senhas no GitHub nem neste arquivo. `CC_OWNER_ID` identifica a carteira e deve permanecer fixo após a importação.

## Importação inicial — somente após o PostgreSQL vazio estar disponível

1. Confirme que `DATABASE_URL` aponta para o banco novo `credit-control-v48-db`.
2. Execute uma única vez, a partir deste diretório:

   `DATABASE_URL="..." CC_OWNER_ID="credit-control-owner-v48" node scripts/import-v146-to-postgres.mjs /caminho/credit-control-backup-v146.json`

3. O script valida os arrays obrigatórios, inicia uma transação, recusa qualquer banco que já tenha registros em `credit_accounts`, insere o JSON sem serializar/reformatar e confere igualdade byte a byte com SHA-256.
4. Guarde a saída de confirmação e não execute novamente em banco que já recebeu dados.

O script não cria clientes, contratos ou pagamentos individualmente. Ele grava o snapshot integral como uma única carteira, que é o formato de armazenamento usado pela API V48.

## Backups

A interface V48 permanece. Nesta adaptação, os objetos de backup são armazenados em `credit_backup_objects` no mesmo PostgreSQL. São snapshots imutáveis por chave e com checksum, mas não são cópias independentes do banco. Para proteção independente, mantenha também exportações JSON externas e configure o backup/PITR do PostgreSQL antes de produção.

## Deploy

`render.yaml` descreve um serviço de staging e um banco novos. O gatilho de deploy automático está desligado. A sincronização/implantação deve ser revisada no painel do Render antes de ser aprovada. Não aponte nenhum domínio de produção para este ambiente durante a validação.
