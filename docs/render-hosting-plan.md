# Plano de hospedagem isolada no Render

Data: 2026-12-11
Branch: `firebase-migration`

## Autorização recebida

O usuário autorizou usar o Render para hospedar uma nova instância do Credit Control, desde que o serviço existente `camera-360-pro` permaneça intocado.

## Alvo de implantação

- Novo Web Service Node.js, separado dos serviços existentes.
- Repositório: `teiasilva1266-hash/credit-control`.
- Branch: `firebase-migration` (nunca `main` nesta fase).
- Região inicial sugerida: Frankfurt, sujeita a disponibilidade e latência.
- Plano inicial: somente opção gratuita, se disponível e suficiente; não selecionar plano pago nem criar recurso com cobrança sem confirmação específica.
- Auto-deploy: desativado durante validação inicial, para impedir publicação automática de commits ainda não testados.

## Por que o serviço ainda não deve ser criado

O código da branch ainda depende do runtime Cloudflare:
- `vite.config.ts` carrega o plugin `@cloudflare/vite-plugin` e configura D1.
- Rotas e autenticação importam `cloudflare:workers`.
- `lib/backups.ts` usa tipos e operações D1/R2.
- O projeto não tem ainda configuração Firebase nem adaptador Firestore/Storage.

Criar o serviço agora faria o Render tentar compilar uma aplicação que ainda não foi adaptada ao runtime Node, gerando uma implantação quebrada. A criação fica para depois da migração do runtime e da validação de build.

## Pré-requisitos antes de criar o Web Service

1. Adicionar runtime Node sem imports Cloudflare na aplicação implantada.
2. Implementar Firebase Auth no cliente e validação segura do ID token no servidor.
3. Implementar Firestore/Storage por trás dos contratos em `lib/persistence/contracts.ts`.
4. Configurar variáveis públicas do Firebase e segredos de servidor apenas no painel seguro do Render.
5. Passar testes e build na branch `firebase-migration`.
6. Criar o serviço com plano gratuito se suportado, auto-deploy desligado e sem tocar em `camera-360-pro`.
7. Validar login, isolamento de usuários, operações financeiras, backups e restauração com dados fictícios.

## Regra de custo e segurança

A autorização para usar Render não autoriza cobranças. Não selecionar plano pago, banco pago ou recurso adicional faturável sem consentimento específico. Não inserir chaves privadas ou tokens no GitHub. Não migrar dados reais nem apontar domínio de produção até validação e autorização explícita.
