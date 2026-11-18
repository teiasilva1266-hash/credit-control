# Auditoria corretiva do Credit Control — 2026-11-09

## Escopo desta ramificação
Base: código original importado como v48. Esta ramificação **não é** a versão 54 publicada e não deve ser promovida sem reconciliação com a fonte atual.

### Alterações realizadas
- `lib/api-client.ts`: distinguir respostas 401, 403 e redirecionamentos.
- `lib/dashboard-summary.ts`: não ocultar parcelas pendentes adicionais do mesmo contrato.
- `app/due-panel.tsx`: mostrar quantidade de parcelas e usar chave individual por parcela.

### Testes obrigatórios antes de integrar
1. Simular 401, 403, 302 para `/callback`, resposta HTML, 500 e perda de rede. Confirmar mensagens e nenhum POST automático.
2. Criar **somente em ambiente isolado** contrato com três parcelas de R$ 500 vencidas. Confirmar três linhas e total R$ 1.500, sem duplicação.
3. Confirmar ordenação dos vencidos, identificação de acordos e ações da parcela correta.
4. Verificar pagamentos parciais, quitação, estorno e reconciliação após perda de resposta.
5. Verificar backup íntegro, restauração em ambiente isolado e isolamento entre usuários.
6. Confrontar a versão efetivamente publicada e a base atual antes de qualquer merge ou deploy.

### Pendências sem evidência suficiente para correção segura
- Dois 404 em `/callback`: investigar logs de autenticação e a rota realmente instalada pelo provedor de hospedagem.
- Projeções: reconciliar capital, juros, acordos e recebidos por mês antes de alterar fórmulas.
- Arquivamento de inadimplentes: a fonte v48 não corresponde à funcionalidade publicada posteriormente.
- Conferência da carteira Pedro, quitação Jonas R$ 650, Tawana e 52 pagamentos históricos: requer acesso autorizado de leitura aos dados reais.
- Identificar ambiente de publicação da versão 54 e sua fonte exata.

**Proibido usar esta ramificação para alterar a carteira real sem validação.**
