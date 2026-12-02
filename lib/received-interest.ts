// Valores em centavos. Calcula sobre o histórico, sem criar outro recebimento.
export function receivedInterest(payments: any[], loans: any[], agreements: any[], month = 'Todos') {
  const seenIds = new Set<string>();
  const seenTokens = new Set<string>();
  return payments.reduce((total, payment) => {
    if (payment.deleted || (payment.id && seenIds.has(payment.id)) ||
        (payment.token && seenTokens.has(payment.token))) return total;
    if (payment.id) seenIds.add(payment.id);
    if (payment.token) seenTokens.add(payment.token);
    if (month !== 'Todos' && !payment.date?.startsWith(month)) return total;

    const baseAmount=payment.baseAmount??payment.amount;
    // A previsão dos acordos considera a parcela inteira.
    if (payment.agreement || agreements.some(a => a.id === payment.loanId) || payment.type === 'Juros') {
      return total + Math.min(baseAmount,Number.isSafeInteger(payment.interestAmount)?Math.max(0,payment.interestAmount):baseAmount);
    }

    // Importações e integrações podem trazer a parcela de juros já conciliada.
    // Quando explícita, ela prevalece sobre a reconstrução pelo histórico local.
    if (Number.isSafeInteger(payment.interestAmount)) {
      return total + Math.min(baseAmount, Math.max(0, payment.interestAmount));
    }

    // Nos empréstimos, mantém a alocação existente: juros antes do capital.
    // touched guarda o saldo pago ANTES deste pagamento, inclusive na quitação.
    const loan = loans.find(l => l.id === payment.loanId);
    const interest = (payment.touched || []).reduce((sum: number, before: any) => {
      const installment = loan?.installments.find((p: any) => p.id === before.id);
      return sum + Math.max(0, (installment?.interest || 0) - before.paid);
    }, 0);
    return total + Math.min(baseAmount, interest);
  }, 0);
}
