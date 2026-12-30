import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import ts from "typescript";

const source=await readFile(new URL("../src/navigation.ts",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}});
const {parseRoute,routeHash,createNavigation,mainRoute}=await import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"));

const master={page:"masters",company:"RNM - Landim"}, map={page:"network",company:master.company}, hist={page:"history",company:master.company};
function browser(hash=""){
  const entries=[{hash,state:null}];let cursor=0;
  const listeners=new Set();
  return {
    entries,
    get cursor(){return cursor},
    location:{get hash(){return entries[cursor].hash}},
    history:{
      get state(){return entries[cursor].state},
      replaceState(state,_title,hash){entries[cursor]={state,hash}},
      pushState(state,_title,hash){entries.splice(cursor+1);entries.push({state,hash});cursor++},
      go(delta){const next=cursor+delta;if(next<0||next>=entries.length)return;cursor=next;for(const listener of listeners)listener({state:entries[cursor].state})}
    },
    addEventListener(type,fn){assert.equal(type,"popstate");listeners.add(fn)},
    removeEventListener(type,fn){assert.equal(type,"popstate");listeners.delete(fn)}
  };
}

test("hash links round-trip company names, tabs and admin; malformed links are safe",()=>{
  for(const company of ["RNM - Landim","Empresa / Açores #1","A&B + C","100%"]){
    for(const page of ["masters","history","network"]){
      const route={page,company};assert.deepEqual(parseRoute(routeHash(route)),route);
    }
  }
  assert.deepEqual(parseRoute("#/administracao"),{page:"companies"});
  for(const hash of ["","#/","#/empresa/%E0%A4%A/mapa","#/empresa//masters","#/empresa/RNM/unknown","#/empresa/Sem%20empresa/mapa"]){
    assert.deepEqual(parseRoute(hash),mainRoute);
  }
});

test("normal back and forward, no redundant history when clicking the active tab",()=>{
  const b=browser(), seen=[];
  const nav=createNavigation(b,r=>seen.push(r),()=>true);
  assert.equal(b.location.hash,"#/");
  nav.navigate(master);nav.navigate(map);nav.navigate(map);
  assert.equal(b.entries.length,3);
  b.history.go(-1);assert.deepEqual(seen.at(-1),master);
  b.history.go(-1);assert.deepEqual(seen.at(-1),mainRoute);
  b.history.go(2);assert.deepEqual(seen.at(-1),map);
  nav.dispose();
});

test("cancelled back/forward preserves current route, draft and forward history",()=>{
  const b=browser(), seen=[];let allow=true;
  const nav=createNavigation(b,r=>seen.push(r),()=>allow);
  nav.navigate(master);nav.navigate(map);nav.navigate(hist);
  b.history.go(-1);assert.deepEqual(seen.at(-1),map);
  allow=false;
  b.history.go(-1);assert.equal(b.location.hash,routeHash(map));assert.deepEqual(seen.at(-1),map);
  b.history.go(1);assert.equal(b.location.hash,routeHash(map));assert.equal(b.entries.length,4);
  assert.equal(nav.navigate(mainRoute),false);
  allow=true;b.history.go(1);assert.deepEqual(seen.at(-1),hist);
  b.history.go(-2);assert.deepEqual(seen.at(-1),master);
  nav.dispose();
});

test("refresh preserves a direct URL and traversal index; admin route contains no credentials",()=>{
  const b=browser(routeHash(master));let nav=createNavigation(b,()=>{},()=>true);
  nav.navigate({page:"companies"});const before=b.history.state;
  nav.dispose();
  const seen=[];nav=createNavigation(b,r=>seen.push(r),()=>true);
  assert.deepEqual(b.history.state,before);
  assert.deepEqual(Object.keys(b.history.state).sort(),["index","rnmNavigation"]);
  b.history.go(-1);assert.deepEqual(seen.at(-1),master);
  b.history.go(1);assert.deepEqual(seen.at(-1),{page:"companies"});
  nav.navigate(mainRoute,true);assert.equal(b.entries.length,2);
  assert.equal(b.location.hash,"#/");
  nav.dispose();
});

test("unknown fragment does not discard unsaved data",()=>{
  const b=browser(routeHash(map)), seen=[];
  const nav=createNavigation(b,r=>seen.push(r),()=>false);
  b.history.pushState(null,"",routeHash(hist));
  // Simulate the untagged traversal created by editing the URL fragment.
  b.history.go(-1);b.history.go(1);
  assert.equal(b.location.hash,routeHash(map));
  assert.deepEqual(seen,[]);
  nav.dispose();
});

