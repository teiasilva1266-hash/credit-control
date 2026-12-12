# Diagnóstico técnico da migração para Firebase

Data: 2026-12-11
Branch de trabalho: `firebase-migration`

## Estado confirmado

- A branch de migração é separada de `main`; este trabalho não altera a produção.
- O projeto atual é Next/Vinext e executa rotas de servidor no runtime Cloudflare Workers.
- A persistência atual é Cloudflare D1/SQLite, acessada por `env.DB`.
- A autenticação atual é fornecida pelo ambiente ChatGPT (headers `oai-authenticated-user-*`) ou, em modo alternativo, por JWT do Cloudflare Access.
- Não há Firebase SDK nas dependências atuais do `package.json`.
- O arquivo `vite.config.ts` configura explicitamente o plugin Cloudflare e um binding D1. Portanto, retirar o Worker exige também mudar o runtime/hospedagem, não apenas trocar o banco.
- Nenhum dado foi migrado, nenhuma credencial foi adicionada e nenhum serviço de produção foi alterado.

## Pontos de persistência já inspecionados

### `app/api/data/route.ts`
É o núcleo da conta: carrega e grava o estado financeiro completo em JSON por usuário. Usa controle otimista de versão, verifica operações repetidas, impede gravação após transferência de conta e cria cópias antes/depois de alterações. A lógica de negócio passa por `apply` e `enrichActivity`.

### `app/api/backups/route.ts`
Lista, cria, baixa e restaura backups. Antes de restaurações, preserva o estado atual. Valida arquivos enviados, mantém trilha de auditoria e controla versão. Hoje usa D1 e, quando configurado, R2; sem R2, o backup fica no mesmo banco e não é independente.

### `app/api/errors/route.ts`
Guarda e consulta incidentes por usuário no D1.

### `app/chatgpt-auth.ts`
A identidade não é Firebase. O modo padrão usa cabeçalhos injetados pelo ChatGPT. O modo alternativo valida JWT do Cloudflare Access. Uma migração precisa definir autenticação própria Firebase Auth e uma forma segura de validar o ID token nas rotas protegidas.

### `db/schema.ts`
O esquema contém:
- `credit_accounts`: estado JSON da conta, versão, proprietário de backup e transferência.
- `credit_account_transfers`: transferência de titularidade, token, estado e prazos.
- `credit_account_backups`: cópias com checksum, versão, contagens e payload.

## Arquitetura-alvo proposta (sem Worker)

- Frontend e rotas de servidor hospedados em ambiente compatível com Node.js.
- Firebase Authentication para login e identidade.
- Cloud Firestore para dados por usuário, metadados de versão, transferências e auditoria.
- Firebase Storage (ou outro armazenamento independente) para backups exportáveis; não tratar o próprio documento Firestore como backup independente.
- Regras de segurança do Firestore com isolamento por UID; operações críticas e restaurações validadas no servidor.
- Segredos e credenciais somente em variáveis seguras do ambiente de hospedagem, nunca no GitHub ou no chat.

A hospedagem ainda precisa ser escolhida/confirmada. A configuração atual é Cloudflare Workers e o usuário não autorizou Worker pago; não será reutilizada como requisito da nova implantação.

## Sequência segura de implementação

1. Confirmar a hospedagem Node compatível e o acesso administrativo ao projeto Firebase `credit-control-novo`.
2. Adicionar configuração Firebase pública do app web e inicialização do Firebase Auth/Firestore; não incluir chave privada de service account no cliente.
3. Criar camada de repositório para substituir o acesso direto a D1, mantendo o formato de dados e as regras financeiras.
4. Implementar autenticação Firebase e validação de token no servidor.
5. Migrar backups, incidentes, transferências e controle de versão para os serviços correspondentes.
6. Criar regras de segurança e testes de isolamento entre usuários.
7. Executar testes existentes de integridade financeira, backups, transferências e estabilidade; acrescentar testes de concorrência e permissões.
8. Fazer teste com dados fictícios em ambiente separado. Só depois de validação explícita considerar migração de dados reais.

## Bloqueios objetivos

- Nesta sessão, o plugin Firebase aparece instalado, mas não há ferramenta de administração Firebase disponível para criar/inspecionar Auth, Firestore ou Storage.
- Não foi fornecida configuração web pública do Firebase (project settings / app config).
- Não há ainda decisão confirmada de hospedagem Node sem Worker.
- O banco D1 encontrado anteriormente não foi reconhecido pelo usuário como o banco novo; não reutilizar nem alterar.

## Proteções obrigatórias

- Não alterar `main`, o Worker antigo, D1 antigo ou dados reais.
- Não importar dados financeiros sem backup validado e autorização explícita.
- Não desativar a autenticação antiga antes de testar a nova.
- Não publicar nem declarar migração concluída antes de build, testes e validação do usuário.
