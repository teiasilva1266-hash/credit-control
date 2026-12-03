# Migração do Credit Control para Render — staging

Status: planejamento técnico; nenhuma infraestrutura foi criada e nenhum dado foi migrado.

## Base de código

- Repositório: teiasilva1266-hash/credit-control
- Branch de referência: main
- Commit de referência: ea6d9d4a7ef4bd7e83d8434cf23d74d843003c4b
- Branch isolada desta migração: migration/render-staging
- A branch main permanece intacta.

## Por que não fazer deploy direto

O projeto atual é um Worker Cloudflare/Vinext. O código usa `cloudflare:workers`, binding D1 (`env.DB`) e armazenamento opcional R2 (`env.BUCKET`). O `package.json` não oferece um servidor Node de produção: `start` inicia Wrangler local com o bundle Worker. Portanto, apontar Render diretamente para main não seria uma migração funcional.

A autenticação atual também aceita cabeçalhos de identidade do ChatGPT ou valida JWT do Cloudflare Access. No Render, esses cabeçalhos não estarão disponíveis automaticamente. A autenticação precisa continuar validada no servidor, atrás de uma camada Access/proxy configurada corretamente ou com um provedor de identidade compatível.

## Destino escolhido

Render, em ambiente de staging separado da produção. A conta conectada contém atualmente um serviço estático chamado `camera-360-pro` e não contém instância PostgreSQL. Nenhum serviço ou banco foi criado nesta etapa.

## Trabalho obrigatório antes do primeiro deploy

1. Trocar o runtime de Worker/Vinext por um runtime Node de produção compatível com a aplicação (Next.js), sem mock de autenticação em produção.
2. Substituir o acesso D1 por PostgreSQL no servidor, preservando concorrência otimista por versão e operações atômicas.
3. Migrar a rotina de backup para armazenamento independente e verificável; não considerar o mesmo banco como cópia independente.
4. Implementar importação do backup JSON V146 com validação de esquema, checksum, contagens, IDs únicos e integridade das referências.
5. Testar a importação em banco vazio de staging e conferir os totais antes de liberar acesso.
6. Executar a suíte financeira, testes de regressão, TypeScript e build Node. Validar manualmente login, leitura, gravação, backup, restauração e exportação.
7. Só então preparar o deploy de staging no Render. A produção Cloudflare permanece ativa até aprovação explícita de uma migração validada.

## Regras de preservação

- Não modificar a branch main nem o Worker Cloudflare de produção.
- Não importar o backup V146 em produção.
- Não recalcular nem reatribuir pagamentos históricos sem correspondência inequívoca.
- Não apagar dados nem backups de origem.
- Manter a V48 apenas como referência histórica e comparação.
