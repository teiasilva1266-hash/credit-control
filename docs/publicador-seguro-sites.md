# Publicador seguro do Credit Control

Este repositório não tem, por si só, acesso ao projeto Sites do ChatGPT. Este arquivo documenta o limite e o procedimento autorizado. Não há endpoint de publicação do Sites confirmado.

## Condições obrigatórias antes de publicar
1. Identificar a versão realmente implantada no projeto Sites e obter a fonte correspondente.
2. Confirmar que o alvo é o Credit Control da carteira Pedro, não AGTCREDIT/Hércules ou Render.
3. Executar testes automatizados e testes de regressão em ambiente isolado.
4. Validar que o backup recuperável é anterior à publicação e que o esquema é compatível.
5. Confirmar o mecanismo oficial de deploy e o método de rollback.
6. Publicar apenas com credenciais oficiais, de escopo mínimo e nunca gravadas no repositório.

## Restrições
- Nunca usar cookies de sessão extraídos, credenciais de terceiros, rotas ocultas ou bypass de autorização.
- Nunca restaurar, apagar ou alterar dados reais como teste.
- Não fazer merge da fonte v48 sobre v54 sem reconciliação.
- Não registrar sucesso de deploy sem confirmação do provedor.

## Estado em 2026-11-09
- Código de autenticação e vencimentos corrigido em branch isolada.
- Workflow de testes adicionado; execução não confirmada.
- Integração oficial para publicar no ChatGPT Sites não disponível nas ferramentas conectadas desta conversa.
