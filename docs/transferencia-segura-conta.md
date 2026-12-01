# Transferência segura de titularidade — Credit Control

## Fluxo implementado na branch

1. A conta atual inicia uma transferência e recebe um código aleatório de uso único, válido por 15 minutos. O banco guarda somente o hash do código.
2. O titular entra no Credit Control com a conta ChatGPT de destino e informa o código.
3. O destino precisa estar sem registros e sem backups próprios. A aplicação registra a identidade autenticada do destino para a conta atual conferi-la.
4. A conta atual confirma a identidade exibida e finaliza a transferência.
5. O D1 atualiza a titularidade em um batch atômico, compara a versão dos dados e aumenta a versão para invalidar telas abertas com dados antigos.
6. O destino passa a usar o namespace de backups existente via `backup_owner`. A origem deixa de acessar os dados e backups pelas rotas da aplicação.

## Proteções

- Identidades vêm dos cabeçalhos autenticados do ChatGPT, nunca de um e-mail digitado.
- O código é guardado apenas como hash e não aparece na URL.
- Uma conta de destino ocupada causa recusa; não há sobrescrita.
- Mudança concorrente dos dados ou criação de registros no destino impede a conclusão.
- A transferência não apaga os objetos antigos no R2. O D1 muda quem pode acessá-los; a aplicação bloqueia a identidade de origem após concluir.
- O botão final transfere os dados. A etapa só deve ser usada depois que o titular confirmar o nome e o e-mail do destino.

## Antes de liberar

- Aplicar a migração `drizzle/0001_secure_account_transfer.sql` ao D1 conectado ao ambiente.
- Rodar as verificações da aplicação e validar o fluxo com duas contas de teste, incluindo destino ocupado, código expirado, cancelamento, concorrência e acesso aos backups.
- Confirmar que nenhuma rota alternativa expõe os backups da identidade de origem.
- Manter o PR em rascunho até essas verificações terminarem.

Nenhum dado de produção foi transferido por esta implementação. A branch altera o código do aplicativo, mas não aplica a migração ao D1 nem publica a versão.
