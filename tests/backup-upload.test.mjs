import test from 'node:test';
import assert from 'node:assert/strict';
import {validateUploadedBackup} from '../lib/backup-upload.mjs';

const valid = () => ({
  clients:[{id:'client-1'}],
  loans:[{id:'loan-1',clientId:'client-1',installments:[]}],
  agreements:[{id:'agreement-1',clientId:'client-1',loanId:'loan-1',installments:[]}],
  payments:[
    {id:'payment-1',token:'token-1',loanId:'loan-1',amount:100,date:'2026-12-01'},
    {id:'payment-2',token:'token-2',loanId:'',amount:200,date:'2026-12-02',unresolvedSourceLoanId:'legacy-id'}
  ],
  audit:[{id:'audit-1',date:'2026-12-01'}],
  migrations:[]
});

test('accepts a valid backup and preserves historical unlinked payments',()=>{
  const input=valid();
  const result=validateUploadedBackup(input);
  assert.equal(result.clients.length,1);
  assert.equal(result.payments.length,2);
  assert.equal(result.payments[1].loanId,'');
  assert.equal(result.payments[1].unresolvedSourceLoanId,'legacy-id');
});

test('rejects duplicate record identifiers',()=>{
  const input=valid();
  input.clients.push({id:'client-1'});
  assert.throws(()=>validateUploadedBackup(input),/identificadores ausentes ou repetidos/);
});

test('rejects loans linked to missing clients',()=>{
  const input=valid();
  input.loans[0].clientId='missing';
  assert.throws(()=>validateUploadedBackup(input),/empréstimo sem cliente/);
});

test('rejects payments linked to missing contracts',()=>{
  const input=valid();
  input.payments[0].loanId='missing';
  assert.throws(()=>validateUploadedBackup(input),/pagamento vinculado a um contrato inexistente/);
});

test('rejects repeated payment tokens',()=>{
  const input=valid();
  input.payments[1].token='token-1';
  assert.throws(()=>validateUploadedBackup(input),/identificadores de pagamento repetidos/);
});