test("address links encode the exact company, master and physical line",()=>{
  for(const bus of [1,2]){
    const r={page:"addresses",company:"Empresa / Açores #1",masterId:"master / # 1",bus};
    assert.deepEqual(parseRoute(routeHash(r)),r);
  }
  for(const hash of ["#/empresa/RNM/enderecos//1","#/empresa/RNM/enderecos/m/3","#/empresa/RNM/enderecos/%E0%A4%A/2","#/empresa/Sem%20empresa/enderecos/m/1"])assert.deepEqual(parseRoute(hash),mainRoute);
});
test("address screen uses one history entry; line change replaces it and return restores the master list",()=>{
  const b=browser(),seen=[],nav=createNavigation(b,r=>seen.push(r),()=>true);
  const a={page:"addresses",company:master.company,masterId:"m1",bus:1};
  nav.navigate(master);nav.navigate(a);nav.navigate({...a,bus:2},true);
  assert.equal(b.entries.length,3); assert.ok(nav.returnTo(master));assert.deepEqual(seen.at(-1),master);
  b.history.go(1);assert.deepEqual(seen.at(-1),{...a,bus:2});nav.dispose();
});
test("return to master list protects an unsaved address edit and supports a directly opened link",()=>{
  const a={page:"addresses",company:master.company,masterId:"m1",bus:1};
  const b=browser(),seen=[];let allow=true;const nav=createNavigation(b,r=>seen.push(r),()=>allow);
  nav.navigate(master);nav.navigate(a);allow=false;nav.returnTo(master);
  assert.equal(b.location.hash,routeHash(a));assert.deepEqual(seen.at(-1),a);
  allow=true;nav.returnTo(master);assert.deepEqual(seen.at(-1),master);nav.dispose();
  const direct=browser(routeHash(a));const d=createNavigation(direct,()=>{},()=>true);
  assert.ok(d.returnTo(master));assert.equal(direct.entries.length,1);assert.equal(direct.location.hash,routeHash(master));d.dispose();
});

test("new master route preserves company and guards returning with a draft",()=>{
  for(const company of ["RNM - Landim","Empresa / Açores #1","A&B + C"]){
    const r={page:"new-master",company};assert.deepEqual(parseRoute(routeHash(r)),r);
  }
  for(const hash of ["#/empresa//novo-master","#/empresa/Sem%20empresa/novo-master","#/empresa/%E0%A4%A/novo-master"])assert.deepEqual(parseRoute(hash),mainRoute);
  const a={page:"new-master",company:master.company},b=browser(),seen=[];
  let allow=true;const nav=createNavigation(b,r=>seen.push(r),()=>allow);
  nav.navigate(master);nav.navigate(a);allow=false;nav.returnTo(master);
  assert.equal(b.location.hash,routeHash(a));
  allow=true;nav.returnTo(master);assert.deepEqual(seen.at(-1),master);
  b.history.go(1);assert.deepEqual(seen.at(-1),a);
  nav.dispose();
});

test("individual master history routes encode exact company/master and preserve back navigation",()=>{
  const a={page:"master-history",company:"Empresa / Açores #1",masterId:"master / # 1"};
  assert.deepEqual(parseRoute(routeHash(a)),a);
  for(const hash of ["#/empresa/RNM/historico-master/","#/empresa/Sem%20empresa/historico-master/m1","#/empresa/RNM/historico-master/%E0%A4%A"])assert.deepEqual(parseRoute(hash),mainRoute);
  const b=browser(),seen=[],nav=createNavigation(b,r=>seen.push(r),()=>true);
  nav.navigate(master);nav.navigate({...a,company:master.company});nav.returnTo(master);
  assert.deepEqual(seen.at(-1),master);b.history.go(1);
  assert.equal(seen.at(-1).masterId,a.masterId);nav.dispose();
});

test("mobile position and history links identify the physical bus and exact address",()=>{
  const base={company:"Empresa / Açores #1",masterId:"master / # 1",bus:2,position:"31B"};
  for(const page of ["position","address-history","valve-history"]){
    const r={...base,page,...(page==="valve-history"?{valveId:"valve / id"}:{})};assert.deepEqual(parseRoute(routeHash(r)),r);
  }
  for(const hash of ["#/empresa/RNM/valvula/m/1/32A","#/empresa/RNM/valvula/m/3/1A","#/empresa/RNM/historico-valvula/m/1/1A","#/empresa/RNM/historico-endereco/m/1/1A/v","#/empresa/Sem%20empresa/valvula/m/1/1A"])assert.deepEqual(parseRoute(hash),mainRoute);
  const a={page:"addresses",company:master.company,masterId:"m1",bus:2},v={page:"position",company:master.company,masterId:"m1",bus:2,position:"1A"},h={...v,page:"address-history"};
  const b=browser(),seen=[],nav=createNavigation(b,r=>seen.push(r),()=>true);
  nav.navigate(a);nav.navigate(v);nav.navigate(h);b.history.go(-1);assert.deepEqual(seen.at(-1),v);nav.returnTo(a);assert.deepEqual(seen.at(-1),a);nav.dispose();
});

test("mobile edit-master route retains exact company and master across back navigation",()=>{
  const a={page:"edit-master",company:"Empresa / Açores #1",masterId:"master / # 1"};
  assert.deepEqual(parseRoute(routeHash(a)),a);
  for(const hash of ["#/empresa/RNM/editar-master/","#/empresa/Sem%20empresa/editar-master/m1","#/empresa/RNM/editar-master/%E0%A4%A"])assert.deepEqual(parseRoute(hash),mainRoute);
  const b=browser(),seen=[],nav=createNavigation(b,r=>seen.push(r),()=>true);
  nav.navigate(master);nav.navigate({...a,company:master.company});nav.returnTo(master);
  assert.deepEqual(seen.at(-1),master);b.history.go(1);assert.equal(seen.at(-1).masterId,a.masterId);nav.dispose();
});
