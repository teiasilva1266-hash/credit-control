export class ApiError extends Error{constructor(message:string,public status=0,public latest:any=null){super(message)}}
export async function readApiJson(response:Response){
 if(response.status===401||response.status===403||response.redirected)throw new ApiError('Sua sessão precisa ser renovada. Entre novamente na mesma conta para continuar.',response.status===403?403:401);
 const raw=await response.text();let value:any;
 try{value=JSON.parse(raw)}catch{throw new ApiError('O servidor não respondeu corretamente. Não foi possível confirmar a operação; tente novamente em instantes.',response.status>=400?response.status:502)}
 if(!value||typeof value!=='object'||Array.isArray(value))throw new ApiError('Resposta incompleta do servidor. Tente novamente em instantes.',502);
 if(!response.ok)throw new ApiError(typeof value.error==='string'?value.error:'Não foi possível concluir a operação.',response.status);
 return value;
}
export function accountResult(value:any){
 if(!value?.data||!['clients','loans','payments'].every(k=>Array.isArray(value.data[k]))||!Number.isSafeInteger(value.version))throw new ApiError('Não foi possível confirmar os dados retornados pelo servidor. Tente novamente.',502);
 return value;
}
export function actionWasSaved(data:any,action:any){
 if(typeof action.token!=='string'||!action.token)return false;
 return action.type==='loan'?data.loans.some((l:any)=>l.creationToken===action.token):action.type==='payment'?data.payments.some((p:any)=>p.token===action.token):action.type==='adjustLoan'?(data.audit||[]).some((e:any)=>e.token===action.token):false;
}
// Reconcile a failed write by reading. Never repeat POST automatically.
function firebaseHeaders(extra:Record<string,string>={}){
 if(typeof window==='undefined')throw new ApiError('Sessão Firebase indisponível.',401);
 let session:any=null;try{session=JSON.parse(sessionStorage.getItem('cc-firebase-session-v1')||'null')}catch{}
 if(!session?.idToken||!Number.isFinite(session.expiresAt)||session.expiresAt<=Date.now()+30000)throw new ApiError('Sua sessão expirou. Entre novamente.',401);
 return {...extra,Authorization:'Bearer '+session.idToken};
}
export async function saveAccount(fetcher:typeof fetch,action:any,version:number){
 try{return accountResult(await readApiJson(await fetcher('/api/firebase/data',{method:'POST',credentials:'same-origin',headers:firebaseHeaders({'Content-Type':'application/json',Accept:'application/json'}),body:JSON.stringify({...action,version})})));}
 catch(error:any){
  const failure=error instanceof ApiError?error:new ApiError('A conexão foi interrompida. Não foi possível confirmar se o registro foi salvo.');
  if([400,401,403].includes(failure.status))throw failure;
  try{const latest=accountResult(await readApiJson(await fetcher('/api/firebase/data',{cache:'no-store',credentials:'same-origin',headers:firebaseHeaders({Accept:'application/json'})})));if(actionWasSaved(latest.data,action))return {...latest,recoveredWrite:true};failure.latest=latest;}catch{}
  throw failure;
 }
}

export async function readBackupDownload(response:Response){
 const value=await readApiJson(response);
 if(!['clients','loans','payments'].every(k=>Array.isArray(value[k]))||(value.agreements!==undefined&&!Array.isArray(value.agreements)))throw new ApiError('O arquivo recebido não é um backup válido. Nenhum arquivo foi baixado.',502);
 return new Blob([JSON.stringify(value,null,2)],{type:'application/json;charset=utf-8'});
}
