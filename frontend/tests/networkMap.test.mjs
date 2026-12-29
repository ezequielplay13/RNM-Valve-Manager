import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import ts from "typescript";
const source=await readFile(new URL("../src/networkModel.ts",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}});
const m=await import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"));
const admin={login:"admin",admin:true};
const state=()=>({schemaVersion:1,companies:["RNM"],masters:[{id:"M",name:"Master",active:true,company:"RNM",location:"Local",ip:""}],valves:[{id:"V",name:"Valve",active:true,observation:""},{id:"W",name:"Other",active:true,observation:""}],assignments:[{masterId:"M",valveId:"V",line:"A",position:"1A",bus:1},{masterId:"M",valveId:"W",line:"A",position:"2A",bus:2}],history:[],leases:[]});
test("split and extend cable without breaking its topology",()=>{
 const initial=m.initialMap("M",1);const split=m.splitEdge(initial,"end",{x:160,y:30},"junction");
 assert.equal(split.nodeId,"junction");assert.deepEqual(split.map.nodes.find(n=>n.id==="junction"),{id:"junction",parentId:"root",x:160,y:0});
 const branch=m.addBranch(split.map,"junction",{x:160,y:100},"branch");
 assert.ok(m.validMap(branch));assert.equal(branch.nodes.filter(n=>n.parentId==="junction").length,2);
 const pruned=m.removePoint(branch,"junction");
 assert.deepEqual(pruned,split.map);
 assert.ok(m.validMap(pruned));
 const moved=m.movePoint(branch,"branch",{x:200,y:120});assert.equal(moved.nodes.find(n=>n.id==="branch").x,200);
 assert.equal(branch.nodes.find(n=>n.id==="branch").x,160);
 assert.ok(m.validMap(m.removePoint(m.removePoint(moved,"branch"),"junction")));
});
test("deleting an empty offshoot preserves the main cable and its valves",()=>{
 const split=m.splitEdge(m.initialMap("M",1),"end",{x:160,y:0},"junction");
 const trunk=m.attachValve(split.map,"end","V");
 const branch=m.addBranch(trunk,"junction",{x:160,y:-120},"branch");
 const extended=m.addBranch(branch,"branch",{x:200,y:-120},"tip");
 assert.deepEqual(m.removePoint(extended,"junction"),trunk);
 assert.throws(()=>m.removePoint(m.attachValve(extended,"tip","W"),"junction"),/contém válvulas/);
 assert.throws(()=>m.removePoint(m.attachValve(branch,"junction","W"),"junction"),/Retira primeiro/);
 assert.throws(()=>m.removePoint(trunk,"root"),/Retira primeiro/);
 assert.throws(()=>m.removePoint(m.initialMap("M",1),"end"),/pelo menos um segmento/);
});
test("ambiguous junctions cannot silently delete unrelated paths",()=>{
 const split=m.splitEdge(m.initialMap("M",1),"end",{x:160,y:0},"junction");
 const branch=m.addBranch(split.map,"junction",{x:160,y:120},"branch");
 const multiple=m.addBranch(branch,"junction",{x:160,y:-120},"other");
 assert.throws(()=>m.removePoint(multiple,"junction"),/distinguir/);
 const ambiguous=m.movePoint(branch,"end",{x:160,y:-120});
 assert.throws(()=>m.removePoint(ambiguous,"junction"),/distinguir/);
 assert.ok(m.validMap(multiple));
 assert.ok(m.validMap(m.removePoint(multiple,"other")));
});
test("attach, remove and save existing valves, with independent lines",()=>{
 const s=state(), first=m.attachValve(m.initialMap("M",1),"end","V");
 assert.throws(()=>m.attachValve(first,"end","V"));
 const saved=m.saveNetworkMap(s,admin,first,"");
 assert.deepEqual(saved.assignments,s.assignments);assert.deepEqual(saved.valves,s.valves);assert.deepEqual(saved.history,s.history);
 const second=m.attachValve(m.initialMap("M",2),"end","W");
 const both=m.saveNetworkMap(saved,admin,second,"");
 assert.deepEqual(m.findMap(both,"M",1),first);assert.deepEqual(m.findMap(both,"M",2),second);
 const removed=m.removeValveFromMap(first,"end");assert.ok(!removed.nodes.find(n=>n.id==="end").valveId);
 assert.deepEqual(m.saveNetworkMap(both,admin,removed,m.signature(first)).assignments,s.assignments);
});
test("reject non-admin, stale revision, wrong bus, missing master and active lease",()=>{
 const s=state(), first=m.attachValve(m.initialMap("M",1),"end","V");
 assert.throws(()=>m.saveNetworkMap(s,{login:"editor",admin:false},first,""),/administrador/);
 assert.throws(()=>m.saveNetworkMap(s,admin,m.attachValve(m.initialMap("M",2),"end","V"),""),/linha/);
 const saved=m.saveNetworkMap(s,admin,first,"");
 assert.throws(()=>m.saveNetworkMap(saved,admin,first,""),/outro utilizador/);
 assert.throws(()=>m.saveNetworkMap({...s,masters:[]},admin,first,""),/inválido/);
 assert.throws(()=>m.saveNetworkMap({...s,leases:[{masterId:"M",expiresAt:new Date(Date.now()+1e6).toISOString()}]},admin,first,""),/edição/);
 assert.throws(()=>m.saveNetworkMap({...s,assignments:[]},admin,first,""),/linha/);
});
test("reject disconnected, cyclic or duplicate-valve maps",()=>{
 const map=m.initialMap("M",1);
 assert.equal(m.validMap({...map,nodes:[map.nodes[0],{...map.nodes[1],parentId:"end"}]}),false);
 assert.equal(m.validMap({...map,nodes:[map.nodes[0],{...map.nodes[1],parentId:"missing"}]}),false);
 assert.equal(m.validMap({...map,nodes:[...map.nodes,{...map.nodes[1]}]}),false);
 assert.equal(m.validMap({...map,nodes:[map.nodes[0],{...map.nodes[1],valveId:"V"},{id:"a",parentId:"end",x:500,y:0,valveId:"V"}]}),false);
});
test("wheel zoom keeps the same world point under the cursor",()=>{
 const camera={x:100,y:50,scale:1},at={x:250,y:200};
 const next=m.zoomCamera(camera,at,1.5);
 assert.equal((at.x-camera.x)/camera.scale,(at.x-next.x)/next.scale);
 assert.equal((at.y-camera.y)/camera.scale,(at.y-next.y)/next.scale);
 assert.equal(m.zoomCamera(camera,at,100).scale,3);
});

