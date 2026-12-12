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

- A confirmação administrativa agora existe em `POST /api/firebase/admin/loan-correction/confirm`. Ela exige UID administrativo no servidor, origem válida, confirmação explícita e versão atual.
- Antes da gravação, a rota cria backup Firestore com checksum; depois salva com controle otimista de versão.
- A confirmação atual é deliberadamente limitada a `notes` e `referredBy`. Alterações de principal, juros, quantidade de parcelas, datas ou sistema financeiro são recusadas porque ainda precisam de conciliação de parcelas e pagamentos.
- Cada correção confirmada adiciona evento à auditoria da carteira com operador UID, motivo, campos antes/depois, versão anterior e ID do backup. O identificador da solicitação impede repetição da mesma operação.
- Testes unitários foram adicionados para trilha de auditoria, preservação de pagamentos, recusa de alteração financeira e idempotência. Ainda precisam ser executados em CI.

## Interface administrativa
- A navegação do aplicativo recebeu a seção "Administração".
- A tela lista empréstimos e permite preparar prévia e confirmar somente alterações em observações e indicação.
- A tela apresenta motivo obrigatório, valores anteriores/novos, versão dos dados e confirmação explícita.
- Após a confirmação, recarrega a carteira pela rota Firebase.
- O acesso visual não é considerado autorização: as duas rotas verificam novamente o UID configurado no servidor.
- A tela ainda não está liberada operacionalmente enquanto `CREDIT_CONTROL_ADMIN_UID` não estiver configurado no ambiente de execução e os testes/CI não forem aprovados.

## Prévia de conciliação financeira (somente leitura)
- Criado `lib/admin-financial-reconciliation.ts` para produzir proposta de recálculo sem alterar a carteira.
- Criada a rota autenticada `POST /api/firebase/admin/loan-reconciliation`, com verificação de origem, UID administrativo e versão Firestore.
- A prévia preserva parcelas com recebimento e seus IDs; só propõe regenerar a cauda sem pagamentos.
- A composição do capital em aberto considera o capital já amortizado pelas parcelas integralmente pagas; a diferença do capital corrigido é aplicada ao saldo ainda não recebido. Em contratos Só Juros sem recebimentos, o principal permanece integralmente em aberto.
- Rejeita parcelas parcialmente pagas, pagamentos sem vínculo/trilha de reversão, divergência entre pagamentos e valores recebidos, amortizações extraordinárias, quitações, acordos, pagamentos fora de sequência, mudança de modalidade e alteração do primeiro vencimento após recebimentos.
- A prévia não tenta reconstruir históricos ambíguos: esses casos exigem conciliação especializada e permanecem sem gravação.
- A prévia retorna antes/depois, pagamentos preservados e contagem de parcelas preservadas/regeneradas.
- `writesData:false`: não cria backup, não salva e não altera dados.
- Foram ampliados testes unitários para parcelas integrais, parciais, pagamentos divergentes, amortizações extraordinárias, datas, acordos e contratos Só Juros. A execução ainda depende do CI da branch.
- Não existe endpoint de confirmação financeira nesta etapa. A gravação continua bloqueada até revisão contábil do algoritmo e testes de integração.

## Interface de prévia financeira
- A seção Administração agora permite informar capital, taxa, número de parcelas, primeiro vencimento, periodicidade e sistema de amortização.
- O botão "Calcular prévia financeira" chama a rota somente leitura de conciliação.
- A tela mostra parcelas propostas, vencimentos, valores, recebimentos preservados e contagem de parcelas mantidas/regeneradas.
- Não há botão de confirmação financeira; a gravação segue bloqueada até validação contábil e testes.
- Ajuste do primeiro vencimento é aplicado à proposta quando ainda não há recebimentos; após recebimentos, a alteração da data inicial é bloqueada.
