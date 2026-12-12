# Mapa de persistência para a migração Firebase

Data: 2026-12-11
Branch: `firebase-migration`

Este documento registra o levantamento do código existente. Não altera runtime, banco, autenticação nem dados.

## Acessos diretos ao armazenamento identificados

| Arquivo | Responsabilidade atual | Adaptação necessária |
|---|---|---|
| `app/api/data/route.ts` | Carrega e salva o estado financeiro por usuário; controla versão, idempotência, transferência e snapshots | Repositório de conta com leitura transacional/controle de versão e gravação segura |
| `app/api/backups/route.ts` | Lista, cria, baixa e restaura backups; valida upload e preserva cópia anterior | Repositório de backups e armazenamento independente; restauração transacional |
| `app/api/errors/route.ts` | Consulta, registra e revisa incidentes | Coleção de incidentes isolada por UID |
| `lib/backups.ts` | Implementa snapshots, checksum, paginação e restauração; hoje aceita R2 ou D1 | Separar lógica de backup do driver D1/R2 e criar implementação Firebase |
| `lib/error-monitor.ts` | Cria tabela e executa SQL para incidentes | Trocar SQL por operações Firestore com índices necessários |
| `lib/account-transfer-access.ts` | Consulta transferências concluídas e proprietário de backup | Consultas Firestore protegidas e transações para transferência |
| `db/index.ts` | Inicializa Drizzle diretamente com D1 | Remover dependência do caminho de execução Firebase; verificar consumidores antes de excluir |

## Dependências de runtime

- As rotas de dados, backups, erros e autenticação importam `cloudflare:workers`.
- `vite.config.ts` registra o plugin Cloudflare e binding D1.
- O projeto não declara Firebase SDK nas dependências atuais.
- O esquema SQL atual está em `db/schema.ts` e representa contas, transferências e backups.

## Contrato de dados a preservar

1. Um estado financeiro por titular, sem permitir leitura ou gravação cruzada entre usuários.
2. Versão monotônica e detecção de conflito entre janelas/dispositivos.
3. Idempotência: uma operação repetida não pode duplicar recebimentos ou pagamentos.
4. Snapshot anterior obrigatório antes de alteração destrutiva ou restauração.
5. Checksum e validação de backup antes de restaurar.
6. Histórico de auditoria e transferência de titularidade preservados.
7. Regras financeiras existentes em `lib/credit.ts`, `lib/activity.ts` e módulos de pagamentos permanecem independentes do banco.

## Estrutura Firebase candidata

- `accounts/{uid}`: documento do estado da conta, versão, titular do backup e marcador de transferência. O adaptador REST inicial usa este caminho e armazena o estado JSON em um campo string para preservar a estrutura original.
- `users/{uid}/backups/{backupId}`: metadados e referência ao arquivo de backup.
- `users/{uid}/incidents/{incidentId}`: incidentes e revisão.
- `accountTransfers/{transferId}`: fluxo de transferência, com acesso controlado por servidor.
- Firebase Storage: payloads de backup independentes do documento ativo.

Os caminhos são uma proposta técnica, não recursos já criados. O desenho final deve respeitar limites de tamanho do Firestore; payloads grandes devem ficar no Storage.

## Próxima implementação segura

1. Definir hospedagem Node.js sem Worker e confirmar como o servidor validará Firebase ID tokens.
2. Obter a configuração do app web Firebase para inicializar o SDK cliente. Nunca inserir service-account private key no repositório.
3. Interfaces `AccountRepository`, `BackupRepository`, `IncidentRepository` e `TransferRepository` já foram definidas.
4. Primeiro adaptador isolado criado em `lib/persistence/firestore-rest.ts`, com leitura, criação condicional, controle de versão por `updateTime` e isolamento por UID; testes simulados em `tests/firestore-rest.test.mjs`.
5. Provedor OAuth administrativo server-only em `app/firebase-service-account.ts`; a chave fica exclusivamente em variável de ambiente protegida, nunca no repositório.
6. Endpoint experimental somente leitura em `app/api/firebase/data/route.ts`. Ele valida Firebase ID token, consulta apenas `accounts/{uid}` no projeto Firebase, não cria documentos, não acessa D1 e não altera dados financeiros. Teste em `tests/firebase-data-route.test.mjs`.
7. Próxima etapa: validar o endpoint experimental e executá-lo contra o projeto Firebase real com credenciais de servidor protegidas.
8. Implementar backups, incidentes e transferências em adaptadores Firebase e testes específicos.
9. Só depois adaptar as rotas financeiras existentes para usar as interfaces, sem tocar na branch `main`.

## Bloqueios não resolvidos

- Não há ferramenta Firebase administrativa disponível nesta sessão para criar ou verificar Firestore, Authentication, Storage ou regras.
- A configuração web pública do app Firebase ainda não está disponível no código.
- A hospedagem Node sem Worker ainda não foi escolhida.
- O adaptador Firestore ainda não está ligado às rotas nem executado contra o projeto Firebase real.
- Não há migração nem alteração de dados reais.
