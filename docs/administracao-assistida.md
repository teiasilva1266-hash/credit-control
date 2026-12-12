# Modo de Administração Assistida

## Objetivo
Permitir correções administrativas legítimas na carteira Firebase sem desativar autenticação, isolamento por UID, controle de versão, idempotência ou backup anterior à gravação.

## Regras obrigatórias
- O modo administrativo é restrito ao titular da conta, identificado no servidor por configuração explícita; nunca confiar em um sinal enviado pelo navegador.
- Toda correção financeira exige motivo, prévia dos registros afetados e confirmação explícita do titular.
- Cada operação deve produzir trilha append-only com operador, instante, tipo, entidade, identificador, motivo, versão anterior/nova, valores anteriores/novos e referência ao backup.
- Não apagar nem sobrescrever a trilha de auditoria. Reversões são novas operações compensatórias.
- A rota Firebase deve criar e confirmar backup antes de qualquer escrita e manter o controle otimista de versão e idempotência.
- Nunca alterar o banco D1 antigo, o Worker antigo, secrets ou dados de produção durante o desenvolvimento desta branch.

## Etapas
1. Definir autorização administrativa no servidor e testes de negação por padrão.
2. Implementar operações de correção tipadas, com validação estrita por entidade/campo.
3. Adicionar prévia/diff e motivo obrigatório na interface.
4. Integrar auditoria append-only e referência ao backup anterior.
5. Testar alterações com pagamentos e acordos existentes, incluindo reversão compensatória.
6. Validar CI, TypeScript e Firebase em ambiente real antes de qualquer publicação.

## Limites da primeira entrega
A primeira entrega não deve oferecer edição arbitrária do documento financeiro completo, exclusão de pagamentos ou alteração de recebimentos históricos sem uma operação específica e auditável. Correções de valores precisam preservar a distinção entre capital, juros, acréscimos, pagamentos e saldo.

## Implementação incremental
- O planejador `lib/admin-correction.ts` gera apenas uma prévia e nunca altera os dados.
- A autorização em `lib/admin-authorization.ts` falha fechada e compara o UID autenticado com `CREDIT_CONTROL_ADMIN_UID`, configurado exclusivamente no servidor.
- A rota `POST /api/firebase/admin/loan-correction` consulta a carteira Firebase autenticada e retorna uma prévia somente leitura. Ela exige origem válida, UID administrativo configurado e versão esperada.
- A rota de prévia não cria nem altera documentos, não grava auditoria e não substitui uma futura validação no endpoint de confirmação.
- Ainda não existe endpoint de confirmação/gravação, interface administrativa ou fluxo de reversão. A configuração do UID administrativo ainda precisa ser feita no ambiente Firebase de destino antes de qualquer teste integrado.
