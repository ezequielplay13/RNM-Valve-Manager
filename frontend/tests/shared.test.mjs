import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import {createHash} from "node:crypto";

// Transpile the same browser modules, without a network or any real credentials.
// Data URLs cannot resolve relative imports. Resolve the real shared map
// module explicitly so githubStorage exercises the production validator.
const moduleUrl=(file,dependencies={})=>{
  const {outputText}=ts.transpileModule(readFileSync(new URL("../src/"+file,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
  const linked=outputText.replace(/(from\s+["'])(\.\/[^"']+)(["'])/g,(_match,open,specifier,close)=>{
    assert.ok(dependencies[specifier], "Missing test module dependency: "+specifier);
    return open+dependencies[specifier]+close;
  });
  return "data:text/javascript;base64,"+Buffer.from(linked).toString("base64");
};
const networkUrl=moduleUrl("networkModel.ts");
const d=await import(moduleUrl("sharedDomain.ts"));
const g=await import(moduleUrl("githubStorage.ts",{"./networkModel":networkUrl}));
const m=await import(networkUrl);
const admin={login:"owner",admin:true}, editor={login:"editor",admin:false};
const session=(masterId,holder="editor",editId=crypto.randomUUID())=>({masterId,holder,editId});
const stamp=()=>({id:crypto.randomUUID(),date:new Date().toISOString()});
const initial=()=>({schemaVersion:1,companies:["RNM","Other"],masters:["a","b","c"].map((id,i)=>({id,name:id,company:i===2?"Other":"RNM",location:"L",ip:"",note:"",active:true})),valves:[],assignments:[],history:[],leases:[]});
const install=(s,a,key="1A")=>d.saveValve(d.lockMasters(s,[a.masterId],a),a,key,undefined,{name:"V1",note:"anterior"},"v",editor,stamp());
test("same Master blocks another editor or another tab of same user",()=>{
  const a=session("a"),b=session("a","owner"),otherTab=session("a");
  const s=d.lockMasters(initial(),["a"],a);
  assert.throws(()=>d.lockMasters(s,["a"],b),/em edição/);
  assert.throws(()=>d.lockMasters(s,["a"],otherTab),/em edição/);
  assert.equal(d.lockMasters(s,["b"],session("b")).leases.length,2);
});
test("expiration, renewal, release and stale session",()=>{
  const a=session("a"),b=session("a","owner"),now=Date.now();
  const locked=d.lockMasters(initial(),["a"],a,now);
  const extended=d.renewLease(locked,a,now+60_000);
  assert.ok(Date.parse(extended.leases[0].expiresAt)>Date.parse(locked.leases[0].expiresAt));
  assert.throws(()=>d.renewLease(locked,a,now+180_001),/expirou/);
  const next=d.lockMasters(locked,["a"],b,now+180_001);
  assert.throws(()=>d.requireLease(next,a,"a",now+180_001),/expirou/);
  assert.equal(d.releaseLease(next,a).leases.length,1);
  assert.equal(d.releaseLease(next,b).leases.length,0);
});
test("old observation and identity survive edits, two-bus transfer and removal",()=>{
  const a=session("a"),b=session("b");
  let s=install(initial(),a);
  s=d.saveValve(d.lockMasters(s,["a"],a),a,"1A","v",{name:"V2",note:"novo"},"unused",editor,stamp());
  assert.equal(s.history[0].previousObservation,"anterior");
  assert.equal(s.history[1].observation,"anterior");
  assert.equal(s.valves[0].id,"v");
  const source=d.lockMasters(s,["a"],a);
  const blocked=d.lockMasters(source,["b"],session("b","owner"));
  assert.throws(()=>d.transferValve(blocked,a,"1A","v","b","2:31B",editor,stamp()),/em edição/);
  assert.equal(blocked.assignments[0].masterId,"a");
  assert.throws(()=>d.transferValve(source,a,"1A","v","c","1A",editor,stamp()),/mesma empresa/);
  s=d.transferValve(source,a,"1A","v","b","2:31B",editor,stamp());
  assert.equal(s.assignments[0].bus,2);
  assert.equal(s.history[0].from.masterId,"a");
  assert.equal(s.history[0].to.masterId,"b");
  assert.equal(s.history[0].to.position,"31B");
  assert.equal(s.leases.length,0);
  s=d.removeValve(d.lockMasters(s,["b"],b),b,"2:31B","v",editor,stamp());
  assert.equal(s.assignments.length,0);
  assert.equal(s.valves[0].active,false);
  assert.equal(s.history.length,4);
  g.assertState(s);
});
test("master edit history, company constraints and archived deletion",()=>{
  let s=initial(),a=session("a");
  const input={name:"a",location:"Novo local",company:"RNM",ip:"192.0.2.1",note:""};
  s=d.updateMaster(d.lockMasters(s,["a"],a),a,input,editor,Array.from({length:4},stamp));
  assert.equal(s.history.length,2);
  assert.ok(s.history.some(h=>h.operation==="Alteração de localização"));
  assert.throws(()=>d.removeCompany(s,"RNM"),/associados/);
  assert.throws(()=>d.deleteMaster(d.lockMasters(s,["a"],a),"a",admin,stamp()),/em edição/);
  s=d.deleteMaster(s,"a",admin,stamp());
  assert.equal(s.masters.find(m=>m.id==="a").active,false);
  assert.equal(s.history.length,3);
  assert.throws(()=>d.createMaster(s,{...input,company:"Missing"},"new",editor,stamp()),/inválidos/);
});
test("GitHub transport: public reading, actual authentication and CAS conflicts",async()=>{
  const real=globalThis.fetch;
  let state=initial(),writes=0,conflict=null;
  const sha=()=>createHash("sha1").update(JSON.stringify(state)).digest("hex");
  const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json"}});
  globalThis.fetch=async (input,init={})=>{
    const url=String(input),auth=new Headers(init.headers).get("Authorization");
    if(url.includes("raw.githubusercontent.com")){assert.equal(auth,null);return response(state);}
    if(url.endsWith("/user"))return auth==="Bearer editor"?response({login:"editor"}):auth==="Bearer owner"?response({login:"owner"}):response({},401);
    if(url.endsWith("/RNM-Valve-Manager"))return response({permissions:{push:!!auth,admin:auth==="Bearer owner"}});
    if(init.method==="PUT"){
      if(!auth)return response({},401);
      const body=JSON.parse(init.body);
      if(conflict){state=conflict(state);conflict=null;return response({},409);}
      if(body.sha!==sha())return response({},409);
      state=JSON.parse(Buffer.from(body.content,"base64").toString("utf8"));writes++;
      return response({content:{sha:sha()}});
    }
    return response({type:"file",encoding:"base64",sha:sha(),content:Buffer.from(JSON.stringify(state)).toString("base64")});
  };
  try{
    assert.equal((await g.loadPublicState()).masters.length,3);
    await assert.rejects(g.transact("",s=>s),/Autenticação/);
    await assert.rejects(g.transact("editor",s=>d.addCompany(s,"Forbidden"),true),/administrador/);
    assert.equal(writes,0);
    const a=session("a"),b=session("b","owner");
    conflict=s=>d.lockMasters(s,["b"],b);
    await g.transact("editor",s=>d.lockMasters(s,["a"],a));
    assert.equal(state.leases.length,2);
    const same=session("c"),other=session("c","owner");
    conflict=s=>d.lockMasters(s,["c"],other);
    await assert.rejects(g.transact("editor",s=>d.lockMasters(s,["c"],same)),/em edição/);
    assert.equal(state.leases.find(l=>l.masterId==="c").holder,"owner");
    await g.transact("owner",s=>d.addCompany(s,"Nova"),true);
    assert.ok(state.companies.includes("Nova"));
    assert.equal(writes,2);
  }finally{globalThis.fetch=real;}
});
test("malformed duplicate addresses rejected rather than overwritten",()=>{
  const s=install(initial(),session("a"));
  s.assignments.push({...s.assignments[0]});
  assert.throws(()=>g.assertState(s),/inconsistentes/);
});

test("shared state validates real network-map topology",()=>{
  const map=m.initialMap("a",1);
  g.assertState({...initial(),networkMaps:[map]});
  assert.throws(()=>g.assertState({...initial(),networkMaps:[map,map]}),/inconsistentes/);
  const broken={...map,nodes:[map.nodes[0],{...map.nodes[1],parentId:"missing"}]};
  assert.throws(()=>g.assertState({...initial(),networkMaps:[broken]}),/inconsistentes/);
});
