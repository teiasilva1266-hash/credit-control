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
