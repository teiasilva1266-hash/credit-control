---
name: cloudflare-d1-doctor
description: Diagnostica e corrige problemas de Cloudflare D1 no Credit Control, incluindo autenticação, permissões, binding DB, schema, migrations e diferenças entre local e produção. Use antes de alterar D1 ou quando surgirem erros do Worker relacionados ao banco.
---

# Cloudflare D1 Doctor — Credit Control

Diagnostique primeiro, com evidências e consultas somente de leitura. Preserve o Worker, o banco existente e todos os dados financeiros. Esta habilidade não autoriza reset de banco, limpeza, exclusão de tabelas ou migration destrutiva.

## Identidade e autorização

1. Identifique o repositório, branch e revisão em uso. Não presuma que o checkout local corresponde ao branch publicado.
2. Descubra a identidade Cloudflare autenticada com a integração disponível; se ela não estiver disponível, use Wrangler quando estiver instalado e autenticado. Confirme a conta pelo identificador e nome exibidos por uma fonte oficial.
3. Neste projeto, o Worker esperado é `credit-control`, o banco é `credit-control-db` e o binding é `DB`. A conta precisa ser a conta do projeto, não uma conta escolhida por semelhança de nome ou ordem.
4. Verifique que a sessão tem a autorização necessária para a operação pretendida. Para diagnosticar, prefira permissões de leitura. Nunca solicite, imprima ou grave tokens. Nunca invente credenciais nem tente contornar controles de acesso.
5. Ao usar Wrangler, consulte `wrangler --version`, `wrangler whoami` e o `--help` da versão instalada antes de depender de uma opção. Não exponha o conteúdo de arquivos de credenciais.

## Diagnóstico orientado pelo erro

Registre a mensagem, código HTTP, endpoint/operação, horário, conta e ambiente, omitindo cabeçalhos e segredos.

- **401:** autenticação ausente, inválida ou expirada. Verifique identidade e sessão. Recomende nova autenticação/reconexão somente se a evidência apontar para isso; não repita reconexões sem explicar o 401 observado.
- **403:** identidade autenticada, mas sem escopo, permissão ou acesso à conta/recurso. Compare a permissão exigida pela operação com a sessão e confirme a conta. Não tente contornar o bloqueio.
- **404:** confira endpoint, conta, UUID, nome do banco e nome do Worker. Considere recurso inexistente ou invisível àquela conta; não crie substituto.
- **429:** registre limite e janela; evite repetição imediata. Aguarde conforme resposta/documentação e faça no máximo uma nova tentativa controlada.
- **5xx/erro interno:** preserve código, request ID e horário; consulte status/documentação oficial e logs autorizados. Tente uma alternativa oficial de leitura, como Wrangler autenticado, sem repetir chamadas em loop.
- Se a falha vier de integração/API, separe falha da integração de falha de Cloudflare. Só conclua indisponibilidade após verificar evidência independente.

## Verificações do projeto

Inspecione todas as configurações presentes, sem criar uma segunda configuração para “corrigir” algo: `wrangler.toml`, `wrangler.jsonc`, `wrangler.json`, `vite.config.*`, `.openai/hosting.json`, `package.json`, arquivos de ambiente e configurações de build. Não presuma que um manifesto Wrangler existe.

Para o Credit Control, confira em conjunto:

- `.openai/hosting.json`: o campo `d1` declara `DB`.
- `vite.config.ts`: entrypoint, compatibilidade e binding gerado. O projeto declara banco `credit-control-db` e UUID `bc9eb927-0c84-4592-b604-8256274872f9`.
- `db/index.ts` e `cloudflare-env.d.ts`: o código usa `env.DB`; confirme se o tipo e o binding em execução concordam.
- Configuração gerada pelo build, se existir, e configuração de produção lida da API do Worker.
- Conta Cloudflare, Worker `credit-control`, banco e UUID confirmados via API ou Wrangler autenticado.

Não conclua que o binding funciona apenas porque aparece no código. Compare nome, tipo D1 e UUID no Worker implantado com o banco real na conta correta.

## Schema, migrations e persistência

1. Compare `db/schema.ts`, migrations SQL, `drizzle/meta/_journal.json`, registro `d1_migrations`, schema de produção e código que faz as consultas.
2. Consulte as migrations aplicadas e o catálogo SQL com operações de leitura. Para conferir objetos, use consultas como `SELECT type, name, tbl_name, sql FROM sqlite_master ...` e `PRAGMA table_info(nome_da_tabela)`.
3. Compare local e produção explicitamente: banco local/estado Miniflare versus D1 remoto. Nunca trate resultados locais como prova do estado de produção.
4. Investigue tabelas ou colunas ausentes, divergência de nomes, tipos, constraints, índices e migrations com falha. Relacione cada consulta SQL do código ao schema esperado.
5. Para persistência, use contagens agregadas ou dados de teste isolados e autorizados. Não leia nem exponha dados pessoais ou financeiros para depuração. Não escreva em registros reais de clientes, empréstimos, acordos, parcelas ou pagamentos.
6. A lista de bancos pode exibir metadados diferentes do catálogo SQL. Confirme o UUID e consulte o mesmo banco/conta; registre a divergência em vez de declarar banco vazio sem evidência do SQL.
7. Nunca rode `d1 delete`, `d1 execute` com SQL destrutivo, reset, `DROP`, limpeza de tabelas, restauração por cima da produção ou migration destrutiva. Antes de qualquer migration aditiva, revise todo o SQL, explique o efeito e confirme autorização específica para a mudança remota. Se houver risco ou dúvida, pare em diagnóstico e recomendação.

## Correção e comprovação

Corrija somente causa comprovada, com a menor alteração compatível. Não recrie o aplicativo, não substitua D1, não altere regras/cálculos financeiros, nem crie infraestrutura paralela. Preserve comportamento e dados. Depois da correção:

- execute verificações existentes apropriadas ao código e acrescente teste de regressão quando houver mudança de software;
- confira schema e migration em ambiente local isolado antes de produção;
- use consultas somente de leitura para confirmar objetos e migration registrada no ambiente afetado;
- valide comportamento funcional e persistência sem usar registros financeiros reais;
- não trate HTTP 200 isoladamente como sucesso nem como prova de integridade financeira.

## Relato final

Informe causa provável ou “não determinada”, evidências concretas, conta/ambiente/UUID verificados, divergências, correção recomendada ou realizada e resultado dos testes. Separe fatos de hipóteses. Se o erro original não foi fornecido, diga quais cenários não puderam ser reproduzidos e não invente uma causa.
