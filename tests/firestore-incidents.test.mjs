import test from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "./load-module.mjs";
const { FirestoreIncidentRepository } = await import(await moduleUrl(new URL("../lib/persistence/firestore-incidents.ts", import.meta.url)));
const fields = {id:{stringValue:"network_dados_503"},code:{stringValue:"network"},area:{stringValue:"dados"},status:{integerValue:"503"},occurrences:{integerValue:"2"},firstSeen:{stringValue:"2026-12-12T00:00:00.000Z"},lastSeen:{stringValue:"2026-12-12T00:01:00.000Z"},reviewedAt:{nullValue:"NULL_VALUE"}};
test("incident repository scopes list query to the authenticated owner collection", async()=>{
 let called="";
 const repo=new FirestoreIncidentRepository({projectId:"credit-control-novo",getAccessToken:async()=>"token",fetchImpl:async(url,init)=>{
  called=String(url);assert.equal(init.method,"POST");
  return Response.json([{document:{fields}}]);
 }});
 const rows=await repo.list("firebase_uid_1");
 assert.match(called,/documents\/users\/firebase_uid_1\/incidents:runQuery$/);
 assert.equal(rows[0].occurrences,2);
 assert.equal(rows[0].code,"network");
});
test("incident review uses an updateTime precondition and checks lastSeen", async()=>{
 let calls=0;
 const repo=new FirestoreIncidentRepository({projectId:"credit-control-novo",getAccessToken:async()=>"token",fetchImpl:async(url,init)=>{
  calls++;
  if(calls===1)return Response.json({updateTime:"2026-12-12T00:00:00Z",fields});
  assert.equal(init.method,"PATCH");
  assert.match(String(url),/currentDocument.updateTime=/);
  return Response.json({updateTime:"2026-12-12T00:02:00Z"});
 }});
 assert.equal(await repo.review("firebase_uid_1","network_dados_503","2026-12-12T00:01:00.000Z"),true);
 assert.equal(calls,2);
});
test("incident repository rejects owner path traversal", async()=>{
 const repo=new FirestoreIncidentRepository({projectId:"credit-control-novo",getAccessToken:async()=>"token",fetchImpl:async()=>{throw Error("network should not run")}});
 await assert.rejects(()=>repo.list("../other"),/Identificador de usuário inválido/);
});
