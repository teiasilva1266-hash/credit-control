import { getFirebaseUser } from "../../../firebase-auth";
import { createFirestoreAccessTokenProvider } from "../../../firebase-service-account";
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store",Vary:"Authorization"}});
function root(projectId:string,uid:string){return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/accounts/${encodeURIComponent(uid)}/backups`;}
export async function GET(request:Request){
 const user=await getFirebaseUser(request);if(!user)return json({error:"Acesso Firebase não autorizado."},401);
 const projectId=process.env.FIREBASE_PROJECT_ID?.trim();if(!projectId)return json({error:"Firebase não configurado."},503);
 try{
  const token=await createFirestoreAccessTokenProvider(projectId)();
  const url=new URL(request.url),download=url.searchParams.get("download");
  const endpoint=download?root(projectId,user.userId)+"/"+encodeURIComponent(download):root(projectId,user.userId)+"?pageSize=100&orderBy=createTime%20desc";
  const response=await fetch(endpoint,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},cache:"no-store"});
  if(!response.ok){if(response.status===404)return json(download?{error:"Backup não encontrado."}:{items:[]});throw Error("Firestore backup query failed");}
  const result:any=await response.json();
  if(download){const f=result.fields||{};if(f.ownerId?.stringValue!==user.userId||typeof f.raw?.stringValue!=="string"||typeof f.checksum?.stringValue!=="string")return json({error:"Backup inválido ou sem titularidade confirmada."},404);const raw=f.raw.stringValue;const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw));const checksum=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");if(checksum!==f.checksum.stringValue)return json({error:"A verificação de integridade do backup falhou."},409);let data:any;try{data=JSON.parse(raw);}catch{return json({error:"Conteúdo do backup inválido."},409);}return json({id:download,data,checksum,version:Number(f.version?.integerValue||0)});}
  const items=(result.documents||[]).flatMap((doc:any)=>{const f=doc.fields||{},id=doc.name?.split("/").pop();if(!id||f.ownerId?.stringValue!==user.userId||typeof f.raw?.stringValue!=="string")return [];let data:any;try{data=JSON.parse(f.raw.stringValue);}catch{return [];}return [{id,created:f.created?.timestampValue||doc.createTime||"",version:Number(f.version?.integerValue||0),reason:f.reason?.stringValue||"Backup automático",size:new TextEncoder().encode(f.raw.stringValue).byteLength,checksum:f.checksum?.stringValue||"",valid:true,counts:{clients:data.clients?.length||0,loans:data.loans?.length||0,agreements:data.agreements?.length||0,payments:data.payments?.length||0}}];});
  return json({items,currentVersion:0,hasAccount:true,cursor:null});
 }catch{return json({error:"Não foi possível consultar os backups Firebase."},503);}
}
