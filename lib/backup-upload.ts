export type UploadedBackup = {
  clients: any[];
  loans: any[];
  agreements?: any[];
  payments: any[];
  audit?: any[];
  migrations?: any[];
  [key: string]: any;
};

function records(value: any, key: string, max: number) {
  const rows = value[key];
  if (!Array.isArray(rows) || rows.length > max || rows.some((row: any) => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw new Error('Lista inválida no backup: ' + key + '.');
  }
  const ids = rows.map((row: any) => row.id);
  if (ids.some((id: any) => typeof id !== 'string' || !id.trim() || id.length > 200) || new Set(ids).size !== ids.length) {
    throw new Error('Há identificadores ausentes ou repetidos em ' + key + '.');
  }
  return rows;
}

/**
 * Validate the exported account structure without rewriting, remapping or
 * dropping historical records. Unlinked historical payments are allowed:
 * the migration intentionally preserves them with loanId="".
 */
export function validateUploadedBackup(value: any): UploadedBackup {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('O arquivo não contém um backup JSON do Credit Control.');
  const clients = records(value, 'clients', 20000);
  const loans = records(value, 'loans', 50000);
  const agreements = value.agreements === undefined ? [] : records(value, 'agreements', 50000);
  const payments = records(value, 'payments', 100000);
  const audit = value.audit === undefined ? [] : records(value, 'audit', 200000);
  if (value.migrations !== undefined && (!Array.isArray(value.migrations) || value.migrations.length > 10000)) throw new Error('Histórico de migrações inválido.');

  const clientIds = new Set(clients.map((row: any) => row.id));
  const loanIds = new Set(loans.map((row: any) => row.id));
  const agreementIds = new Set(agreements.map((row: any) => row.id));
  for (const loan of loans) {
    if (typeof loan.clientId !== 'string' || !clientIds.has(loan.clientId)) throw new Error('Existe empréstimo sem cliente correspondente.');
    if (!Array.isArray(loan.installments)) throw new Error('Existe empréstimo sem lista de parcelas válida.');
  }
  for (const agreement of agreements) {
    if (typeof agreement.clientId !== 'string' || !clientIds.has(agreement.clientId) ||
        typeof agreement.loanId !== 'string' || !loanIds.has(agreement.loanId) ||
        !Array.isArray(agreement.installments)) {
      throw new Error('Existe acordo sem cliente, empréstimo ou parcelas correspondentes.');
    }
  }
  const tokens = new Set<string>();
  for (const payment of payments) {
    if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0 ||
        typeof payment.date !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(payment.date)) {
      throw new Error('Existe pagamento com valor ou data inválidos.');
    }
    if (payment.loanId !== '' && payment.loanId != null &&
        !loanIds.has(payment.loanId) && !agreementIds.has(payment.loanId)) {
      throw new Error('Existe pagamento vinculado a um contrato inexistente.');
    }
    if (payment.token !== undefined) {
      if (typeof payment.token !== 'string' || !payment.token || tokens.has(payment.token)) throw new Error('Há identificadores de pagamento repetidos.');
      tokens.add(payment.token);
    }
  }
  return { ...value, clients, loans, agreements, payments, audit, migrations: value.migrations || [] };
}
