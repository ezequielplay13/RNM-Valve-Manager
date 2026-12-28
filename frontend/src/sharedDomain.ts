import type { SharedState, MasterRecord, ValveRecord, Assignment, LocationSnapshot, HistoryRecord, Identity } from "./githubStorage";

export const leaseDuration = 180_000;
export type EditSession = { masterId: string; editId: string; holder: string };
export const activeLease = (s: SharedState, id: string, now = Date.now()) => s.leases.find(l => l.masterId === id && Date.parse(l.expiresAt) > now);
const own = (s: SharedState, id: string, session: EditSession, now = Date.now()) => {
  const l = activeLease(s,id,now);
  return l?.editId === session.editId && l.holder === session.holder;
};
export function getMaster(s: SharedState,id: string): MasterRecord {
  const m=s.masters.find(m=>m.id===id && m.active);
  if (!m) throw Error("Este Master já não existe.");
  return m;
}
export function lockMasters(s: SharedState, ids: string[], session: EditSession, now=Date.now()): SharedState {
  const unique=[...new Set(ids)];
  for(const id of unique){
    getMaster(s,id);
    const l=activeLease(s,id,now);
    if(l && !own(s,id,session,now)) throw Error(`Master em edição por ${l.holder}. Tenta novamente depois de terminar.`);
  }
  return {...s,leases:[...s.leases.filter(l=>Date.parse(l.expiresAt)>now && !unique.includes(l.masterId)),...unique.map(masterId=>({masterId,holder:session.holder,editId:session.editId,expiresAt:new Date(now+leaseDuration).toISOString()}))]};
}
export function requireLease(s: SharedState, session: EditSession, id=session.masterId, now=Date.now()) {
  if(!own(s,id,session,now)) throw Error("O bloqueio de edição expirou ou foi perdido. Fecha e volta a abrir para editar.");
}
export function renewLease(s: SharedState, session: EditSession, now=Date.now()) {
  requireLease(s,session,session.masterId,now);
  return lockMasters(s,[session.masterId],session,now);
}
export function releaseLease(s: SharedState, session: EditSession): SharedState {
  return {...s,leases:s.leases.filter(l=>l.editId!==session.editId || l.holder!==session.holder)};
}
export const slotKey=(a:Assignment)=> (a.bus===2?"2:":"")+a.position;
export function parseSlot(key:string) {
  const match=/^(2:)?([1-9]|[12][0-9]|3[01])([AB])$/.exec(key);
  if (!match) throw Error("Endereço ASi inválido.");
  return {bus:(match[1]?2:1) as 1|2,line:match[3] as "A"|"B",position:match[2]+match[3]};
}
export const at=(s:SharedState,masterId:string,key:string)=>s.assignments.find(a=>a.masterId===masterId&&slotKey(a)===key);
const snapshot=(m:MasterRecord,key:string):LocationSnapshot=>({masterId:m.id,masterName:m.name,company:m.company,...parseSlot(key)});
export const companiesOf=(s:SharedState)=>[...new Set([...(s.companies??[]),...s.masters.filter(m=>m.active).map(m=>m.company||"Sem empresa")])];
const append=(s:SharedState,events:HistoryRecord[]):SharedState=>({...s,history:[...events,...s.history]});
const baseEvent=(actor:Identity,id:string,date:string)=>({id,date,actor:actor.login});
type Stamp={id:string;date:string};
export type MasterInput={name:string;location:string;ip:string;company:string;note:string};
export function addCompany(s:SharedState,name:string):SharedState {
  if(!name.trim()||companiesOf(s).some(c=>c.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error("Esta empresa já existe ou o nome é inválido.");
  return {...s,companies:[...companiesOf(s),name]};
}
export function removeCompany(s:SharedState,name:string):SharedState {
  if(s.masters.some(m=>m.active&&m.company===name))throw Error("Não é possível eliminar uma empresa com Masters associados.");
  return {...s,companies:companiesOf(s).filter(c=>c!==name)};
}
function masterEvent(m:MasterRecord,actor:Identity,stamp:Stamp,operation:string,observation:string):HistoryRecord {
  return {...baseEvent(actor,stamp.id,stamp.date),valveId:"",valveName:"",company:m.company,masterId:m.id,masterName:m.name,operation,observation,from:null,to:null};
}
export function createMaster(s:SharedState,input:MasterInput,id:string,actor:Identity,stamp:Stamp):SharedState {
  if(!companiesOf(s).includes(input.company)||!input.name.trim()||!input.location.trim())throw Error("Empresa, nome ou localização inválidos.");
  const m={...input,id,active:true};
  return append({...s,masters:[...s.masters,m]},[masterEvent(m,actor,stamp,"Criação de Master",`Localização: ${input.location}\nIP: ${input.ip||"—"}${input.note?"\n"+input.note:""}`)]);
}
export function updateMaster(s:SharedState,session:EditSession,input:MasterInput,actor:Identity,stamps:Stamp[]):SharedState {
  requireLease(s,session);
  const old=getMaster(s,session.masterId);
  if(input.company!==old.company||!input.name.trim()||!input.location.trim())throw Error("Dados do Master inválidos.");
  const m={...old,...input};
  const fields=[["location","Alteração de localização"],["ip","Alteração de IP"],["name","Alteração do nome do Master"],["note","Alteração de observações do Master"]] as const;
  const events=fields.flatMap(([field,operation],i)=>old[field]===m[field]?[]:[masterEvent(m,actor,stamps[i],operation,`Anterior: ${old[field]||"—"}\nNovo: ${m[field]||"—"}`)]);
  return releaseLease(append({...s,masters:s.masters.map(x=>x.id===m.id?m:x)},events),session);
}
export function deleteMaster(s:SharedState,id:string,actor:Identity,stamp:Stamp):SharedState {
  const m=getMaster(s,id);
  if(activeLease(s,id))throw Error("O Master está em edição.");
  if(s.assignments.some(a=>a.masterId===id))throw Error("Não é possível eliminar um Master com válvulas instaladas.");
  return append({...s,masters:s.masters.map(x=>x.id===id?{...x,active:false}:x)},[masterEvent(m,actor,stamp,"Eliminação de Master",m.note??"")]);
}
function valveEvent(actor:Identity,stamp:Stamp,v:ValveRecord,m:MasterRecord,operation:string,from:LocationSnapshot|null,to:LocationSnapshot|null,previousObservation?:string):HistoryRecord {
  return {...baseEvent(actor,stamp.id,stamp.date),valveId:v.id,valveName:v.name,company:m.company,operation,from,to,observation:v.observation,previousObservation};
}
export function saveValve(s:SharedState,session:EditSession,key:string,expectedId:string|undefined,input:{name:string;note:string},newId:string,actor:Identity,stamp:Stamp):SharedState {
  requireLease(s,session);
  const m=getMaster(s,session.masterId);
  const existing=at(s,m.id,key);
  if(existing?.valveId!==expectedId)throw Error("Esta posição foi alterada. Volta a abrir a válvula.");
  const old=s.valves.find(v=>v.id===existing?.valveId);
  if(existing&&!old)throw Error("Registo de válvula em falta.");
  const v:ValveRecord={id:old?.id??newId,name:input.name.trim(),observation:input.note.trim(),active:true};
  if(!v.name)throw Error("Introduz o nome da válvula.");
  const pos=snapshot(m,key);
  const event=valveEvent(actor,stamp,v,m,old?`Atualização em ${pos.position}`:`Instalação em ${pos.position}`,old?pos:null,pos,old?.observation);
  const next={...s,valves:old?s.valves.map(x=>x.id===v.id?v:x):[...s.valves,v],assignments:old?s.assignments:[...s.assignments,{valveId:v.id,masterId:m.id,...parseSlot(key)}]};
  return releaseLease(append(next,[event]),session);
}
export function transferValve(s:SharedState,session:EditSession,key:string,expectedId:string,targetId:string,targetKey:string,actor:Identity,stamp:Stamp):SharedState {
  requireLease(s,session);
  const source=getMaster(s,session.masterId),dest=getMaster(s,targetId);
  if(source.company!==dest.company)throw Error("Só é possível transferir dentro da mesma empresa.");
  const assignment=at(s,source.id,key);
  if(!assignment||assignment.valveId!==expectedId)throw Error("A válvula de origem foi alterada.");
  if(at(s,targetId,targetKey))throw Error("A posição de destino já está ocupada.");
  const v=s.valves.find(v=>v.id===expectedId&&v.active);
  if(!v)throw Error("Válvula inexistente.");
  // Check/acquire both leases in the same versioned transaction as the transfer.
  const locked=lockMasters(s,[source.id,dest.id],session);
  const from=snapshot(source,key),to=snapshot(dest,targetKey);
  const op=`Transferência de ${source.name} · L${from.bus} · ${from.position} para ${dest.name} · L${to.bus} · ${to.position}`;
  return releaseLease(append({...locked,assignments:locked.assignments.map(a=>a.valveId===v.id?{valveId:v.id,masterId:dest.id,...parseSlot(targetKey)}:a)},[valveEvent(actor,stamp,v,dest,op,from,to)]),session);
}
export function removeValve(s:SharedState,session:EditSession,key:string,expectedId:string,actor:Identity,stamp:Stamp):SharedState {
  requireLease(s,session);
  const m=getMaster(s,session.masterId),a=at(s,m.id,key);
  if(!a||a.valveId!==expectedId)throw Error("A válvula foi alterada.");
  const v=s.valves.find(v=>v.id===expectedId&&v.active);
  if(!v)throw Error("Válvula inexistente.");
  const from=snapshot(m,key);
  return releaseLease(append({...s,valves:s.valves.map(x=>x.id===v.id?{...x,active:false}:x),assignments:s.assignments.filter(x=>x.valveId!==v.id)},[valveEvent(actor,stamp,v,m,`Remoção de ${from.position}`,from,null)]),session);
}
