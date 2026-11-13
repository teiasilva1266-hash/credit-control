# Transferência segura de titularidade — Credit Control

## Arquitetura verificada
- `app/chatgpt-auth.ts`: identidade recebida por cabeçalhos autenticados `oai-authenticated-user-id` e `oai-authenticated-user-email`.
- `app/api/data/route.ts`: dados isolados por `credit_accounts.owner = user.userId` no Cloudflare D1.
- Backups armazenados em R2 por `user.userId`; não basta trocar o email mostrado na interface.
- Não existe dependência Convex no package.json da branch main.

## Requisitos antes de habilitar
1. Reautenticar origem e destino e comprovar controle de ambas as contas sem confiar em email digitado.
2. Verificar ausência de dados no destino ou exigir resolução explícita de conflito; nunca sobrescrever.
3. Fazer snapshot verificado do D1 e dos backups R2; preservar histórico e versões.
4. Criar transferência com estado pendente e token de uso único de curta duração, sem expor user IDs nem tokens em logs.
5. Executar migração atômica de titularidade ou associação autorizada de usuários no D1; migrar/autorizar acesso a backups R2 com recuperação em falha.
6. Não permitir que a origem continue alterando dados depois da conclusão, salvo acesso explicitamente concedido.
7. Testar dois usuários, contas distintas, recuperação de acesso, concorrência e rollback.
8. Somente depois integrar interface `Configurações > Minha conta > Transferir administração`.

## Bloqueios atuais
Não há acesso à instância de produção do Cloudflare D1/R2 nem mecanismo demonstrado para comprovar controle de ambas as identidades na mesma transação. Portanto **não** ativar transferência, mudar `owner`, publicar ou instalar Convex Auth sem esses controles.
