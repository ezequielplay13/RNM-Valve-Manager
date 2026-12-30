/// <reference types="vite/client" />
import * as React from "react";
import "./masters.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, Building2, History, X, Network, ShieldCheck, ArrowLeft, Pencil } from "lucide-react";

import NetworkMapPage from "./NetworkMapPage";
import {mobileLayout} from "./deviceLayout";
import {createNavigation,mainRoute,parseRoute,type AppRoute} from "./navigation";
import {useSharedState,message} from "./useSharedState";
import * as domain from "./sharedDomain";
import type {SharedState} from "./githubStorage";
const empty:SharedState={schemaVersion:1,companies:[],masters:[],valves:[],assignments:[],history:[],leases:[]};
const stamp=()=>({id:crypto.randomUUID(),date:new Date().toISOString()});
type Valve = { id: string; name: string; note: string; updatedAt: string };
type Master = { id: string; name: string; location: string; ip: string; company: string; note: string; positions: Record<string, Valve> };
type HistoryEntry = { company?: string; id: string; valveId: string; valveName: string; date: string; master: string; masterId: string; line: string; position: string; operation: string; observation: string };
const positions = (line: "A" | "B") => Array.from({ length: 31 }, (_, i) => `${i + 1}${line}`);

function MasterHistory({ masterId, history, desktop=false }: { masterId: string; history: HistoryEntry[]; desktop?:boolean }) {
  const [expanded, setExpanded] = useState(false);
  const entries = history.filter(h => h.masterId === masterId && !h.valveId);
  if(desktop)return <details style={{marginTop:14}}><summary style={{color:"#007b80",fontWeight:700,fontSize:14,cursor:"pointer"}}>Histórico ({entries.length})</summary><div style={{maxHeight:280,overflowY:"auto",marginTop:8}}>
      {entries.map(h=><article key={h.id} style={{padding:"12px 0",borderBottom:"1px solid #e1e4e6",display:"grid",gap:4,fontSize:13}}>
        <b style={{color:"#142b3b",fontSize:14}}>{h.operation}</b>
        <time style={{color:"#718391"}}>{h.date}</time>
        <div>{h.master}</div>
        {h.observation&&<div style={{color:"#60727c",whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{h.observation}</div>}
      </article>)}
      {!entries.length&&<p style={{color:"#718391",fontSize:13}}>Sem histórico.</p>}
    </div></details>;
  return <section style={{marginTop:14}}>
    <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)} style={{display:"block",border:0,background:"transparent",padding:"0 0 9px",color:"#007b80",font:"inherit",fontWeight:700,cursor:"pointer"}}>{expanded?"▼":"▶"} Histórico ({entries.length})</button>
    {expanded&&<div style={{maxHeight:280,overflowY:"auto",borderTop:"1px solid #e1e4e6"}}>
      {entries.map(h=><article key={h.id} style={{padding:"12px 0",borderBottom:"1px solid #e1e4e6",display:"grid",gap:4,fontSize:13}}>
        <b style={{color:"#142b3b",fontSize:14}}>{h.operation}</b>
        <time style={{color:"#718391"}}>{h.date}</time>
        <div>{h.master}</div>
        {h.observation&&<div style={{color:"#60727c",whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{h.observation}</div>}
      </article>)}
      {!entries.length&&<p style={{color:"#718391",fontSize:13}}>Sem histórico.</p>}
    </div>}
  </section>;
}
// Keep text selection and long presses from activating clickable table rows.
function useTableRowActivation() {
  const press = useRef<{time:number;x:number;y:number;row:HTMLTableRowElement}|null>(null);
  return {
    onPointerDown: (e:React.PointerEvent<HTMLTableRowElement>) => {
      press.current = e.button === 0 ? {time:performance.now(),x:e.clientX,y:e.clientY,row:e.currentTarget} : null;
    },
    onPointerCancel: () => { press.current = null; },
    allow: (e:React.MouseEvent<HTMLTableRowElement>) => {
      const start = press.current;
      press.current = null;
      if(e.detail === 0) return true;
      if((e.target as Element).closest("a,button,input,textarea,select")) return false;
      const selection = window.getSelection();
      if(selection && !selection.isCollapsed && selection.toString().length && (e.currentTarget.contains(selection.anchorNode)||e.currentTarget.contains(selection.focusNode))) return false;
      return !start || start.row !== e.currentTarget || (performance.now()-start.time < 350 && Math.hypot(e.clientX-start.x,e.clientY-start.y)<5);
    }
  };
}
export default function App() {
  const rowActivation = useTableRowActivation();
  const store=useSharedState();
  const {auth,busy,shared,status,error,commit,refresh,logout}=store;
  const data=shared??empty;
  const masters:Master[]=useMemo(()=>data.masters.filter(m=>m.active).map(m=>({
    ...m, company:m.company??"Sem empresa",note:m.note??"",positions:Object.fromEntries(data.assignments.filter(a=>a.masterId===m.id).flatMap(a=>{
      const v=data.valves.find(v=>v.id===a.valveId&&v.active);
      return v?[[domain.slotKey(a),{id:v.id,name:v.name,note:v.observation,updatedAt:""}]]:[];
    }))
  })),[data]);
  const history:HistoryEntry[]=useMemo(()=>data.history.map(h=>{
    const location=h.to??h.from;
    return {id:h.id,valveId:h.valveId,valveName:h.valveName,date:new Date(h.date).toLocaleString("pt-PT",{timeZone:"Europe/Lisbon"}),master:location?.masterName??h.masterName??"—",masterId:location?.masterId??h.masterId??"",company:h.company??location?.company,line:location?String(location.bus??1):"—",position:location?(location.bus===2?"2:":"")+location.position:"",operation:h.valveName?`${h.valveName} · ${h.operation}`:h.operation,observation:h.observation};
  }),[data]);
  const [route,setRoute]=useState<AppRoute>(()=>parseRoute(window.location.hash));
  const navigation=useRef<ReturnType<typeof createNavigation>|null>(null);
  const adminRequired=route.page==="companies"&&auth?.admin!==true;
  const newMasterPage=mobileLayout&&route.page==="new-master";
  const masterEditRoute=mobileLayout&&route.page==="edit-master"?route:null;
  const masterHistoryRoute=mobileLayout&&route.page==="master-history"?route:null;
  const positionRoute=mobileLayout&&(route.page==="position"||route.page==="address-history"||route.page==="valve-history")?route:null;
  const valvePageRoute=positionRoute?.page==="position"?positionRoute:null;
  const page=adminRequired?"main":!mobileLayout&&(route.page==="new-master"||route.page==="master-history"||route.page==="edit-master"||route.page==="position"||route.page==="address-history"||route.page==="valve-history")?"masters":route.page;
  const company="company" in route?route.company:"";
  useEffect(()=>{
    // A company selected after scrolling the home screen should open at its header in portrait.
    if(page==="addresses"||page==="new-master"||page==="master-history"||page==="edit-master"||page==="position"||page==="address-history"||page==="valve-history"||(page==="masters"&&window.matchMedia("(orientation: portrait) and (max-width: 760px), (orientation: portrait) and (any-pointer: coarse) and (max-width: 1100px)").matches))window.scrollTo(0,0);
  },[page,company,route.page==="addresses"||route.page==="master-history"||route.page==="edit-master"?route.masterId:""]);
  const [expandedCompanies,setExpandedCompanies]=useState<string[]>([]);
  const [companyDraft,setCompanyDraft] = useState("");
  const [companyModal,setCompanyModal] = useState(false);
  const [adminOpen,setAdminOpen]=useState(false);
  const [loginMode,setLoginMode]=useState<"admin"|"editor">("admin");
  const [adminToken,setAdminToken]=useState("");
  const [adminError,setAdminError]=useState("");
  const adminVerified=page==="companies"&&auth?.admin===true;
  const [mapDirty,setMapDirty]=useState(false);
  const effectiveLoginMode=adminRequired?"admin":loginMode;

  const [session,setSession]=useState<domain.EditSession|null>(null);
  const sessionRef=useRef<domain.EditSession|null>(null);
  const [editError,setEditError]=useState("");
  const [expectedValveId,setExpectedValveId]=useState<string|undefined>();
  function recoveredDesktopSession():domain.EditSession|null{if(mobileLayout)return null;try{const v=JSON.parse(sessionStorage.getItem("rnm.desktop.editSession")??"null");return v&&typeof v.masterId==="string"&&typeof v.holder==="string"&&typeof v.editId==="string"?v:null;}catch{return null;}}
  function setEditSession(value:domain.EditSession|null){sessionRef.current=value;setSession(value);if(!mobileLayout)try{if(value)sessionStorage.setItem("rnm.desktop.editSession",JSON.stringify(value));else sessionStorage.removeItem("rnm.desktop.editSession");}catch{/* storage unavailable */}}
  async function loginAdmin(e:React.FormEvent){
    e.preventDefault();setAdminError("");
    try{await store.login(adminToken,effectiveLoginMode==="admin");setAdminOpen(false);}
    catch(e){setAdminError(message(e));}
    finally{setAdminToken("");}
  }
  function openLogin(mode:"admin"|"editor"){
    if(mode==="admin"){navigate({page:"companies"});return;}
    setLoginMode(mode);setAdminError("");setAdminToken("");setAdminOpen(true);
  }
  function closeLogin(){if(!busy){if(adminRequired){navigate(mainRoute,true);return;}setAdminOpen(false);setAdminToken("");setAdminError("");}}
  const loginDialog=(adminOpen||adminRequired)&&<div className="overlay login-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)closeLogin()}}><div className="modal"><div className="modal-head"><h2>{effectiveLoginMode==="admin"?"Administrador":"Iniciar sessão para editar"}</h2><button className="icon-button" disabled={busy} onClick={closeLogin} aria-label="Fechar"><X size={18}/></button></div><form autoComplete="off" onSubmit={loginAdmin}><label>Token pessoal GitHub<input type="password" autoComplete="off" required value={adminToken} onChange={e=>setAdminToken(e.target.value)}/></label><p>Utiliza o token pessoal da tua conta GitHub, com acesso de escrita a RNM-Valve-Manager. {effectiveLoginMode==="admin"?"É necessária a permissão de administrador.":""} O token fica apenas nesta sessão.</p>{adminError&&<p role="alert" className="sync-error">{adminError}</p>}<button disabled={busy} className="primary">{busy?"A validar…":"Entrar"}</button></form></div></div>;
  // Desktop retains the v126 popup; mobile uses the dedicated address route.
  const [bus,setBus]=useState(1);
  const [detailOpen,setDetailOpen]=useState(false);
  const [desktopValveView,setDesktopValveView]=useState<"grid"|"table">("grid");
  const [desktopValveSearchOpen,setDesktopValveSearchOpen]=useState(false);
  const [openingEditor,setOpeningEditor]=useState(false);
  const [desktopValveQuery,setDesktopValveQuery]=useState("");
  const matchesDesktopValve=(v:{name:string}|undefined)=>!!v&&v.name.toLocaleLowerCase().includes(desktopValveQuery.trim().toLocaleLowerCase());
  const [valveView,setValveView]=useState<"grid"|"table">("table");
  const [portraitLayout,setPortraitLayout]=useState(()=>window.matchMedia("(orientation: portrait) and (max-width: 760px), (orientation: portrait) and (any-pointer: coarse) and (max-width: 1100px)").matches);
  useEffect(()=>{
    const mq=window.matchMedia("(orientation: portrait) and (max-width: 760px), (orientation: portrait) and (any-pointer: coarse) and (max-width: 1100px)");
    const change=()=>setPortraitLayout(mq.matches);
    mq.addEventListener("change",change);return()=>mq.removeEventListener("change",change);
  },[]);
  const showAddressGrid=valveView==="grid"&&!portraitLayout;
  const portraitMasterList=mobileLayout&&portraitLayout&&page==="masters";
  const [selected, setSelected] = useState("demo-1");
  const [searchOpen,setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<"master" | "valve" | null>(null);
  const [valveHistoryOpen,setValveHistoryOpen]=useState(false);
  const [transferOpen,setTransferOpen]=useState(false);
  const [removeOpen,setRemoveOpen]=useState(false);
  const [removeText,setRemoveText]=useState("");
  const [slot, setSlot] = useState("");
  const [masterForm, setMasterForm] = useState({ name: "", location: "", ip: "", company: newMasterPage?company:"", note: "" });
  const [returnMasterCompany,setReturnMasterCompany]=useState<string|null>(null);
  const [valveForm, setValveForm] = useState({ name: "", note: "" });
  const [masterEditing, setMasterEditing] = useState(false);
  const [moveTargetMaster, setMoveTargetMaster] = useState("");
  const [moveTargetPosition, setMoveTargetPosition] = useState("1A");
  const [moveTargetLine,setMoveTargetLine]=useState("1");
  const [historyValveId, setHistoryValveId] = useState<string | null>(null);
  const [historyDetailId,setHistoryDetailId]=useState<string|null>(null);
  const historyDetailValve=data.valves.find(v=>v.id===historyDetailId);
  const historyDetailAssignment=data.assignments.find(a=>a.valveId===historyDetailId);
  const historyDetailMaster=data.masters.find(m=>m.id===historyDetailAssignment?.masterId);
  const historyDetailEntries=history.filter(h=>h.valveId===historyDetailId);

  const addressRoute=route.page==="addresses"?route:null;
  const selectedMasterRoute=addressRoute??positionRoute??masterEditRoute;
  const current = selectedMasterRoute?masters.find(m=>m.id===selectedMasterRoute.masterId&&m.company===selectedMasterRoute.company):masters.find(m => m.id === selected);
  const routeSlot=positionRoute?(positionRoute.bus===2?"2:":"")+positionRoute.position:"";
  const routeValve=current&&positionRoute?current.positions[routeSlot]:undefined;
  const [returnValveRoute,setReturnValveRoute]=useState<AppRoute|null>(null);
  const preparedValve=useRef<string|null>(null);
  const [readyValveKey,setReadyValveKey]=useState<string|null>(null);
  const preparedMaster=useRef<string|null>(null);
  const [readyMasterKey,setReadyMasterKey]=useState<string|null>(null);
  const valveEditorKey=valvePageRoute?valvePageRoute.company+"|"+valvePageRoute.masterId+"|"+routeSlot+"|"+(auth?.login??"guest"):null;
  const masterEditorKey=masterEditRoute?masterEditRoute.company+"|"+masterEditRoute.masterId+"|"+(auth?.login??"guest"):null;
  const loadingValvePage=!!valvePageRoute&&!!current&&!!auth&&(readyValveKey!==valveEditorKey||!!returnValveRoute);
  const loadingMasterPage=!!masterEditRoute&&!!current&&!!auth&&(readyMasterKey!==masterEditorKey||!!returnMasterCompany);
  const historyMaster=masterHistoryRoute?masters.find(m=>m.id===masterHistoryRoute.masterId&&m.company===masterHistoryRoute.company):undefined;
  useEffect(()=>{const target=addressRoute??masterHistoryRoute??positionRoute??masterEditRoute;if(target)setSelected(target.masterId);},[addressRoute?.masterId,masterHistoryRoute?.masterId,positionRoute?.masterId,masterEditRoute?.masterId]);
  const individualMasterHistory=historyMaster?history.filter(h=>h.masterId===historyMaster.id&&!h.valveId):[];
  const addressBus=addressRoute?.bus??1;
  const companyMasters = useMemo(() => masters.filter(m => m.company === company).sort((a,b) => a.name.localeCompare(b.name,"pt",{numeric:true})), [masters,company]);
  const portraitMaster = companyMasters.find(m => m.id === selected) ?? companyMasters[0];
  const held=!!session&&domain.activeLease(data,session.masterId)?.editId===session.editId&&domain.activeLease(data,session.masterId)?.holder===session.holder;
  const canEdit=!!auth&&held&&!busy;
  useEffect(()=>{
    if(!session)return;
    const timer=setInterval(async()=>{
      if(sessionRef.current!==session)return;
      // Busy means a save/release is in progress; it will validate the lease itself.
      if(document.visibilityState!=="visible")return;
      try{await commit(s=>domain.renewLease(s,session));}
      catch(e){if(message(e).startsWith("Aguarda"))return;if(sessionRef.current===session)setEditError(message(e));}
    },60_000);
    return ()=>clearInterval(timer);
  },[session,commit]);
  async function closeModal(){
    if(busy)return;
    const old=sessionRef.current;
    setEditSession(null);setModal(null);setTransferOpen(false);setRemoveOpen(false);setEditError("");
    if(old)try{await commit(s=>domain.releaseLease(s,old));}catch{/* expiry will free a disconnected lease */}
  }
  function closeDetail(){if(busy)return;void closeModal();setDetailOpen(false);}
  function finishEdit(){setEditSession(null);setModal(null);setTransferOpen(false);setRemoveOpen(false);setEditError("");}
  async function acquire(id:string){
    if(!auth||busy)return null;
    const recovered=recoveredDesktopSession();
    const candidate=recovered?.masterId===id&&recovered.holder===auth.login?recovered:{masterId:id,holder:auth.login,editId:crypto.randomUUID()};
    if(!mobileLayout)try{sessionStorage.setItem("rnm.desktop.editSession",JSON.stringify(candidate));}catch{/* storage unavailable */}
    try{
      const updated=await commit(s=>domain.lockMasters(s,[id],candidate));
      setEditSession(candidate);return updated;
    }catch(e){setEditError(message(e));return null;}
  }
  function showError(e:unknown){setEditError(message(e));}
  const normalizedQuery = query.trim().toLowerCase();

  const masterIpLink = (ip: string) => {
    const parts = ip.split(".");
    const valid = parts.length === 4 && parts.every(p => /^\d{1,3}$/.test(p) && Number(p) <= 255);
    return auth && valid ? <a href={`http://${parts.map(Number).join(".")}`} target="_blank" rel="noopener noreferrer" title="Abrir interface Web do Master" style={{color:"#2563eb",textDecoration:"underline"}} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>{ip} <span aria-hidden="true">↗</span></a> : (ip || "—");
  };
  const filtered = useMemo(() => masters.filter(m => !normalizedQuery || `${m.name} ${m.location} ${m.ip} ${m.company}`.toLowerCase().includes(normalizedQuery)), [masters, normalizedQuery]);
  const valveSearchResults = useMemo(() => masters.filter(m=>m.company===company).flatMap(m => Object.entries(m.positions).map(([position, valve]) => ({ master: m, position, valve }))).filter(x => !normalizedQuery || `${x.valve.name} ${x.valve.note} ${x.master.name} ${x.master.location} ${x.position}`.toLowerCase().includes(normalizedQuery)), [masters, normalizedQuery, company]);
  const [historySearchOpen,setHistorySearchOpen]=useState(false);
  const [historyQuery,setHistoryQuery]=useState("");
  const [historyView,setHistoryView]=useState<"master"|"valve">("master");
  const [historyOrder,setHistoryOrder]=useState("recent");
  const historyHasValve=!mobileLayout||historyView==="valve";
  const historyDates=new Map(data.history.map(h=>[h.id,Date.parse(h.date)]));
  const masterHistoryRows:HistoryEntry[]=data.history.flatMap((h,i)=>{
    const base=history[i];
    if(!h.valveId)return [base];
    const same=h.from&&h.to&&h.from.masterId===h.to.masterId&&(h.from.bus??1)===(h.to.bus??1)&&h.from.position===h.to.position;
    const locations=same?[{p:h.to,kind:h.operation}]:[{p:h.from,kind:"Saída"},{p:h.to,kind:"Entrada"}];
    return locations.flatMap(({p,kind},j)=>p?[{...base,id:h.id+":"+j,master:p.masterName,masterId:p.masterId,company:p.company??h.company,line:String(p.bus??1),position:(p.bus===2?"2:":"")+p.position,operation:h.valveName+" · "+kind+(kind===h.operation?"":" · "+h.operation)}]:[]);
  });
  const visibleHistory = (!mobileLayout||historyView==="master"?masterHistoryRows:history.filter(h=>!!h.valveId)).filter(h => (!historyQuery.trim() || `${h.date} ${h.master} ${h.line} ${h.operation} ${h.observation} ${h.valveName} ${h.position}`.toLocaleLowerCase().includes(historyQuery.trim().toLocaleLowerCase())) && (h.company ? h.company===company : masters.some(m=>m.id===h.masterId&&m.company===company)) && (!historyValveId || h.valveId === historyValveId));
  if(!mobileLayout)visibleHistory.sort((a,b)=>{const date=(h:HistoryEntry)=>historyDates.get(h.id)??historyDates.get(h.id.replace(/:\d+$/,""))??0;return historyOrder==="old"?date(a)-date(b):historyOrder==="valve"?a.valveName.localeCompare(b.valveName,"pt")||date(b)-date(a):historyOrder==="master"?a.master.localeCompare(b.master,"pt")||date(b)-date(a):date(b)-date(a);});
  const count = (m: Master) => Object.keys(m.positions).length;
  const companies = domain.companiesOf(data).sort((a,b)=>a.localeCompare(b,"pt"));
  async function addCompany(e: React.FormEvent){e.preventDefault();if(!adminVerified||busy)return;const name=companyDraft.trim();try{await commit(s=>domain.addCompany(s,name),true);setCompanyDraft("");setCompanyModal(false);}catch(e){showError(e);}}
  async function removeCompany(name:string){if(!adminVerified||busy||!window.confirm("Eliminar a empresa "+name+"?"))return;try{await commit(s=>domain.removeCompany(s,name),true);}catch(e){showError(e);}}
  const activeCompany=company;
  // A URL never falls back to another company's records, even during loading.
  const companyUnavailable="company" in route&&!!shared&&!companies.includes(company);
  const formDirty=!!auth&&(
    (companyModal&&companyDraft.length>0)||
    ((modal==="master"||newMasterPage||(masterEditRoute&&!!session))&&(masterEditing?
      masterForm.name!==current?.name||masterForm.location!==current?.location||masterForm.ip!==current?.ip||masterForm.note!==(current?.note??""):
      !!(masterForm.name||masterForm.location||masterForm.ip||masterForm.note)))||
    ((modal==="valve"||valvePageRoute)&&!!session&&(valveForm.name!==(current?.positions[slot]?.name??"")||valveForm.note!==(current?.positions[slot]?.note??"")||transferOpen||removeOpen))
  );
  const unsaved=mapDirty||formDirty;
  const callbacks=useRef<{canLeave:()=>boolean;onChange:(next:AppRoute)=>void}>({canLeave:()=>true,onChange:()=>{}});
  callbacks.current={
    canLeave:()=>!busy&&(!unsaved||window.confirm("Descartar as alterações não guardadas?")),
    onChange:next=>{
      closeDetail();preparedValve.current=null;setReadyValveKey(null);preparedMaster.current=null;setReadyMasterKey(null);setMapDirty(false);setCompanyModal(false);
      if(next.page==="new-master"&&mobileLayout){setMasterEditing(false);setMasterForm({name:"",location:"",ip:"",company:next.company,note:""});}
      if(next.page==="addresses"&&(route.page!=="addresses"||next.masterId!==route.masterId))setValveView("table");
      setAdminOpen(false);setAdminToken("");setAdminError("");
      setQuery("");setSearchOpen(false);setHistoryQuery("");setHistorySearchOpen(false);
      setHistoryValveId(null);setHistoryDetailId(null);setExpandedCompanies([]);
      setRoute(next);
    }
  };
  useEffect(()=>{
    const controller=createNavigation(window,next=>callbacks.current.onChange(next),()=>callbacks.current.canLeave());
    navigation.current=controller;
    return()=>{controller.dispose();navigation.current=null;};
  },[]);
  useEffect(()=>{
    if(!unsaved&&!busy)return;
    const protect=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",protect);
    return()=>window.removeEventListener("beforeunload",protect);
  },[unsaved,busy]);
  function navigate(next:AppRoute,replace=false){return navigation.current?.navigate(next,replace)??false;}
  // A desktop opening a shared mobile creation link gets the normal master list.
  useEffect(()=>{
    if(!mobileLayout&&(route.page==="new-master"||route.page==="master-history"||route.page==="edit-master"||route.page==="position"||route.page==="address-history"||route.page==="valve-history"))navigate({page:"masters",company:route.company},true);
  },[route]);
  const returnToMasters=()=>navigation.current?.returnTo({page:"masters",company});
  // Explicit Cancel discards the draft, unlike browser Back which still protects it.
  function cancelNewMaster(){
    if(!newMasterPage||busy)return;
    setMasterForm({name:"",location:"",ip:"",company,note:""});
    setEditError("");setMasterEditing(false);
    setReturnMasterCompany(company);
  }
  // Wait until save or Cancel has cleared the draft and the busy flag, then return
  // to the previous master list without triggering an unsaved-changes prompt.
  useEffect(()=>{
    if(!returnMasterCompany||busy)return;
    if((newMasterPage||masterEditRoute)&&company===returnMasterCompany)navigation.current?.returnTo({page:"masters",company:returnMasterCompany});
    setReturnMasterCompany(null);
  },[returnMasterCompany,busy,newMasterPage,masterEditRoute,company]);
  const free = (m: Master, line: number) => 62 - Object.keys(m.positions).filter(p => line === 2 ? p.startsWith("2:") : !p.includes(":")).length;
  const address = (p: string) => p.replace(/^2:/, "");
  const busName = (p: string) => p.startsWith("2:") ? "2" : "1";
  const allSlots = [...positions("A"), ...positions("B"), ...positions("A").map(p=>"2:"+p), ...positions("B").map(p=>"2:"+p)];
  const available = (m: Master) => allSlots.filter(p=>!m.positions[p]);
  const openDetail = (m: Master,line:1|2=1) => {
    if(busy)return false;
    if(mobileLayout)return navigate({page:"addresses",company:m.company,masterId:m.id,bus:line});
    setSelected(m.id);setBus(line);setDesktopValveView("grid");setDesktopValveSearchOpen(false);setDesktopValveQuery("");setDetailOpen(true);return true;
  };
  function beginCreateMaster(){
    if(!auth||!shared||busy||!activeCompany||activeCompany==="Sem empresa")return;
    if(portraitMasterList){navigate({page:"new-master",company:activeCompany});return;}
    setEditError("");setMasterEditing(false);
    setMasterForm({name:"",location:"",ip:"",company:activeCompany,note:""});
    setModal("master");
  }
  async function saveMaster(e: React.FormEvent) {
    e.preventDefault(); if(!auth||busy)return;
    const input={...masterForm,company:(newMasterPage||masterEditRoute)?company:masterForm.company,name:masterForm.name.trim(),location:masterForm.location.trim()};
    const ipParts=input.ip.split(".");if(input.ip && (ipParts.length!==4 || ipParts.some(p=>!/^\d{1,3}$/.test(p)||Number(p)>255))){showError(Error("Introduz um endereço IPv4 válido (quatro grupos de 0 a 255)."));return;}
    try{
      if(masterEditing){
        if(!session||!canEdit)return;
        const stamps=Array.from({length:4},stamp);
        await commit((s,actor)=>domain.updateMaster(s,session,input,actor,stamps));
        if(masterEditRoute)setReturnMasterCompany(company);
      }else{
        const id=crypto.randomUUID(),event=stamp();
        await commit((s,actor)=>domain.createMaster(s,input,id,actor,event));
        setSelected(id);
        if(newMasterPage){setMasterForm({name:"",location:"",ip:"",company,note:""});setReturnMasterCompany(company);}
      }
      setMasterEditing(false);finishEdit();
    }catch(e){showError(e);}
  }
  async function openValve(position: string, master: Master|undefined=current,forPage=false) {
    if(!master||busy)return;
    if(mobileLayout&&portraitLayout&&!forPage){
      navigate({page:"position",company:master.company,masterId:master.id,bus:busName(position)==="2"?2:1,position:address(position)});
      return;
    }
    setEditError("");setValveHistoryOpen(false);setTransferOpen(false);setRemoveOpen(false);setRemoveText("");
    setSelected(master.id);setSlot(position);
    let value:Valve|undefined=master.positions[position];
    if(auth){
      if(!mobileLayout)setOpeningEditor(true);
      const updated=await acquire(master.id).finally(()=>{if(!mobileLayout)setOpeningEditor(false);});
      if(updated){const a=domain.at(updated,master.id,position);const v=updated.valves.find(v=>v.id===a?.valveId);value=v?{id:v.id,name:v.name,note:v.observation,updatedAt:""}:undefined;}
    }
    setExpectedValveId(value?.id);setValveForm({name:value?.name??"",note:value?.note??""});
    setMoveTargetMaster(master.id);setMoveTargetLine(busName(available(master)[0]??""));setMoveTargetPosition(available(master)[0]??"");
    if(!forPage)setModal("valve");
  }
  // Acquire the same edit lease as the former popup, once per page and session.
  // Guest consultation and either history page never acquire a lease.
  useEffect(()=>{
    if(!valvePageRoute||!current||!shared||busy||returnValveRoute)return;
    const key=valveEditorKey;
    if(!key||preparedValve.current===key)return;
    preparedValve.current=key;
    void openValve(routeSlot,current,true).finally(()=>{if(preparedValve.current===key)setReadyValveKey(key);});
  },[valvePageRoute?.company,valvePageRoute?.masterId,routeSlot,auth?.login,current?.id,shared,busy,returnValveRoute]);
  const valveAddressRoute=valvePageRoute?{page:"addresses",company:valvePageRoute.company,masterId:valvePageRoute.masterId,bus:valvePageRoute.bus} as const:null;
  function finishValveEdit(){
    finishEdit();
    if(valveAddressRoute)setReturnValveRoute(valveAddressRoute);
  }
  async function cancelValvePage(){
    if(!valveAddressRoute||busy)return;
    setReturnValveRoute(valveAddressRoute);
    await closeModal();
  }
  useEffect(()=>{
    if(!returnValveRoute||busy)return;
    navigation.current?.returnTo(returnValveRoute);
    setReturnValveRoute(null);
  },[returnValveRoute,busy]);
  async function editMaster(forPage=false) {
    if(!current||!auth||busy)return;setEditError("");
    if(!mobileLayout)setOpeningEditor(true);
    const updated=await acquire(current.id).finally(()=>{if(!mobileLayout)setOpeningEditor(false);});if(!updated)return;
    const m=domain.getMaster(updated,current.id);
    setMasterForm({name:m.name,location:m.location,ip:m.ip,company:m.company??"Sem empresa",note:m.note??""});
    setMasterEditing(true);if(!forPage)setModal("master");
  }
  useEffect(()=>{
    if(!masterEditRoute||!current||!shared||!auth||busy||returnMasterCompany||!masterEditorKey)return;
    const key=masterEditorKey;if(preparedMaster.current===key)return;
    preparedMaster.current=key;
    void editMaster(true).finally(()=>{if(preparedMaster.current===key)setReadyMasterKey(key);});
  },[masterEditorKey,current?.id,shared,busy,returnMasterCompany]);
  async function cancelMasterEditPage(){
    if(!masterEditRoute||busy)return;
    setReturnMasterCompany(company);setMasterEditing(false);
    await closeModal();
  }
  async function moveValve() {
    if(!session||!canEdit||!current||!expectedValveId)return;
    const destination=masters.find(m=>m.id===moveTargetMaster);
    if(!destination)return;
    const event=stamp();
    try{
      await commit((s,actor)=>domain.transferValve(s,session,slot,expectedValveId,destination.id,moveTargetPosition,actor,event));
      if(!addressRoute&&!valvePageRoute){setSelected(destination.id);setBus(Number(busName(moveTargetPosition)));}finishValveEdit();
    }catch(e){showError(e);}
  }
  async function saveValve(e: React.FormEvent) {
    e.preventDefault();if(!session||!canEdit)return;
    const event=stamp(),id=crypto.randomUUID();
    try{await commit((s,actor)=>domain.saveValve(s,session,slot,expectedValveId,valveForm,id,actor,event));finishValveEdit();}
    catch(e){showError(e);}
  }
  async function deleteMaster(target:Master) {
    if(!adminVerified||busy||!window.confirm(`Eliminar o Master ${target.name}?`))return;
    const event=stamp();
    try{await commit((s,actor)=>domain.deleteMaster(s,target.id,actor,event),true);setDetailOpen(false);finishEdit();}
    catch(e){showError(e);}
  }
  async function removeValve(){
    if(!session||!canEdit||!expectedValveId||removeText.trim().toLowerCase()!=="remover")return;
    const event=stamp();
    try{await commit((s,actor)=>domain.removeValve(s,session,slot,expectedValveId,actor,event));finishValveEdit();}
    catch(e){showError(e);}
  }
  const atPosition=(p:typeof data.history[number]["from"])=>!!positionRoute&&!!current&&p?.masterId===current.id&&(p.bus??1)===positionRoute.bus&&p.position===positionRoute.position;
  const addressEvents=positionRoute&&current?data.history.filter(h=>h.valveId&&(atPosition(h.from)||atPosition(h.to))).sort((a,b)=>b.date.localeCompare(a.date)):[];
  const routeHistoryValveId=positionRoute?.page==="valve-history"?positionRoute.valveId:routeValve?.id;
  const validHistoryValve=!!routeHistoryValveId&&(routeValve?.id===routeHistoryValveId||addressEvents.some(h=>h.valveId===routeHistoryValveId));
  const valveEvents=validHistoryValve?data.history.filter(h=>h.valveId===routeHistoryValveId).sort((a,b)=>b.date.localeCompare(a.date)):[];
  const historyEvents=positionRoute?.page==="address-history"?addressEvents:valveEvents;
  const editingValvePage=!!valvePageRoute&&!!current&&!!auth&&held&&session?.masterId===current.id&&slot===routeSlot;
  const editingMasterPage=!!masterEditRoute&&!!current&&!!auth&&held&&session?.masterId===current.id&&masterEditing;
  function openPositionHistory(kind:"address-history"|"valve-history"){
    if(!valvePageRoute||!current||busy)return;
    const target={company:valvePageRoute.company,masterId:valvePageRoute.masterId,bus:valvePageRoute.bus,position:valvePageRoute.position};
    if(kind==="address-history")navigate({...target,page:kind});
    else if(routeValve)navigate({...target,page:kind,valveId:routeValve.id});
  }
  const lock= current?domain.activeLease(data,current.id):undefined;
  const recoveredLock=recoveredDesktopSession();
  const lockedByOther=!!lock&&lock.editId!==session?.editId&&!(auth&&recoveredLock?.holder===auth.login&&lock.holder===auth.login&&recoveredLock.masterId===current?.id&&recoveredLock.editId===lock.editId);
  const syncInfo=<div className="sync-status" role="status"><span>{busy?"A sincronizar…":status}</span>{!mobileLayout&&<button type="button" className="secondary" disabled={busy} onClick={()=>void refresh()}>Atualizar</button>}{error&&<span className="sync-error">{error}</span>}</div>;
  const formError=editError&&<p className="sync-error" role="alert">{editError}</p>;
  const masterFormContent=<form autoComplete="off" onSubmit={saveMaster}><label>Nome do Master<input autoComplete="off" spellCheck={false} required value={masterForm.name} onChange={e=>setMasterForm({...masterForm,name:e.target.value})} placeholder="Ex.: Master ASi 02"/></label><label>Localização<input autoComplete="off" spellCheck={false} required value={masterForm.location} onChange={e=>setMasterForm({...masterForm,location:e.target.value})} placeholder="Ex.: Linha de enchimento"/></label><label>Endereço IP<input autoComplete="off" spellCheck={false} inputMode="decimal" maxLength={15} value={masterForm.ip} onChange={e=>{const raw=(mobileLayout?e.target.value.replace(/,/g,".").replace(/\.{2,}/g,"."):e.target.value).replace(/[^0-9.]/g,"");if(raw.length<masterForm.ip.length){setMasterForm({...masterForm,ip:raw});return;}const parts=raw.split(".");if(parts.length>4)return;const last=parts[parts.length-1];if(last.length>3){if(parts.length===4)return;parts[parts.length-1]=last.slice(0,3);parts.push(last.slice(3));}if(parts.length<4&&parts[parts.length-1].length===3)parts.push("");if(parts.some(p=>p.length>3||Number(p)>255))return;setMasterForm({...masterForm,ip:parts.join(".")});}} placeholder="___.___.___.___"/></label><label>Observações <span>(opcional)</span><textarea autoComplete="off" spellCheck={false} value={masterForm.note} onChange={e=>setMasterForm({...masterForm,note:e.target.value})}/></label><div className="modal-actions"><button type="button" className="secondary" disabled={busy} onClick={newMasterPage?cancelNewMaster:masterEditRoute?()=>void cancelMasterEditPage():()=>void closeModal()}>Cancelar</button><button className="primary" disabled={busy||!auth||(masterEditing&&!canEdit)}>Guardar Master</button></div>{formError}{mobileLayout && masterEditing && current && !portraitLayout && <MasterHistory key={current.id} masterId={current.id} history={history}/>}</form>;
  if("company" in route&&(!shared||companyUnavailable))return <div className={mobileLayout?"route-fallback":undefined} style={mobileLayout?undefined:{maxWidth:1280,margin:"60px auto",padding:24}}><div className="panel" style={{padding:24}}><h1>{company}</h1>{syncInfo}<p>{companyUnavailable?"Esta empresa já não está disponível.": "A carregar os dados da empresa…"}</p><button className="secondary" disabled={busy} onClick={()=>navigate(mainRoute)}>Voltar à página principal</button></div></div>;
  if(page==="main"&&!mobileLayout)return <div style={{maxWidth:1280,margin:"60px auto",padding:24}}><div className="panel" style={{padding:32,textAlign:"center",background:"#003049",color:"white"}}><h1>Gestão Masters ASi</h1></div><div className="session-bar">{syncInfo}{auth?<button className="secondary" disabled={busy} onClick={logout}>{auth.login} · Terminar sessão</button>:<button className="secondary" disabled={busy} onClick={()=>openLogin("editor")}>Iniciar sessão para editar</button>}</div><h2>Selecionar empresa</h2><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(250px,100%),1fr))",gap:20}}>{companies.filter(c=>c!=="Sem empresa").map(name=><button key={name} className="secondary" style={{minHeight:200,fontSize:20,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16,padding:24}} disabled={busy} onClick={()=>navigate({page:"masters",company:name})}><Building2 size={48}/>{name}</button>)}<button className="secondary" style={{minHeight:200,fontSize:20,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16,padding:24}} disabled={busy} onClick={()=>openLogin("admin")}><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="7" y="2" width="10" height="7" rx="1"/><path d="M12 9v3M9 12h6M2 13h20M4 13v9M20 13v9M4 16h16M15 16v6M15 19h5"/></svg>Administrador</button></div>{loginDialog}</div>;
  if(page==="main")return <div className="home-shell">
    <header className="home-header"><h1>Gestão Masters ASi</h1><div className="session-bar">{syncInfo}{auth?<button className="secondary" disabled={busy} onClick={logout}>{auth.login} · Terminar sessão</button>:<button className="secondary" disabled={busy} onClick={()=>openLogin("editor")}>Iniciar sessão para editar</button>}</div></header>
    <main className="home-content"><h2>Selecionar empresa</h2><div className="home-company-grid">{companies.filter(c=>c!=="Sem empresa").map(name=><button key={name} className="secondary" style={{minHeight:200,fontSize:20,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16,padding:24}} disabled={busy} onClick={()=>navigate({page:"masters",company:name})}><Building2 size={48}/>{name}</button>)}<button className="secondary" style={{minHeight:200,fontSize:20,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16,padding:24}} disabled={busy} onClick={()=>openLogin("admin")}><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="7" y="2" width="10" height="7" rx="1"/><path d="M12 9v3M9 12h6M2 13h20M4 13v9M20 13v9M4 16h16M15 16v6M15 19h5"/></svg>Administrador</button></div></main>{loginDialog}</div>;
  return <div className={"app-shell"+(addressRoute?" address-page-shell":"")+(portraitMasterList?" portrait-master-list":"")+(newMasterPage?" mobile-new-master-shell":"")+(masterHistoryRoute?" mobile-master-history-shell":"")+(positionRoute?" mobile-position-shell":"")+(masterEditRoute?" mobile-new-master-shell":"")}>
    <aside className="sidebar"><div className="sidebar-identity"><button type="button" className="brand" title="Voltar à Main" aria-label="Voltar à página principal" style={{background:"transparent",border:0,color:"inherit",textAlign:"left",cursor:"pointer",font:"inherit",width:"100%"}} disabled={busy} onClick={()=>navigate(mainRoute)}>{!adminVerified && ["RNM - Landim","Indulatex","Urteaga"].includes(activeCompany) ? <img src={import.meta.env.BASE_URL + encodeURIComponent(activeCompany==="RNM - Landim"?"GRUPO RNM Leaf Logo.png":activeCompany==="Indulatex"?"Indulatex Green Leaf Emblem Logo.png":"Urteaga Water Drop Logo.png")} alt={activeCompany} style={{height:44,width:"auto",objectFit:"contain",flexShrink:0,background:"transparent"}} /> : adminVerified ? <ShieldCheck size={44} strokeWidth={1.7} aria-label="Administrador" style={{color:"white",flexShrink:0}}/> : <div className="brand-mark">RNM</div>}</button>{!adminVerified&&<span className="active-company-name" style={{borderLeft:"1px solid #ffffff40",paddingLeft:16,marginRight:12,fontSize:20,fontWeight:700,color:"#fff"}}>{activeCompany}</span>}</div>
      {addressRoute?<div className="address-master-header">
        <div className="address-master-title"><button type="button" className="address-back" aria-label="Voltar aos masters" title="Voltar aos masters" disabled={busy} onClick={()=>navigation.current?.returnTo({page:"masters",company})}><ArrowLeft size={22}/></button><h1>{current?.name??"Master ASi"}</h1></div>
        {current&&<dl className="address-master-facts"><div><dt>Localização</dt><dd>{current.location||"—"}</dd></div><div><dt>IP</dt><dd>{masterIpLink(current.ip)}</dd></div></dl>}
      </div>:positionRoute?<div className="mobile-position-title"><span>{current?.name??"Master ASi"} · Linha {positionRoute.bus}</span><h1>{positionRoute.page==="position"?(editingValvePage||loadingValvePage?"Posição "+positionRoute.position:routeValve?.name??"Endereço livre"):positionRoute.page==="address-history"?"Histórico do endereço "+positionRoute.position:"Histórico da válvula"}</h1></div>:masterHistoryRoute?<div className="mobile-master-history-title"><span>Histórico do Master</span><h1>{historyMaster?.name??"Master ASi"}</h1></div>:masterEditRoute?<div className="mobile-position-title"><span>Editar Master</span><h1>{current?.name??"Master ASi"}</h1></div>:newMasterPage?<h1 className="mobile-add-master-title">Adicionar Master</h1>:<div className="sidebar-pages"><div className="nav-label">GESTÃO</div>{!adminVerified&&<button className={`nav ${page==="masters"?"active":""}`} disabled={busy} onClick={()=>navigate({page:"masters",company})}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{flexShrink:0}}><rect x="5" y="2" width="14" height="20" rx="2"/><rect x="8" y="5" width="8" height="5" rx="1"/><path d="M8 14h2m4 0h2M8 17h2m4 0h2"/></svg> Master ASi</button>}{adminVerified&&<><button className={`nav ${page==="companies"?"active":""}`} disabled={busy} onClick={()=>navigate({page:"companies"})}><Building2 size={18}/> Empresas</button></>}{!adminVerified&&<button className={`nav ${page==="network"?"active":""}`} disabled={busy} onClick={()=>navigate({page:"network",company})}><Network size={20}/> Mapa de Rede</button>}{!adminVerified&&<button className={`nav ${page==="history"?"active":""}`} disabled={busy} onClick={()=>navigate({page:"history",company})}><History size={20}/> Histórico</button>}</div>}
      <div className="sidebar-bottom"><div className="connection"><span/> {busy?"A sincronizar…":status}</div>{auth?<small>{auth.login} · {adminVerified?"Administrador":"Editor"} <button type="button" className="nav" disabled={busy||!!session} onClick={()=>{if(navigate(mainRoute))logout();}}>Terminar sessão</button></small>:<button type="button" className="nav" disabled={busy} onClick={()=>openLogin("editor")}>Iniciar sessão para editar</button>}</div>
    </aside>
    <main className="main" style={{paddingTop:20}}>{!addressRoute&&!newMasterPage&&!masterHistoryRoute&&!positionRoute&&!masterEditRoute&&<header className={"topbar"+(portraitMasterList?" portrait-master-toolbar":"")} style={{minHeight:44,marginBottom:16,gap:12,flexWrap:"wrap"}}><div className="master-toolbar-heading" style={{display:"flex",flexDirection:"column",alignItems:"flex-start",gap:6,minWidth:0}}><h1 style={{margin:0}}>{page==="masters"?"Master ASi":page==="companies"?"Empresas":page==="network"?"Mapa de Rede ASi":"Histórico"}</h1><div className="session-bar" style={{margin:0,justifyContent:"flex-start",gap:12}}>{(busy||error)&&<span role="status">{busy?"A sincronizar…":error}</span>}{!auth&&!portraitMasterList&&<span>{page==="network"?"Edição local · Gravação requer administrador":"Modo de consulta"}</span>}</div></div>{page==="masters" && <button disabled={!auth || !shared || busy || !activeCompany || activeCompany==="Sem empresa"} className="primary" onClick={beginCreateMaster}><Plus size={17}/> Novo Master</button>}{page==="companies"&&adminVerified&&<button className="primary" disabled={busy||!shared} onClick={()=>{setEditError("");setCompanyDraft("");setCompanyModal(true)}}><Plus size={17}/> Nova Empresa</button>}</header>}
      {!modal&&!companyModal&&!newMasterPage&&!positionRoute&&!masterEditRoute&&formError}
      {masterEditRoute&&<section className="panel mobile-new-master-panel" aria-label="Editar Master">
        {!current?<p className="address-page-unavailable">Este Master já não está disponível nesta empresa.</p>:loadingMasterPage?<div className="mobile-editor-loading" role="status" aria-live="polite"><div><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#e1e5e8" strokeWidth="3"/><path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="#e8b44b" strokeWidth="3" strokeLinecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite"/></path></svg>A carregar…</div></div>:editingMasterPage?masterFormContent:<div className="mobile-new-master-guest">{formError}<p>{auth?"Não foi possível iniciar a edição.":"Inicia sessão para editar este Master."}</p><button className="secondary" disabled={busy} onClick={returnToMasters}>Voltar aos masters</button>{!auth&&<button className="primary" disabled={busy} onClick={()=>openLogin("editor")}>Iniciar sessão</button>}</div>}
      </section>}
      {newMasterPage&&<section className="panel mobile-new-master-panel" aria-label="Adicionar Master">
        {auth?masterFormContent:<div className="mobile-new-master-guest"><p>Inicia sessão para adicionar um Master à empresa.</p><button className="secondary" disabled={busy} onClick={returnToMasters}>Voltar aos masters</button><button className="primary" disabled={busy} onClick={()=>openLogin("editor")}>Iniciar sessão</button></div>}
      </section>}
      {page==="network"&&shared&&<NetworkMapPage key={activeCompany} company={activeCompany} data={data} busy={busy} commit={commit} onDirty={setMapDirty}/>}
      {page==="masters" && <section className="panel company-masters master-list-panel">
        <div className="portrait-master-selector">
          <label htmlFor="portrait-master-choice">Selecionar Master</label>
          <select id="portrait-master-choice" value={portraitMaster?.id??""} disabled={busy||!portraitMaster} onChange={e=>setSelected(e.target.value)}>
            {!portraitMaster&&<option value="">Sem Masters</option>}
            {companyMasters.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div className="portrait-master-card">
          {portraitMaster?<article className="portrait-master-info">
            <h2>{portraitMaster.name}</h2>
            {domain.activeLease(data,portraitMaster.id)&&<p className="lock-info">Em edição: {domain.activeLease(data,portraitMaster.id)?.holder}</p>}
            <dl className="portrait-master-facts">
              <div><dt>Localização</dt><dd>{portraitMaster.location||"—"}</dd></div>
              <div><dt>IP</dt><dd>{masterIpLink(portraitMaster.ip)}</dd></div>
            </dl>
            <div className="portrait-master-addresses" aria-label="Endereços livres">
              {([1,2] as const).map(line=><div key={line}><span>Endereços livres L{line}</span><strong>{free(portraitMaster,line)} <small>/ 62</small></strong></div>)}
            </div>
            {portraitMaster.note&&<div className="portrait-master-note"><span>Observações</span><p>{portraitMaster.note}</p></div>}
            <div className="portrait-master-actions"><button type="button" className="primary portrait-master-open" disabled={busy} onClick={()=>openDetail(portraitMaster)}>Visualizar endereços</button><button type="button" className="secondary portrait-master-history-open" disabled={busy} onClick={()=>navigate({page:"master-history",company,masterId:portraitMaster.id})}><History size={17}/> Histórico do Master</button>{auth&&<button type="button" className="secondary portrait-master-edit" disabled={busy||!!domain.activeLease(data,portraitMaster.id)} onClick={()=>navigate({page:"edit-master",company,masterId:portraitMaster.id})}><Pencil size={17} aria-hidden="true"/> Editar Master</button>}</div>
          </article>:<p className="portrait-master-empty">Esta empresa ainda não tem Masters ASi registados.</p>}
        </div>
        <div className="company-controls desktop-master-control"><div className="master-search-control"><button className="icon-button" aria-label="Pesquisar" title="Pesquisar" onClick={()=>{setSearchOpen(!searchOpen);if(searchOpen)setQuery("");}}><Search size={20}/></button>{searchOpen&&<div className="search"><input autoComplete="off" spellCheck={false} autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="Pesquisar Master, localização ou IP" onKeyDown={e=>{if(e.key==="Escape"){setSearchOpen(false);setQuery("");}}}/></div>}</div></div>
        <div className="history-table-wrap"><table className="history-table master-table"><thead><tr><th>Nome</th><th>Localização</th><th>IP</th><th>Endereços livres L1</th><th>Endereços livres L2</th></tr></thead><tbody>{filtered.filter(m=>m.company===company).map(m=><tr key={m.id} tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openDetail(m)}}} onPointerDown={rowActivation.onPointerDown} onPointerCancel={rowActivation.onPointerCancel} onClick={e=>{if(rowActivation.allow(e))openDetail(m)}}><td><b>{m.name}</b>{domain.activeLease(data,m.id)&&<small className="lock-info">Em edição: {domain.activeLease(data,m.id)?.holder}</small>}</td><td>{m.location}</td><td>{masterIpLink(m.ip)}</td><td>{free(m,1)}</td><td>{free(m,2)}</td></tr>)}</tbody></table></div>
        {normalizedQuery && <div className="global-search-results">{valveSearchResults.map(({master,position,valve})=><button key={valve.id} className="search-valve-result" disabled={busy} onClick={()=>{if(openDetail(master,busName(position)==="2"?2:1))void openValve(position,master);}}><b>{valve.name}</b><small>{master.name} · L{busName(position)} · {address(position)}</small></button>)}</div>}
      </section>}
      {valvePageRoute&&<section className="mobile-valve-page" aria-label="Informação da válvula">
        {current?loadingValvePage?<div className="mobile-editor-loading" role="status" aria-live="polite"><div><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#e1e5e8" strokeWidth="3"/><path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="#e8b44b" strokeWidth="3" strokeLinecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite"/></path></svg>A carregar…</div></div>:<>{lockedByOther&&<p className="lock-info">Em edição por {lock?.holder} · consulta disponível</p>}{formError}{error&&<p className="sync-error" role="status">{error}</p>}
          {editingValvePage?<div className="panel mobile-new-master-panel"><form autoComplete="off" onSubmit={saveValve}>
            <label>Nome da Válvula<input autoComplete="off" spellCheck={false} required disabled={busy} value={valveForm.name} onChange={e=>setValveForm({...valveForm,name:e.target.value})} placeholder="Identificação da válvula"/></label>
            <label>Observações <span>(opcional)</span><textarea autoComplete="off" spellCheck={false} disabled={busy} value={valveForm.note} onChange={e=>setValveForm({...valveForm,note:e.target.value})} placeholder="Informação adicional"/></label>
            <div className="mobile-valve-actions">{routeValve&&<><button type="button" className="danger" disabled={busy} onClick={()=>{setRemoveText("");setRemoveOpen(true);}}>Remover</button><button type="button" className="secondary" disabled={busy} onClick={()=>setTransferOpen(true)}>Transferir válvula</button></>}<button type="button" className="secondary" disabled={busy} onClick={()=>void cancelValvePage()}>Cancelar</button><button type="submit" className="primary" disabled={!canEdit}>Guardar válvula</button></div>
          </form></div>:<div className="mobile-valve-facts">
            <article className="panel"><span>Posição da válvula</span><strong>Linha {valvePageRoute.bus} · {valvePageRoute.position}</strong></article>
            <article className="panel"><span>Observações</span><strong>{routeValve?.note||"—"}</strong></article>
          </div>}
          <div className="mobile-valve-history-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>openPositionHistory("address-history")}><History size={17}/> Histórico do endereço ({addressEvents.length})</button>{routeValve&&<button type="button" className="secondary" disabled={busy} onClick={()=>openPositionHistory("valve-history")}><History size={17}/> Histórico da válvula ({valveEvents.length})</button>}</div>
        </>:<p className="address-page-unavailable">Este Master já não está disponível nesta empresa.</p>}
      </section>}
      {positionRoute&&!valvePageRoute&&<section className="mobile-position-history" aria-label={positionRoute.page==="address-history"?"Histórico do endereço":"Histórico da válvula"}>
        {!current||(positionRoute.page==="valve-history"&&!validHistoryValve)?<p className="address-page-unavailable">Este histórico não está disponível nesta posição.</p>:<>
          {positionRoute.page==="valve-history"&&<article className="panel mobile-history-valve-name"><span>Válvula</span><strong>{data.valves.find(v=>v.id===routeHistoryValveId)?.name??valveEvents[0]?.valveName??"—"}</strong></article>}
          {historyEvents.length?historyEvents.map(h=><article className="panel mobile-history-event" key={h.id}><time>{new Date(h.date).toLocaleString("pt-PT",{timeZone:"Europe/Lisbon"})}</time><h2>{h.valveName} · {positionRoute.page==="address-history"?atPosition(h.from)&&!atPosition(h.to)?"Saída":atPosition(h.to)&&!atPosition(h.from)?"Entrada":h.operation:h.operation}</h2><p>{h.operation}</p>{h.from&&<p>Origem: {h.from.masterName} · L{h.from.bus??1} · {h.from.position}</p>}{h.to&&<p>Destino: {h.to.masterName} · L{h.to.bus??1} · {h.to.position}</p>}{h.observation&&<p className="mobile-history-observation">{h.observation}</p>}</article>):<div className="panel mobile-history-empty">Sem histórico registado.</div>}
        </>}
      </section>}
      {masterHistoryRoute&&<section className="panel mobile-master-history-panel" aria-label="Histórico do Master">
        {error&&<p className="sync-error" role="status">{error}</p>}
        {historyMaster?<div className="mobile-master-history-table-wrap">
          <table className="history-table mobile-master-history-table" aria-label={"Histórico de "+historyMaster.name}>
            <colgroup><col/><col/><col/></colgroup>
            <thead><tr><th>Data</th><th>Operação</th><th>Observação</th></tr></thead>
            <tbody>{individualMasterHistory.length?individualMasterHistory.map(h=><tr key={h.id}><td>{h.date}</td><td>{h.operation}</td><td>{h.observation||"—"}</td></tr>):<tr><td className="empty-history" colSpan={3}>Sem histórico registado para este Master.</td></tr>}</tbody>
          </table>
        </div>:<><p className="address-page-unavailable">Este Master já não está disponível nesta empresa.</p><button className="secondary" disabled={busy} onClick={returnToMasters}>Voltar aos masters</button></>}
      </section>}
      {addressRoute&&<section className="panel address-page-panel">
        {current?<>
          {lockedByOther&&<p className="lock-info">Em edição por {lock?.holder} · consulta disponível</p>}
          {error&&<p className="sync-error" role="status">{error}</p>}
          <div className="address-page-controls">
            <div className="bus-tabs" role="group" aria-label="Linha ASi">{([1,2] as const).map(n=><button type="button" key={n} className={addressBus===n?"chosen":""} aria-pressed={addressBus===n} disabled={busy} onClick={()=>navigate({...addressRoute,bus:n},true)}>Linha {n}</button>)}</div>
            <span className="address-page-count">{free(current,addressBus)} de 62 endereços livres</span>
            {!portraitLayout&&<div className="address-page-view" role="group" aria-label="Vista dos endereços">{(["table","grid"] as const).map(v=><button type="button" key={v} className={valveView===v?"primary":"secondary"} aria-pressed={valveView===v} onClick={()=>setValveView(v)}>{v==="grid"?"Grelha":"Tabela"}</button>)}</div>}
          </div>
          {showAddressGrid?<div className="address-page-grid"><div className="address-scroll">{[0,16].map(offset=><div key={offset} className="address-grid" style={{gridTemplateColumns:"26px repeat(16,minmax(36px,1fr))"}}><span/>{Array.from({length:Math.min(16,31-offset)},(_,i)=><span className="address-number" key={i}>{offset+i+1}</span>)}{offset===16&&<span/>}{(["A","B"] as const).map(letter=><div className="address-row" key={letter}><span className="address-letter">{letter}</span>{Array.from({length:Math.min(16,31-offset)},(_,i)=>{const p=(addressBus===2?"2:":"")+(offset+i+1)+letter;const v=current.positions[p];return <button key={p} className={"address-cell "+(v?"associated":"")} title={v?v.name:address(p)+" livre"} aria-label={address(p)+(v?" "+v.name:" livre")} disabled={busy} onClick={()=>void openValve(p,current)}>{v&&<svg viewBox="0 0 24 30" width="24" height="30"><path d="M12 1v10m0 8v10M5 10l7 11" stroke="currentColor" fill="none" strokeWidth="1.5"/></svg>}</button>})}{offset===16&&<span/>}</div>)}</div>)}</div>
      <div className="address-legend"><span><i/> Livre</span><span><i className="associated"/> Válvula associada</span></div></div>:<div className="address-page-table-wrap">
            <table className="history-table address-page-table" aria-label={"Endereços da linha "+addressBus}>
              <colgroup><col/><col/><col/></colgroup><thead><tr><th>Endereço</th><th>Válvula</th><th>Observação</th></tr></thead>
              <tbody>{allSlots.filter(p=>busName(p)===String(addressBus)).map(p=>{const v=current.positions[p];return <tr key={p} tabIndex={0} onPointerDown={rowActivation.onPointerDown} onPointerCancel={rowActivation.onPointerCancel} onClick={e=>{if(!busy&&rowActivation.allow(e))void openValve(p,current)}} onKeyDown={e=>{if(!busy&&(e.key==="Enter"||e.key===" ")){e.preventDefault();void openValve(p,current)}}}><td><b>{address(p)}</b></td><td>{v?.name??"—"}</td><td>{v?.note||"—"}</td></tr>})}</tbody>
            </table>
          </div>}
          {(current.note||(auth&&(!mobileLayout||!portraitLayout)))&&<div className="address-page-footer">{current.note&&<p>{current.note}</p>}{auth&&(!mobileLayout||!portraitLayout)&&<button type="button" className="primary" disabled={busy||lockedByOther} onClick={()=>void editMaster()}>Editar Master</button>}</div>}
          {(!mobileLayout||!portraitLayout)&&<MasterHistory key={current.id} masterId={current.id} history={history}/>}
        </>:<p className="address-page-unavailable">Este Master já não está disponível nesta empresa.</p>}
      </section>}
      {!mobileLayout && detailOpen && current && current.company===company && !addressRoute && <div className="overlay master-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)closeDetail()}}><div className="modal master-popup" role="dialog" aria-modal="true" aria-label={current.name}>
      <div className="modal-head"><h2>{current.name}</h2><button className="icon-button" aria-label="Fechar" disabled={busy} onClick={closeDetail}><X size={18}/></button></div>
      {lockedByOther&&<p className="lock-info">Em edição por {lock?.holder} · consulta disponível</p>}{!modal&&formError}<div className="master-popup-body"><div className="master-popup-facts"><div><small>Empresa</small><b>{current.company || "—"}</b></div><div><small>Localização</small><b>{current.location}</b></div><div><small>IP</small><b>{masterIpLink(current.ip)}</b></div></div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8}}><div className="bus-tabs" style={{flex:"1 1 auto"}}>{[1,2].map(n=><button key={n} className={bus===n?"chosen":""} onClick={()=>setBus(n)}>Linha {n}</button>)}<button type="button" className="icon-button" aria-label="Pesquisar válvula" title="Pesquisar válvula" aria-expanded={desktopValveSearchOpen} onClick={()=>{setDesktopValveSearchOpen(!desktopValveSearchOpen);if(desktopValveSearchOpen)setDesktopValveQuery("");}}><Search size={20}/></button>{desktopValveSearchOpen&&<input autoFocus autoComplete="off" spellCheck={false} aria-label="Nome da válvula" value={desktopValveQuery} onChange={e=>setDesktopValveQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();setDesktopValveSearchOpen(false);setDesktopValveQuery("");}}} placeholder="Pesquisar válvula" style={{width:180,maxWidth:"100%"}}/>}</div><span style={{fontSize:13,color:"#60727c",whiteSpace:"nowrap",marginRight:8}}>{free(current,bus)} de 62 endereços livres</span><div role="group" aria-label="Vista dos endereços" style={{display:"flex",gap:4}}>{(["grid","table"] as const).map(v=><button type="button" key={v} className={desktopValveView===v?"primary":"secondary"} aria-pressed={desktopValveView===v} onClick={()=>setDesktopValveView(v)}>{v==="grid"?"Grelha":"Tabela"}</button>)}</div></div>
      
      <div style={{position:"relative",minHeight:0}}><div aria-hidden={desktopValveView==="table"} style={{visibility:desktopValveView==="table"?"hidden":"visible"}}><div className="address-scroll">{[0,16].map(offset=><div key={offset} className="address-grid" style={{gridTemplateColumns:"26px repeat(16,minmax(36px,1fr))"}}><span/>{Array.from({length:Math.min(16,31-offset)},(_,i)=><span className="address-number" key={i}>{offset+i+1}</span>)}{offset===16&&<span/>}{(["A","B"] as const).map(letter=><div className="address-row" key={letter}><span className="address-letter">{letter}</span>{Array.from({length:Math.min(16,31-offset)},(_,i)=>{const p=(bus===2?"2:":"")+(offset+i+1)+letter;const v=current.positions[p];return <button key={p} className={"address-cell "+(v?"associated":"")} style={desktopValveQuery.trim()&&matchesDesktopValve(v)?{border:"2px solid #e8b44b",boxShadow:"inset 0 0 0 1px #e8b44b"}:undefined} title={v?v.name:address(p)+" livre"} aria-label={address(p)+(v?" "+v.name:" livre")} disabled={busy} onClick={()=>void openValve(p)}>{v&&<svg viewBox="0 0 24 30" width="24" height="30"><path d="M12 1v10m0 8v10M5 10l7 11" stroke="currentColor" fill="none" strokeWidth="1.5"/></svg>}</button>})}{offset===16&&<span/>}</div>)}</div>)}</div>
      <div className="address-legend"><span><i/> Livre</span><span><i className="associated"/> Válvula associada</span></div></div>{desktopValveView==="table"&&<div style={{position:"absolute",inset:0,overflow:"auto",scrollbarGutter:"stable",border:"1px solid #e1e5e8",borderRadius:10}}><table className="history-table master-table" style={{width:"100%",tableLayout:"fixed",color:"#000",borderCollapse:"separate",borderSpacing:0,background:"#fff"}}><colgroup><col style={{width:"15%"}}/><col style={{width:"25%"}}/><col style={{width:"60%"}}/></colgroup><thead style={{position:"sticky",top:0,background:"#f4f6f7",zIndex:1}}><tr><th style={{color:"#000",background:"#f2f4f6",height:40,padding:"6px 20px",fontSize:13,fontWeight:700,letterSpacing:0,lineHeight:1.3,textTransform:"uppercase",textAlign:"left",verticalAlign:"middle",overflowWrap:"anywhere"}}>Endereço</th><th style={{color:"#000",background:"#f2f4f6",height:40,padding:"6px 20px",fontSize:13,fontWeight:700,letterSpacing:0,lineHeight:1.3,textTransform:"uppercase",textAlign:"left",verticalAlign:"middle",overflowWrap:"anywhere"}}>Válvula</th><th style={{color:"#000",background:"#f2f4f6",height:40,padding:"6px 20px",fontSize:13,fontWeight:700,letterSpacing:0,lineHeight:1.3,textTransform:"uppercase",textAlign:"left",verticalAlign:"middle",overflowWrap:"anywhere"}}>Observação</th></tr></thead><tbody>{allSlots.filter(p=>busName(p)===String(bus)&&(!desktopValveQuery.trim()||matchesDesktopValve(current.positions[p]))).map(p=>{const v=current.positions[p];return <tr key={p} tabIndex={0} style={{cursor:"pointer"}} onPointerDown={rowActivation.onPointerDown} onPointerCancel={rowActivation.onPointerCancel} onClick={e=>{if(!busy&&rowActivation.allow(e))void openValve(p)}} onKeyDown={e=>{if(!busy&&(e.key==="Enter"||e.key===" ")){e.preventDefault();void openValve(p)}}}><td style={{color:"#000",padding:"5px 20px",height:32,fontSize:14,fontWeight:400,lineHeight:1.45,verticalAlign:"middle",textAlign:"left",borderTop:0,borderBottom:"1px solid #e4e7e9",whiteSpace:"normal",overflowWrap:"anywhere"}}><b>{address(p)}</b></td><td style={{color:"#000",padding:"5px 20px",height:32,fontSize:14,fontWeight:400,lineHeight:1.45,verticalAlign:"middle",textAlign:"left",borderTop:0,borderBottom:"1px solid #e4e7e9",whiteSpace:"normal",overflowWrap:"anywhere"}}>{v?.name??"—"}</td><td style={{color:"#000",padding:"5px 20px",height:32,fontSize:14,fontWeight:400,lineHeight:1.45,verticalAlign:"middle",textAlign:"left",borderTop:0,borderBottom:"1px solid #e4e7e9",whiteSpace:"normal",overflowWrap:"anywhere"}}>{v?.note||"—"}</td></tr>})}</tbody></table></div>}</div>{current.note&&<p>{current.note}</p>}</div>
      <div style={{padding:"0 20px 20px",display:"grid",gridTemplateColumns:auth?"minmax(0,1fr) auto":"1fr",alignItems:"start",gap:12}}><MasterHistory desktop key={current.id} masterId={current.id} history={history}/>{auth&&<button style={{marginTop:8}} className="primary" disabled={busy||lockedByOther} onClick={()=>void editMaster()}>Editar Master</button>}</div></div></div>}
      {page==="companies" && adminVerified && <section className="panel company-masters admin-company-panel"><div className="history-table-wrap"><table className="history-table admin-company-table"><colgroup><col style={{width:"32%"}}/><col style={{width:"24%"}}/><col style={{width:"16%"}}/><col style={{width:"14%"}}/><col style={{width:"14%"}}/></colgroup><thead><tr><th>Empresa</th><th>N.º de Masters</th><th colSpan={2}></th><th>Ações</th></tr></thead><tbody>{companies.map(name=>{const items=masters.filter(m=>(m.company||"Sem empresa")===name);const expanded=expandedCompanies.includes(name);return <React.Fragment key={name}><tr className="admin-company-row" onClick={()=>setExpandedCompanies(old=>old.includes(name)?old.filter(n=>n!==name):[...old,name])}><td><button type="button" className="admin-company-toggle" aria-expanded={expanded}><svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{transform:expanded?"rotate(90deg)":"none"}}><path d="M6 3.5L10.5 8L6 12.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round"/></svg>{name}</button></td><td>{items.length}</td><td colSpan={2}></td><td><button className="danger" disabled={busy||items.length>0} onClick={e=>{e.stopPropagation();removeCompany(name)}}>Eliminar</button></td></tr>{expanded&&<React.Fragment>{items.length===0?<tr className="admin-master-row"><td colSpan={5}>Ainda não existem Masters nesta empresa.</td></tr>:<React.Fragment><tr className="admin-master-heading"><th>Nome</th><th>Localização</th><th>IP</th><th>Válvulas associadas</th><th>Ações</th></tr>{items.map(m=><tr className="admin-master-row" key={m.id}><td>{m.name}</td><td>{m.location}</td><td>{masterIpLink(m.ip)}</td><td>{count(m)}</td><td><button className="danger" disabled={busy||count(m)>0||!!domain.activeLease(data,m.id)} title={count(m)>0?"Remove ou transfere primeiro as válvulas":"Eliminar Master"} onClick={()=>deleteMaster(m)}>Eliminar</button></td></tr>)}</React.Fragment>}</React.Fragment>}</React.Fragment>})}</tbody></table></div>{companies.length===0&&<p className="empty">Ainda não existem empresas.</p>}</section>}
      {page==="history" && <section className="panel history-panel" id="history"><div className="company-controls"><div className="master-search-control"><button className="icon-button" aria-label="Pesquisar histórico" title="Pesquisar histórico" onClick={()=>{setHistorySearchOpen(!historySearchOpen);if(historySearchOpen)setHistoryQuery("");}}><Search size={20}/></button>{historySearchOpen&&<div className="search"><input autoComplete="off" spellCheck={false} autoFocus value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder="Pesquisar histórico" onKeyDown={e=>{if(e.key==="Escape"){setHistorySearchOpen(false);setHistoryQuery("");}}}/></div>}</div>{mobileLayout?<div role="group" aria-label="Tipo de histórico" style={{display:"flex",gap:8,flexWrap:"wrap",order:mobileLayout?undefined:-1}}><button type="button" className={historyView==="master"?"primary":"secondary"} style={mobileLayout?undefined:{letterSpacing:0,whiteSpace:"nowrap"}} aria-pressed={historyView==="master"} onClick={()=>{setHistoryView("master");setHistoryValveId(null);}}>{mobileLayout?"Masters ASi":"Masters ASi".replace(" ","\u00a0")}</button><button type="button" className={historyHasValve?"primary":"secondary"} aria-pressed={historyView==="valve"} onClick={()=>{setHistoryView("valve");setHistoryValveId(null);}}>Válvulas</button></div>:<select aria-label="Ordenar histórico" value={historyOrder} onChange={e=>setHistoryOrder(e.target.value)} style={{marginLeft:"auto",border:"1px solid #dce4e9",borderRadius:7,padding:"9px 12px",background:"#fff",color:"#102a43",font:"inherit"}}><option value="recent">Mais recentes primeiro</option><option value="old">Mais antigos primeiro</option><option value="valve">Válvula (A–Z)</option><option value="master">Master (A–Z)</option></select>}</div>{historyValveId && <div className="history-tools"><button className="secondary" onClick={()=>setHistoryValveId(null)}>Ver todo o histórico</button></div>}
        <div className="history-table-wrap"><table className="history-table"><thead><tr><th style={{width:"13%"}}>Data</th>{historyHasValve&&<th style={{width:"12%"}}>Válvula</th>}<th style={{width:historyHasValve?"14%":"26%"}}>Master</th><th style={{width:"7%"}}>Linha</th><th style={{width:"9%"}}>Endereço</th><th style={{width:"19%"}}>Operação</th><th style={{width:"26%"}}>Observação</th></tr></thead><tbody>{visibleHistory.length===0&&<tr><td className="empty-history" colSpan={historyHasValve?7:6}>Ainda não existem movimentos para esta seleção.</td></tr>}{visibleHistory.map(h=><tr key={h.id} style={h.valveId||(!mobileLayout&&masters.some(m=>m.id===h.masterId))?{cursor:"pointer"}:undefined} tabIndex={h.valveId||(!mobileLayout&&masters.some(m=>m.id===h.masterId))?0:undefined} onPointerDown={rowActivation.onPointerDown} onPointerCancel={rowActivation.onPointerCancel} onClick={e=>{if(rowActivation.allow(e)){if(h.valveId)setHistoryDetailId(h.valveId);else if(!mobileLayout){const m=masters.find(m=>m.id===h.masterId);if(m)openDetail(m);}}}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){if(h.valveId){e.preventDefault();setHistoryDetailId(h.valveId);}else if(!mobileLayout){const m=masters.find(m=>m.id===h.masterId);if(m){e.preventDefault();openDetail(m);}}}}}><td style={mobileLayout?undefined:{fontWeight:400}}>{h.date}</td>{historyHasValve&&<td style={mobileLayout?undefined:{fontWeight:400}}>{h.valveName||"—"}</td>}<td style={mobileLayout?undefined:{fontWeight:400}}>{h.master}</td><td style={mobileLayout?undefined:{fontWeight:400}}>{h.line}</td><td style={mobileLayout?undefined:{fontWeight:400}}>{address(h.position) || "—"}</td><td style={mobileLayout?undefined:{fontWeight:400}}>{historyHasValve&&h.valveName&&h.operation.startsWith(h.valveName+" · ")?h.operation.slice(h.valveName.length+3):h.operation}</td><td className="observation-cell" style={mobileLayout?undefined:{fontWeight:400}}>{h.observation || "—"}</td></tr>)}</tbody></table></div>
      </section>}
    </main>
    {companyModal && <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setCompanyModal(false)}}><div className="modal"><div className="modal-head"><h2>Nova Empresa</h2><button className="icon-button" disabled={busy} onClick={()=>setCompanyModal(false)} aria-label="Fechar"><X size={18}/></button></div><form autoComplete="off" onSubmit={addCompany}><label>Nome da empresa<input autoComplete="off" spellCheck={false} required autoFocus value={companyDraft} onChange={e=>setCompanyDraft(e.target.value)}/></label><div className="modal-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setCompanyModal(false)}>Cancelar</button><button className="primary" disabled={busy}>Guardar Empresa</button></div>{formError}</form></div></div>}
    {historyDetailId&&<div className="overlay edit-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setHistoryDetailId(null)}}><div className="modal" role="dialog" aria-modal="true" aria-label="Informação da válvula"><div className="modal-head"><h2>Informação da válvula</h2><button className="icon-button" aria-label="Fechar" onClick={()=>setHistoryDetailId(null)}><X size={18}/></button></div><form onSubmit={e=>e.preventDefault()}>{mobileLayout?<> <label>Nome da válvula<input readOnly value={historyDetailValve?.name??historyDetailEntries[0]?.valveName??""}/></label><label>Master atual<input readOnly value={historyDetailMaster?.name??"Sem associação atual"}/></label><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}><label>Linha<input readOnly value={historyDetailAssignment?.bus??"—"}/></label><label>Endereço<input readOnly value={historyDetailAssignment?.position??"—"}/></label></div><label>Observações<textarea readOnly value={historyDetailValve?.observation??historyDetailEntries[0]?.observation??""}/></label></>:<div style={{display:"grid",gap:8}}><div style={{background:"#f4f6f7",border:"1px solid #e1e4e6",borderRadius:6,padding:"10px 12px",display:"grid",gap:4}}><small style={{color:"#60727c",fontSize:12}}>Master atual</small><b style={{color:"#142b3b",fontSize:14,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{historyDetailMaster?.name??"Sem associação atual"}</b></div><div style={{background:"#f4f6f7",border:"1px solid #e1e4e6",borderRadius:6,padding:"10px 12px",display:"grid",gap:4}}><small style={{color:"#60727c",fontSize:12}}>Posição da válvula</small><b style={{color:"#142b3b",fontSize:14,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{historyDetailAssignment?`L${historyDetailAssignment.bus??1} · ${historyDetailAssignment.position}`:"—"}</b></div><div style={{background:"#f4f6f7",border:"1px solid #e1e4e6",borderRadius:6,padding:"10px 12px",display:"grid",gap:4}}><small style={{color:"#60727c",fontSize:12}}>Nome da válvula</small><b style={{color:"#142b3b",fontSize:14,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{historyDetailValve?.name??historyDetailEntries[0]?.valveName??"—"}</b></div><div style={{background:"#f4f6f7",border:"1px solid #e1e4e6",borderRadius:6,padding:"10px 12px",display:"grid",gap:4}}><small style={{color:"#60727c",fontSize:12}}>Observações</small><b style={{color:"#142b3b",fontSize:14,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{(historyDetailValve?.observation??historyDetailEntries[0]?.observation)||"—"}</b></div></div>}<details style={{marginTop:14}}><summary style={{color:"#007b80",fontWeight:700,cursor:"pointer",fontSize:mobileLayout?undefined:14}}>{mobileLayout?"Histórico":"Histórico da válvula"} ({historyDetailEntries.length})</summary><div style={{maxHeight:280,overflowY:"auto"}}>{historyDetailEntries.map(h=><article key={h.id} style={{padding:"12px 0",borderBottom:"1px solid #e1e4e6",display:"grid",gap:4,fontSize:13}}><b>{h.operation}</b><time>{h.date}</time><div>{h.master} · Linha {h.line} · {address(h.position)}</div><div style={{whiteSpace:"pre-wrap"}}>{h.observation}</div></article>)}</div></details></form></div></div>}
    {!mobileLayout&&openingEditor&&<div role="status" aria-live="polite" style={{position:"fixed",inset:0,zIndex:100,display:"grid",placeItems:"center",background:"#102a431a",cursor:"wait"}}><div style={{display:"flex",alignItems:"center",gap:10,background:"#fff",color:"#102a43",padding:"12px 18px",borderRadius:8,boxShadow:"0 4px 20px #102a4326",fontSize:13}}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#e1e5e8" strokeWidth="3"/><path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="#e8b44b" strokeWidth="3" strokeLinecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite"/></path></svg>A carregar…</div></div>}
    {modal && (modal==="master"||current) && <div className="overlay edit-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)void closeModal()}}><div className="modal"><div className="modal-head"><div>{(mobileLayout||modal==="master")&&<span className="eyebrow">{modal==="master"?"INFRAESTRUTURA":"POSIÇÃO "+slot}</span>}<h2>{modal==="master"?(masterEditing?"Editar Master":"Adicionar Master"):mobileLayout?"Válvula "+(current!.positions[slot]?"— editar":"— novo registo"):canEdit?`Posição ${address(slot)}`:"Informação da válvula"}</h2></div><button className="icon-button" disabled={busy} onClick={()=>void closeModal()}><X size={18}/></button></div>
      {modal==="master"?masterFormContent:<form autoComplete="off" onSubmit={saveValve}>{mobileLayout||canEdit?<> <label>Nome da válvula<input autoComplete="off" spellCheck={false} readOnly={!canEdit} required value={session?valveForm.name:current?.positions[slot]?.name??""} onChange={e=>setValveForm({...valveForm,name:e.target.value})} placeholder="Identificação da válvula"/></label><label>Observações <span>(opcional)</span><textarea autoComplete="off" spellCheck={false} readOnly={!canEdit} value={session?valveForm.note:current?.positions[slot]?.note??""} onChange={e=>setValveForm({...valveForm,note:e.target.value})} placeholder="Informação adicional"/></label></>:<div style={{display:"grid",gap:8}}><div style={{background:"#f4f6f7",border:"1px solid #e1e4e6",borderRadius:6,padding:"10px 12px",display:"grid",gap:4}}><small style={{color:"#60727c",fontSize:12}}>Posição da válvula</small><b style={{color:"#142b3b",fontSize:14,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{`L${busName(slot)} · ${address(slot)}`}</b></div><div style={{background:"#f4f6f7",border:"1px solid #e1e4e6",borderRadius:6,padding:"10px 12px",display:"grid",gap:4}}><small style={{color:"#60727c",fontSize:12}}>Nome da válvula</small><b style={{color:"#142b3b",fontSize:14,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{current?.positions[slot]?.name??"—"}</b></div><div style={{background:"#f4f6f7",border:"1px solid #e1e4e6",borderRadius:6,padding:"10px 12px",display:"grid",gap:4}}><small style={{color:"#60727c",fontSize:12}}>Observações</small><b style={{color:"#142b3b",fontSize:14,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{current?.positions[slot]?.note||"—"}</b></div></div>}<div className="modal-actions" style={!mobileLayout&&!canEdit?{display:"none"}:undefined}>{canEdit&&current!.positions[slot]&&<button type="button" className="danger" onClick={()=>{setRemoveText("");setRemoveOpen(true);}}>Remover</button>}{canEdit&&current!.positions[slot]&&<button type="button" className="secondary" onClick={()=>setTransferOpen(true)}>Transferir válvula</button>}{auth&&session&&<button disabled={!canEdit} className="primary">Guardar válvula</button>}</div><details key={current!.id+":"+slot} style={{marginTop:14}}><summary style={{color:"#007b80",fontWeight:700,cursor:"pointer",fontSize:mobileLayout?undefined:14}}>Histórico do endereço ({data.history.filter(h=>h.valveId&&[h.from,h.to].some(p=>p?.masterId===current!.id&&((p.bus===2?"2:":"")+p.position)===slot)).length})</summary><div style={{maxHeight:280,overflowY:"auto",marginTop:8}}>{(()=>{const matches=(p:typeof data.history[number]["from"])=>p?.masterId===current!.id&&((p.bus===2?"2:":"")+p.position)===slot;const events=data.history.filter(h=>h.valveId&&(matches(h.from)||matches(h.to))).sort((a,b)=>b.date.localeCompare(a.date));return events.length?events.map(h=><article key={h.id} style={{padding:"12px 0",borderBottom:"1px solid #e1e4e6",display:"grid",gap:4,fontSize:13}}><b>{h.valveName} · {matches(h.from)&&!matches(h.to)?"Saída":matches(h.to)&&!matches(h.from)?"Entrada":h.operation}</b><time style={{color:"#718391"}}>{new Date(h.date).toLocaleString("pt-PT",{timeZone:"Europe/Lisbon"})}</time><div>{h.operation}</div>{h.from&&<div>Origem: {h.from.masterName} · L{h.from.bus??1} · {h.from.position}</div>}{h.to&&<div>Destino: {h.to.masterName} · L{h.to.bus??1} · {h.to.position}</div>}{h.observation&&<div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{h.observation}</div>}</article>):<p style={{color:"#718391"}}>Sem histórico registado para este endereço.</p>;})()}</div></details>{mobileLayout?<> {current!.positions[slot]&&<section style={{marginTop:14}}><button type="button" aria-expanded={valveHistoryOpen} onClick={()=>setValveHistoryOpen(!valveHistoryOpen)} style={{display:"block",border:0,background:"transparent",padding:"0 0 9px",color:"#007b80",font:"inherit",fontWeight:700,cursor:"pointer"}}>{valveHistoryOpen?"▼":"▶"} Histórico da válvula ({history.filter(h=>h.valveId===current!.positions[slot]?.id).length})</button>{valveHistoryOpen&&<div style={{maxHeight:280,overflowY:"auto",borderTop:"1px solid #e1e4e6"}}>{history.filter(h=>h.valveId===current!.positions[slot]?.id).map(h=><article key={h.id} style={{padding:"12px 0",borderBottom:"1px solid #e1e4e6",display:"grid",gap:4,fontSize:13}}><b style={{color:"#142b3b",fontSize:14}}>{h.operation}</b><time style={{color:"#718391"}}>{h.date}</time><div>{h.master} · Linha {h.line} · {address(h.position)}</div>{h.observation&&<div style={{color:"#60727c",whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{h.observation}</div>}</article>)}{!history.some(h=>h.valveId===current!.positions[slot]?.id)&&<p style={{color:"#718391",fontSize:13}}>Sem histórico.</p>}</div>}</section>}</>:<> {current!.positions[slot]&&<details style={{marginTop:14}}><summary style={{color:"#007b80",fontWeight:700,fontSize:14,cursor:"pointer"}}>Histórico da válvula ({history.filter(h=>h.valveId===current!.positions[slot]?.id).length})</summary><div style={{maxHeight:280,overflowY:"auto",marginTop:8}}>{history.filter(h=>h.valveId===current!.positions[slot]?.id).map(h=><article key={h.id} style={{padding:"12px 0",borderBottom:"1px solid #e1e4e6",display:"grid",gap:4,fontSize:13}}><b style={{color:"#142b3b",fontSize:14}}>{h.operation}</b><time style={{color:"#718391"}}>{h.date}</time><div>{h.master} · Linha {h.line} · {address(h.position)}</div>{h.observation&&<div style={{color:"#60727c",whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{h.observation}</div>}</article>)}{!history.some(h=>h.valveId===current!.positions[slot]?.id)&&<p style={{color:"#718391",fontSize:13}}>Sem histórico.</p>}</div></details>}</>}{!canEdit&&(mobileLayout||auth)&&<p className="lock-info">{auth?"Consulta apenas. Fecha e volta a abrir para editar se o Master estiver livre.":"Consulta pública. Inicia sessão para editar."}</p>}{formError}</form>}
    </div></div>}
{(modal==="valve"||valvePageRoute) && transferOpen && current?.positions[slot] && <div className="overlay" style={{zIndex:60}} onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setTransferOpen(false);}}><div className="modal"><div className="modal-head"><h2>Transferir válvula</h2><button className="icon-button" disabled={busy} onClick={()=>setTransferOpen(false)}><X size={18}/></button></div><div className="move-box"><b>Transferir válvula</b><label>Master de destino<select value={moveTargetMaster} onChange={e=>{setMoveTargetMaster(e.target.value);const dest=masters.find(m=>m.id===e.target.value)!;const first=available(dest).find(p=>busName(p)===moveTargetLine)??available(dest)[0]??"";setMoveTargetLine(busName(first));setMoveTargetPosition(first);}}>{masters.filter(m=>m.company===current!.company).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}><label>Linha<select value={moveTargetLine} onChange={e=>{const line=e.target.value;setMoveTargetLine(line);setMoveTargetPosition(available(masters.find(m=>m.id===moveTargetMaster)??current!).find(p=>busName(p)===line)??"");}}><option value="1">Linha 1</option><option value="2">Linha 2</option></select></label><label>Endereço<select value={moveTargetPosition} onChange={e=>setMoveTargetPosition(e.target.value)}>{!moveTargetPosition&&<option value="">Sem endereços livres</option>}{available(masters.find(m=>m.id===moveTargetMaster)??current!).filter(p=>busName(p)===moveTargetLine).map(p=><option key={p} value={p}>{address(p)}</option>)}</select></label></div><button type="button" className="secondary" disabled={!canEdit||!moveTargetPosition} onClick={moveValve}>Transferir válvula</button>{formError}</div></div></div>}{(modal==="valve"||valvePageRoute)&&removeOpen&&current&&<div className="overlay" style={{zIndex:61}} onMouseDown={e=>{if(e.target===e.currentTarget&&!busy){setRemoveOpen(false);setRemoveText("");}}}><div className="modal"><div className="modal-head"><h2>Remover válvula</h2><button className="icon-button" disabled={busy} onClick={()=>setRemoveOpen(false)}><X size={18}/></button></div><p>Escreve remover para confirmar.</p><input autoFocus autoComplete="off" spellCheck={false} value={removeText} onChange={e=>setRemoveText(e.target.value)}/><div className="modal-actions"><button className="danger" disabled={!canEdit||removeText.trim().toLowerCase()!=="remover"} onClick={removeValve}>Remover</button></div>{formError}</div></div>}
    {loginDialog}
  </div>;
}
