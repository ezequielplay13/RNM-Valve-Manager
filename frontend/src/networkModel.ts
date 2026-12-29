import type {SharedState, Identity} from "./githubStorage";
export type Bus = 1 | 2;
export type Point = {x:number;y:number};
export type NetworkNode = Point & {id:string;parentId:string|null;valveId?:string;description?:string};
export type NetworkMap = {masterId:string;bus:Bus;nodes:NetworkNode[]};
export const GRID=20;
export const snap=(p:Point):Point=>({x:Math.round(p.x/GRID)*GRID,y:Math.round(p.y/GRID)*GRID});
export const initialMap=(masterId:string,bus:Bus):NetworkMap=>({masterId,bus,nodes:[{id:"root",parentId:null,x:0,y:0},{id:"end",parentId:"root",x:320,y:0}]});
export const signature=(map:NetworkMap|undefined)=>map?JSON.stringify(map):"";
export const findMap=(s:SharedState,masterId:string,bus:Bus)=>s.networkMaps?.find(m=>m.masterId===masterId&&m.bus===bus);
export function projected(p:Point,a:Point,b:Point):Point {
  const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
  const t=len?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len)):0;
  return {x:a.x+t*dx,y:a.y+t*dy};
}
export function splitEdge(map:NetworkMap,childId:string,p:Point,id:string):{map:NetworkMap;nodeId:string}{
  const child=map.nodes.find(n=>n.id===childId),parent=map.nodes.find(n=>n.id===child?.parentId);
  if(!child||!parent)throw Error("Segmento inexistente.");
  const q=projected(p,parent,child);
  if(Math.hypot(q.x-parent.x,q.y-parent.y)<10)return {map,nodeId:parent.id};
  if(Math.hypot(q.x-child.x,q.y-child.y)<10)return {map,nodeId:child.id};
  return {map:{...map,nodes:[...map.nodes.map(n=>n.id===childId?{...n,parentId:id}:n),{id,parentId:parent.id,...q}]},nodeId:id};
}
export function addBranch(map:NetworkMap,parentId:string,p:Point,id:string):NetworkMap {
  const parent=map.nodes.find(n=>n.id===parentId);
  if(!parent||Math.hypot(p.x-parent.x,p.y-parent.y)<10)throw Error("Escolhe um ponto distinto para a extremidade.");
  return {...map,nodes:[...map.nodes,{id,parentId,...p}]};
}
export function attachValve(map:NetworkMap,nodeId:string,valveId:string):NetworkMap {
  if(nodeId==="root"||!map.nodes.some(n=>n.id===nodeId&&!n.valveId))throw Error("Escolhe um ponto livre do cabo.");
  if(map.nodes.some(n=>n.valveId===valveId))throw Error("A válvula já está no mapa.");
  return {...map,nodes:map.nodes.map(n=>n.id===nodeId?{...n,valveId}:n)};
}
export function removeValveFromMap(map:NetworkMap,nodeId:string):NetworkMap {
  return {...map,nodes:map.nodes.map(n=>{if(n.id!==nodeId)return n;const {valveId,...rest}=n;return rest;})};
}
export function removePoint(map:NetworkMap,nodeId:string):NetworkMap {
  const n=map.nodes.find(n=>n.id===nodeId);
  if(!n||!n.parentId||n.valveId)throw Error("Retira primeiro a válvula do desenho.");
  const children=map.nodes.filter(x=>x.parentId===nodeId);
  if(children.length){
    // At a junction, keep the continuation of the incoming cable. Only remove
    // the unambiguous offshoot; never guess when the geometry is ambiguous.
    let pending=[...children];
    if(children.length>1){
      const parent=map.nodes.find(x=>x.id===n.parentId)!;
      const dx=n.x-parent.x,dy=n.y-parent.y;
      const incoming=Math.hypot(dx,dy);
      const ranked=children.map(child=>{
        const x=child.x-n.x,y=child.y-n.y;
        const length=Math.hypot(x,y);
        return {child,alignment:incoming&&length?(dx*x+dy*y)/(incoming*length):-1};
      }).sort((a,b)=>b.alignment-a.alignment);
      if(ranked.length!==2||ranked[0].alignment<.8||ranked[0].alignment-ranked[1].alignment<.2){
        throw Error("Não é possível distinguir a continuação do cabo. Seleciona o ponto da ramificação que pretendes eliminar.");
      }
      pending=[ranked[1].child];
    }
    const removed=new Set<string>();
    while(pending.length){
      const child=pending.pop()!;
      if(removed.has(child.id))continue;
      if(child.valveId)throw Error("Este caminho contém válvulas. Retira-as primeiro do desenho.");
      removed.add(child.id);
      pending.push(...map.nodes.filter(x=>x.parentId===child.id));
    }
    return {...map,nodes:map.nodes.filter(x=>!removed.has(x.id))};
  }
  if(map.nodes.length<=2)throw Error("Mantém pelo menos um segmento de cabo.");
  return {...map,nodes:map.nodes.filter(x=>x.id!==nodeId).map(x=>x.parentId===nodeId?{...x,parentId:n.parentId}:x)};
}
export function movePoint(map:NetworkMap,nodeId:string,p:Point):NetworkMap {
  return {...map,nodes:map.nodes.map(n=>n.id===nodeId&&n.parentId?{...n,...p}:n)};
}
export function describePoint(map:NetworkMap,nodeId:string,description:string):NetworkMap {
  const value=description.trim();
  if(value.length>80||!map.nodes.some(n=>n.id===nodeId&&n.parentId))throw Error("Descrição ou ponto inválido.");
  return {...map,nodes:map.nodes.map(n=>{if(n.id!==nodeId)return n;const {description:previous,...rest}=n;return value?{...rest,description:value}:rest;})};
}
export function validMap(value:unknown):value is NetworkMap {
  if(!value||typeof value!=="object")return false;
  const m=value as NetworkMap;
  if(typeof m.masterId!=="string"||![1,2].includes(m.bus)||!Array.isArray(m.nodes)||m.nodes.length<2||m.nodes.length>2000)return false;
  if(!m.nodes.every(n=>n&&typeof n.id==="string"&&n.id&&Number.isFinite(n.x)&&Number.isFinite(n.y)&&Math.abs(n.x)<=1e7&&Math.abs(n.y)<=1e7&&(n.parentId===null||typeof n.parentId==="string")&&(n.valveId===undefined||typeof n.valveId==="string"&&n.valveId)&&(n.description===undefined||(typeof n.description==="string"&&n.description.length<=80))))return false;
  const byId=new Map(m.nodes.map(n=>[n.id,n]));
  const root=byId.get("root");
  if(byId.size!==m.nodes.length||!root||root.parentId!==null||root.valveId||root.x!==0||root.y!==0)return false;
  const valves=m.nodes.flatMap(n=>n.valveId?[n.valveId]:[]);
  if(new Set(valves).size!==valves.length)return false;
  for(const node of m.nodes){
    let n:NetworkNode|undefined=node;const seen=new Set<string>();
    while(n&&n.id!=="root"){
      if(seen.has(n.id)||!n.parentId)return false;
      seen.add(n.id);n=byId.get(n.parentId);
    }
    if(!n)return false;
  }
  return true;
}
export function saveNetworkMap(state:SharedState,actor:Identity,map:NetworkMap,expected:string):SharedState {
  if(!actor.admin)throw Error("Operação reservada ao administrador.");
  if(!validMap(map)||!state.masters.some(m=>m.active&&m.id===map.masterId))throw Error("Mapa ou Master inválido.");
  if(state.leases.some(l=>l.masterId===map.masterId&&Date.parse(l.expiresAt)>Date.now()))throw Error("O Master está em edição. Tenta novamente mais tarde.");
  const current=findMap(state,map.masterId,map.bus);
  if(signature(current)!==expected)throw Error("O mapa foi alterado por outro utilizador. Atualiza o mapa antes de gravar.");
  const available=new Set(state.assignments.filter(a=>a.masterId===map.masterId&&(a.bus??1)===map.bus&&state.valves.some(v=>v.active&&v.id===a.valveId)).map(a=>a.valveId));
  if(map.nodes.some(n=>n.valveId&&!available.has(n.valveId)))throw Error("Há válvulas que já não pertencem a esta linha. Retira-as do desenho antes de gravar.");
  return {...state,networkMaps:[...(state.networkMaps??[]).filter(m=>m.masterId!==map.masterId||m.bus!==map.bus),map]};
}
export type Camera=Point & {scale:number};
export function zoomCamera(camera:Camera,at:Point,factor:number):Camera{
  const scale=Math.min(3,Math.max(.15,camera.scale*factor));
  const ratio=scale/camera.scale;
  return {x:at.x-(at.x-camera.x)*ratio,y:at.y-(at.y-camera.y)*ratio,scale};
}

/** Two-finger zoom and translation, anchored at the original midpoint. */
export function pinchCamera(camera:Camera,first:Point,second:Point,nextFirst:Point,nextSecond:Point):Camera {
  const midpoint=(a:Point,b:Point):Point=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const start=midpoint(first,second),end=midpoint(nextFirst,nextSecond);
  const oldDistance=Math.max(1,Math.hypot(first.x-second.x,first.y-second.y));
  const distance=Math.hypot(nextFirst.x-nextSecond.x,nextFirst.y-nextSecond.y);
  const next=zoomCamera(camera,start,distance/oldDistance);
  return {...next,x:next.x+end.x-start.x,y:next.y+end.y-start.y};
}
