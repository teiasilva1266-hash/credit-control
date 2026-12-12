import { getFirebaseUser } from "../../../firebase-auth";
import { createFirestoreAccessTokenProvider } from "../../../firebase-service-account";
import { FirestoreIncidentRepository } from "../../../../lib/persistence/firestore-incidents";
import { cleanIncident } from "../../../../lib/error-monitor";

const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store",Vary:"Authorization"}});
function repository(){
 const projectId=process.env.FIREBASE_PROJECT_ID?.trim();
 if(!projectId)throw new Error("Firebase não configurado.");
 return new FirestoreIncidentRepository({projectId,getAccessToken:createFirestoreAccessTokenProvider(projectId)});
}
export async function GET(request:Request){
 const user=await getFirebaseUser(request);
 if(!user)return json({error:"Acesso Firebase não autorizado."},401);
 try{return json({items:await repository().list(user.userId)});}
 catch{return json({error:"Histórico de erros Firebase indisponível."},503);}
}
export async function POST(request:Request){
 const user=await getFirebaseUser(request);
 if(!user)return json({error:"Acesso Firebase não autorizado."},401);
 if(request.headers.get("origin")!==new URL(request.url).origin)return json({error:"Origem inválida."},403);
 const raw=await request.text();
 if(raw.length>1024)return json({error:"Registro muito grande."},413);
 let body:any;try{body=JSON.parse(raw);}catch{return json({error:"Registro inválido."},400);}
 if(!body||typeof body!=="object"||Array.isArray(body))return json({error:"Registro inválido."},400);
 try{
  const repo=repository();
  if(body.action==="review"){
   if(typeof body.key!=="string"||body.key.length>80||typeof body.lastSeen!=="string"||body.lastSeen.length>30)return json({error:"Registro inválido."},400);
   const changed=await repo.review(user.userId,body.key,body.lastSeen);
   return changed?json({ok:true}):json({error:"O registro mudou. Atualize a lista."},409);
  }
  const event=cleanIncident(body);
  if(!event)return json({error:"Registro inválido."},400);
  return json({ok:true,key:await repo.record(user.userId,event)});
 }catch{return json({error:"Não foi possível guardar o registro de erro."},503);}
}
