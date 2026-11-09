const fields=['name','document','phone','email','status','notes','cep','state','street','number','complement','district','city'] as const;
const digits=(s:string)=>s.replace(/\D/g,'');
export function planClientImport(existing:any[],input:any){
 if(!Array.isArray(input)||!input.length||input.length>1000)throw Error('Informe entre 1 e 1.000 clientes.');
 const added:any[]=[],skipped:any[]=[],seen=new Set<string>();
 for(const item of input){
  if(!item||typeof item!=='object'||Array.isArray(item))throw Error('Cadastro inválido.');
  const c:any={};
  if(typeof item.sourceId!=='string'||!/^hercules:[a-zA-Z0-9_-]{1,100}$/.test(item.sourceId))throw Error('Identificação da origem inválida.');
  c.sourceId=item.sourceId;
  for(const key of fields){const v=item[key]??'';if(typeof v!=='string'||v.length>(key==='notes'?4000:250))throw Error('Campo cadastral inválido ou muito longo.');c[key]=v;}
  if(!c.name.trim()||!digits(c.document))throw Error('Cliente sem nome ou documento na origem.');
  if(!['Ativo','Bloqueado'].includes(c.status))throw Error('Status do cliente inválido.');
  if(seen.has(c.sourceId))throw Error('Identificação repetida no arquivo.');seen.add(c.sourceId);
  const all=[...existing,...added];const byOrigin=all.find(x=>x.sourceId===c.sourceId);
  if(byOrigin){if(fields.some(k=>(byOrigin[k]??'')!==c[k])||byOrigin.deleted)throw Error('Um cliente desta origem já existe com alterações. Revise antes de importar.');skipped.push(c);continue;}
  const byDocument=all.find(x=>digits(String(x.document||''))===digits(c.document));
  if(byDocument)throw Error('Documento já cadastrado. Revise os clientes repetidos antes de importar.');
  c.importedDocument=true;added.push(c);
 }
 return {added,skipped,documentWarnings:added.filter(c=>![11,14].includes(digits(c.document).length)).length};
}
