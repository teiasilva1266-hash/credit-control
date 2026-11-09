import {responseIncident,type Incident} from './error-monitor';
// Bounded recovery: exactly one extra read. No payment, edit, deletion or restore
// request is ever replayed. Authentication and validation are not retried.
export async function recoverRequest(fetcher:typeof fetch,input:RequestInfo|URL,init:RequestInit|undefined,area:Incident['area'],report:(e:Incident)=>void){
 const method=(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();
 const signal=init?.signal||(input instanceof Request?input.signal:undefined);
 const emit=(code:Incident['code'],status=0)=>report({code,area,status});
 let attempted=false;
 for(let attempt=0;attempt<2;attempt++){
  let response:Response;
  try{response=await fetcher(input,init);}catch(error){
   if(signal?.aborted||(error as any)?.name==='AbortError')throw error;
   emit('network');
   if(method!=='GET'||attempt===1){if(attempted)emit('unresolved');throw error;}
   attempted=true;emit('retry');await new Promise(resolve=>setTimeout(resolve,350));continue;
  }
  const event=responseIncident(response.status,area);if(event)report(event);
  if(method==='GET'&&response.status>=500&&attempt===0&&!signal?.aborted){attempted=true;emit('retry');await new Promise(resolve=>setTimeout(resolve,350));continue;}
  if(attempted)emit(response.ok?'recovered':'unresolved');
  return response;
 }
 throw Error('Não foi possível concluir a leitura.');
}