test("pinch zoom anchors the world point at the moving midpoint",()=>{
 const camera={x:100,y:50,scale:1};
 const next=m.pinchCamera(camera,{x:100,y:100},{x:200,y:100},{x:80,y:150},{x:280,y:150});
 assert.deepEqual(next,{x:80,y:50,scale:2});
 assert.equal((150-camera.x)/camera.scale,(180-next.x)/next.scale);
 assert.equal((100-camera.y)/camera.scale,(150-next.y)/next.scale);
});
test("pinch translation, scale limits and coincident fingers",()=>{
 const camera={x:20,y:30,scale:1};
 assert.deepEqual(m.pinchCamera(camera,{x:0,y:0},{x:100,y:0},{x:40,y:20},{x:140,y:20}),{x:60,y:50,scale:1});
 assert.equal(m.pinchCamera(camera,{x:0,y:0},{x:10,y:0},{x:0,y:0},{x:1000,y:0}).scale,3);
 assert.equal(m.pinchCamera(camera,{x:0,y:0},{x:100,y:0},{x:10,y:0},{x:10,y:0}).scale,.15);
 assert.ok(Number.isFinite(m.pinchCamera(camera,{x:0,y:0},{x:0,y:0},{x:0,y:0},{x:10,y:0}).x));
});
