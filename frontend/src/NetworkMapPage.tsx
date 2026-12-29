import {useEffect,useMemo,useRef,useState} from "react";
import type {PointerEvent as ReactPointerEvent} from "react";
import {GitBranch,Undo2,Redo2,ZoomIn,ZoomOut,Maximize,Save,Trash2,Grid3X3,X,Search} from "lucide-react";
import type {SharedState,Edit} from "./githubStorage";
import {addBranch,attachValve,findMap,initialMap,movePoint,removePoint,removeValveFromMap,saveNetworkMap,signature,snap,splitEdge,zoomCamera,GRID,type Bus,type Camera,type NetworkMap,type Point} from "./networkModel";
import "./networkMap.css";
type Props={data:SharedState;busy:boolean;commit:(edit:Edit,adminOnly?:boolean)=>Promise<SharedState>;onDirty:(dirty:boolean)=>void};
type CablePoint={map:NetworkMap;nodeId:string;existing:boolean};
type Gesture={pointerId:number;kind:"pan"|"endpoint";start:Point;camera:Camera;nodeId?:string;edgeId?:string;clickable:boolean;moved:boolean;original:NetworkMap;origin?:Point;latest?:NetworkMap;extensionId?:string};
const msg=(e:unknown)=>e instanceof Error?e.message:"Não foi possível concluir a operação.";
const confirmDiscard=()=>window.confirm("Descartar as alterações não guardadas do mapa?");
const id=()=>crypto.randomUUID();

export default function NetworkMapPage({data,busy,commit,onDirty}:Props){
  const companies=useMemo(()=>[...new Set([...(data.companies??[]),...data.masters.filter(m=>m.active).map(m=>m.company||"Sem empresa")])].sort(),[data]);
  const [companyChoice,setCompany]=useState("");
  const company=companies.includes(companyChoice)?companyChoice:companies[0]??"";
  const masters=data.masters.filter(m=>m.active&&(m.company||"Sem empresa")===company).sort((a,b)=>a.name.localeCompare(b.name));
  const [masterChoice,setMaster]=useState("");
  const master=masters.find(m=>m.id===masterChoice)??masters[0];
  const [bus,setBus]=useState<Bus>(1);
  const [dirty,setDirty]=useState(false);
  const change=(fn:()=>void)=>{if(!busy&&(!dirty||confirmDiscard())){setDirty(false);onDirty(false);fn();}};
  const markDirty=(value:boolean)=>{setDirty(value);onDirty(value);};
  return <section className="panel asi-map-page">
    <div className="asi-map-selectors">
      <label>Empresa<select disabled={busy} value={company} onChange={e=>change(()=>{setCompany(e.target.value);setMaster("");})}>{companies.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Master ASi<select disabled={busy} value={master?.id??""} onChange={e=>change(()=>setMaster(e.target.value))}>{!master&&<option value="">Sem Masters</option>}{masters.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      <div className="asi-map-line" aria-label="Linha ASi">{([1,2] as const).map(b=><button type="button" key={b} disabled={busy} className={bus===b?"primary":"secondary"} aria-pressed={bus===b} onClick={()=>{if(b!==bus)change(()=>setBus(b));}}>L{b}</button>)}</div>
    </div>
    {master?<Editor key={master.id+":"+bus} data={data} busy={busy} commit={commit} onDirty={markDirty} masterId={master.id} masterName={master.name} bus={bus}/>:<p className="asi-map-empty">Seleciona uma empresa com um Master ASi registado.</p>}
  </section>;
}
function Editor({data,busy,commit,onDirty,masterId,masterName,bus}:Props & {masterId:string;masterName:string;bus:Bus}){
  const remote=findMap(data,masterId,bus);
  const remoteSig=signature(remote);
  const [expected,setExpected]=useState(remoteSig);
  const [draft,setDraft]=useState(()=>remote??initialMap(masterId,bus));
  const [base,setBase]=useState(()=>signature(remote??initialMap(masterId,bus)));
  const [past,setPast]=useState<NetworkMap[]>([]);
  const [future,setFuture]=useState<NetworkMap[]>([]);
  const [selected,setSelected]=useState("");
  const [popup,setPopup]=useState<CablePoint|null>(null);
  const [valveQuery,setValveQuery]=useState("");
  const dialog=useRef<HTMLDialogElement>(null);
  const search=useRef<HTMLInputElement>(null);
  const [grid,setGrid]=useState(true);
  const [camera,setCamera]=useState<Camera>({x:180,y:200,scale:1});
  const [problem,setProblem]=useState("");
  const [notice,setNotice]=useState("");
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<Gesture|null>(null);
  const [preview,setPreview]=useState<NetworkMap|null>(null);
  const [dragging,setDragging]=useState(false);
  const dirty=signature(draft)!==base;
  const changed=remoteSig!==expected;
  const valves=useMemo(()=>data.assignments.filter(a=>a.masterId===masterId&&(a.bus??1)===bus).flatMap(a=>{
    const v=data.valves.find(v=>v.active&&v.id===a.valveId);
    return v?[{id:v.id,name:v.name,address:a.position,note:v.observation}]:[];
  }).sort((a,b)=>a.address.localeCompare(b.address,"pt",{numeric:true})),[data,masterId,bus]);
  const used=new Set(draft.nodes.flatMap(n=>n.valveId?[n.valveId]:[]));
  const stale=draft.nodes.filter(n=>n.valveId&&!valves.some(v=>v.id===n.valveId));
  const model=preview??draft;
  const popupNode=popup?.map.nodes.find(n=>n.id===popup.nodeId);
  const popupValve=valves.find(v=>v.id===popupNode?.valveId);
  const filteredValves=valves.filter(v=>!valveQuery.trim()||[v.address,v.name,v.note].some(t=>t.toLocaleLowerCase().includes(valveQuery.trim().toLocaleLowerCase())));
  useEffect(()=>{if(popup&&dialog.current&&!dialog.current.open){dialog.current.showModal();search.current?.focus();}},[popup]);
  useEffect(()=>{onDirty(dirty);},[dirty]); // parent callback only updates dirty flags
  useEffect(()=>{if(!dirty&&changed&&!busy){const next=remote??initialMap(masterId,bus);setDraft(next);setBase(signature(next));setExpected(remoteSig);setPast([]);setFuture([]);setPopup(null);setSelected("");}},[dirty,changed,busy,remoteSig,masterId,bus]);
  useEffect(()=>{if(!dirty)return;const handler=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler);},[dirty]);
  function apply(next:NetworkMap){
    if(signature(next)===signature(draft))return;
    setPast(p=>[...p.slice(-99),draft]);setFuture([]);setDraft(next);setPopup(null);setProblem("");setNotice("");
  }
  function undo(){if(busy||!past.length)return;setFuture(f=>[draft,...f]);setDraft(past[past.length-1]);setPast(p=>p.slice(0,-1));setPopup(null);setSelected("");setProblem("");}
  function redo(){if(busy||!future.length)return;setPast(p=>[...p,draft]);setDraft(future[0]);setFuture(f=>f.slice(1));setPopup(null);setSelected("");setProblem("");}
  function local(clientX:number,clientY:number):Point{const r=svg.current!.getBoundingClientRect();return {x:clientX-r.left,y:clientY-r.top};}
  function fit(){
    const r=svg.current?.getBoundingClientRect();if(!r)return;
    const minX=Math.min(-155,...draft.nodes.map(n=>n.x-70)),maxX=Math.max(...draft.nodes.map(n=>n.x+80));
    const minY=Math.min(-55,...draft.nodes.map(n=>n.y-55)),maxY=Math.max(55,...draft.nodes.map(n=>n.y+65));
    const scale=Math.min(1.5,Math.max(.15,Math.min((r.width-60)/(maxX-minX),(r.height-60)/(maxY-minY))));
    setCamera({scale,x:r.width/2-(minX+maxX)*scale/2,y:r.height/2-(minY+maxY)*scale/2});
  }
  useEffect(()=>{fit();},[]);
  useEffect(()=>{
    const el=svg.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{e.preventDefault();if(drag.current)return;const r=el.getBoundingClientRect();setCamera(c=>zoomCamera(c,{x:e.clientX-r.left,y:e.clientY-r.top},Math.exp(-e.deltaY*.0015)));};
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[]);
  function closePopup(){setPopup(null);setValveQuery("");setProblem("");}
  function openPoint(nodeId?:string,edgeId?:string,p?:Point){
    if(busy||(!nodeId&&!edgeId))return;
    try{
      const target=edgeId?splitEdge(draft,edgeId,p!,id()):{map:draft,nodeId:nodeId!};
      setSelected(target.nodeId);setValveQuery("");setProblem("");setNotice("");
      setPopup({...target,existing:target.map===draft});
    }catch(e){setProblem(msg(e));}
  }
  function chooseValve(valveId:string){
    if(!popup||busy||used.has(valveId)||!valves.some(v=>v.id===valveId))return;
    try{const next=attachValve(popup.map,popup.nodeId,valveId);apply(next);setSelected(popup.nodeId);setValveQuery("");}catch(e){setProblem(msg(e));}
  }
  function createBranch(){
    if(!popup||!popupNode||busy)return;
    try{
      const parent=popup.map.nodes.find(n=>n.id===popupNode.parentId);
      const child=popup.map.nodes.find(n=>n.parentId===popupNode.id);
      const neighbor=parent??child;
      const dx=neighbor?popupNode.x-neighbor.x:1,dy=neighbor?popupNode.y-neighbor.y:0;
      // Start a perpendicular branch; the operator can then drag its new endpoint anywhere.
      const offset=Math.abs(dx)>=Math.abs(dy)?{x:0,y:-120}:{x:120,y:0};
      let p={x:popupNode.x+offset.x,y:popupNode.y+offset.y};
      if(grid)p=snap(p);
      if(popup.map.nodes.some(n=>n.parentId===popupNode.id&&Math.hypot(n.x-p.x,n.y-p.y)<10))p={x:popupNode.x-offset.x,y:popupNode.y-offset.y};
      const nextId=id();apply(addBranch(popup.map,popup.nodeId,p,nextId));setSelected(nextId);
    }catch(e){setProblem(msg(e));}
  }
  function removePopupPoint(){
    if(!popup||!popupNode||busy||!popup.existing||popupNode.id==="root")return;
    try{apply(popupNode.valveId?removeValveFromMap(draft,popupNode.id):removePoint(draft,popupNode.id));setSelected("");}catch(e){setProblem(msg(e));}
  }
  function pointerDown(e:ReactPointerEvent<SVGSVGElement>){
    if((e.button!==0&&e.button!==1)||!e.isPrimary||drag.current)return;
    const target=e.target as Element;
    const hit=target.closest("[data-map-node],[data-map-edge]");
    const nodeId=hit?.getAttribute("data-map-node")??undefined;
    const edgeId=hit?.getAttribute("data-map-edge")??undefined;
    const node=draft.nodes.find(n=>n.id===nodeId);
    const endpoint=!!node&&!!node.parentId&&!draft.nodes.some(n=>n.parentId===node.id);
    const editEndpoint=e.button===0&&!busy&&endpoint;
    e.preventDefault();e.currentTarget.focus({preventScroll:true});
    drag.current={pointerId:e.pointerId,kind:editEndpoint?"endpoint":"pan",start:local(e.clientX,e.clientY),camera,nodeId,edgeId,clickable:e.button===0&&!busy,moved:false,original:draft,origin:node?{x:node.x,y:node.y}:undefined,extensionId:editEndpoint&&node?.valveId?id():undefined};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointerMove(e:ReactPointerEvent<SVGSVGElement>){
    const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
    const p=local(e.clientX,e.clientY),dx=p.x-d.start.x,dy=p.y-d.start.y;
    if(!d.moved&&Math.hypot(dx,dy)<5)return;
    d.moved=true;setDragging(true);
    if(d.kind==="pan"){setCamera({...d.camera,x:d.camera.x+dx,y:d.camera.y+dy});return;}
    const raw={x:d.origin!.x+dx/d.camera.scale,y:d.origin!.y+dy/d.camera.scale};
    const q=grid?snap(raw):raw;
    const source=d.original.nodes.find(n=>n.id===d.nodeId)!;
    const parent=d.original.nodes.find(n=>n.id===source.parentId);
    const fixed=d.extensionId?source:parent;
    if(!fixed||Math.hypot(q.x-fixed.x,q.y-fixed.y)<10){d.latest=undefined;setPreview(null);return;}
    d.latest=d.extensionId?addBranch(d.original,source.id,q,d.extensionId):movePoint(d.original,source.id,q);
    setPreview(d.latest);
  }
  function end(e:ReactPointerEvent<SVGSVGElement>,cancel=false){
    const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
    drag.current=null;setDragging(false);setPreview(null);
    if(svg.current?.hasPointerCapture(e.pointerId))svg.current.releasePointerCapture(e.pointerId);
    if(cancel){if(d.kind==="pan")setCamera(d.camera);return;}
    if(d.moved){if(d.latest&&!busy){apply(d.latest);setSelected(d.extensionId??d.nodeId??"");}return;}
    if(d.clickable&&!busy){const p=local(e.clientX,e.clientY);openPoint(d.nodeId,d.edgeId,{x:(p.x-d.camera.x)/d.camera.scale,y:(p.y-d.camera.y)/d.camera.scale});}
  }
  async function save(){
    if(!dirty||busy||changed||stale.length)return;
    setProblem("");setNotice("");
    try{const state=await commit((s,actor)=>saveNetworkMap(s,actor,draft,expected),true);const saved=findMap(state,masterId,bus);setExpected(signature(saved));setBase(signature(draft));setNotice("Mapa guardado no GitHub.");onDirty(false);}
    catch(e){setProblem(msg(e));}
  }
  function reload(){if(dirty&&!confirmDiscard())return;const next=remote??initialMap(masterId,bus);setDraft(next);setBase(signature(next));setExpected(remoteSig);setPast([]);setFuture([]);setPopup(null);setSelected("");setProblem("");setNotice("");}
  function zoom(factor:number){const r=svg.current?.getBoundingClientRect();if(r)setCamera(c=>zoomCamera(c,{x:r.width/2,y:r.height/2},factor));}
  return <>
    <div className="asi-map-toolbar">
      <div className="asi-map-actions"><button type="button" className="asi-tool" disabled={busy||!past.length} onClick={undo} title="Desfazer" aria-label="Desfazer"><Undo2 size={18}/></button><button type="button" className="asi-tool" disabled={busy||!future.length} onClick={redo} title="Refazer" aria-label="Refazer"><Redo2 size={18}/></button><button type="button" className={"asi-tool"+(grid?" active":"")} aria-pressed={grid} title="Grelha e encaixe" aria-label="Grelha e encaixe" onClick={()=>setGrid(!grid)}><Grid3X3 size={18}/></button></div>
      <button className="primary asi-map-save" type="button" disabled={busy||!dirty||changed||!!stale.length} onClick={()=>void save()}><Save size={17}/> {busy?"A guardar…":"Guardar mapa"}</button>
    </div>
    {(changed||!!stale.length||(problem&&!popup)||notice)&&<div className="asi-map-notices" role="status">{changed&&<div>O mapa remoto foi alterado. <button type="button" className="secondary" disabled={busy} onClick={reload}>Carregar versão do GitHub</button></div>}{!!stale.length&&<div>{stale.length} válvula(s) já não pertencem a esta linha. Retira-as do desenho antes de guardar.</div>}{problem&&!popup&&<div className="sync-error">{problem}</div>}{notice&&<div>{notice}</div>}</div>}
    <div className="asi-map-workspace">
      <div className="asi-map-canvas">
        <svg ref={svg} className={"asi-map-svg"+(dragging?" dragging":"")} aria-label={"Mapa do Master "+masterName+", linha "+bus} tabIndex={0} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>{if(drag.current)end(e,true);}} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{if(e.key==="Escape"){setSelected("");closePopup();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();e.shiftKey?redo():undo();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="y"){e.preventDefault();redo();}}}>
          <defs><pattern id="asi-grid" x={camera.x} y={camera.y} width={GRID*camera.scale} height={GRID*camera.scale} patternUnits="userSpaceOnUse"><circle cx={0} cy={0} r={Math.min(1,camera.scale)} fill="#a5b4c3"/></pattern></defs>
          <rect width="100%" height="100%" fill={grid?"url(#asi-grid)":"transparent"}/>
          <g transform={`translate(${camera.x} ${camera.y}) scale(${camera.scale})`}>
            {model.nodes.filter(n=>n.parentId).map(n=>{const p=model.nodes.find(x=>x.id===n.parentId)!;return <g key={n.id} data-map-edge={n.id} className="asi-map-edge"><line x1={p.x} y1={p.y} x2={n.x} y2={n.y} stroke="transparent" strokeWidth={18/camera.scale}/><line x1={p.x} y1={p.y} x2={n.x} y2={n.y} stroke="#d5aa32" strokeWidth={4} strokeLinecap="round" pointerEvents="none"/></g>;})}
            <g data-map-node="root"><rect x="-148" y="-42" width="148" height="84" rx="8" fill="#102a43"/><text x="-74" y="-13" textAnchor="middle" fill="#aebfce" fontSize="11">MASTER ASi · L{bus}</text><text x="-74" y="9" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700">{masterName.length>19?masterName.slice(0,17)+"…":masterName}</text><title>{masterName}</title><circle cx="0" cy="0" r="6" fill="#e8b44b"/></g>
            {model.nodes.filter(n=>n.id!=="root").map(n=>{
              const v=valves.find(v=>v.id===n.valveId),chosen=selected===n.id,leaf=!model.nodes.some(x=>x.parentId===n.id);
              return <g key={n.id} transform={`translate(${n.x} ${n.y})`} data-map-node={n.id} className={"asi-map-node"+(leaf?" endpoint":"")}>
                <circle r={15/camera.scale} fill="transparent"/>
                {n.valveId?<><rect x="-15" y="-15" width="30" height="30" rx="5" fill={v?"#fff":"#fff0ee"} stroke={chosen?"#1483a3":v?"#536979":"#be443b"} strokeWidth={chosen?3:1.6}/><path d="M-9 -6 L9 6 V-6 L-9 6 Z" fill="none" stroke={v?"#102a43":"#be443b"} strokeWidth="1.5"/><text x="0" y="32" fill={v?"#102a43":"#be443b"} fontSize="12" fontWeight="700" textAnchor="middle" paintOrder="stroke" stroke="#f8fafc" strokeWidth="4">{v?v.address+" · "+v.name:"Válvula deslocada"}</text><title>{v?v.address+" · "+v.name+(v.note?" — "+v.note:""):"Válvula já não pertence à linha"}</title></>:<><circle r={leaf?7:5} fill={chosen?"#1483a3":leaf?"white":"#d5aa32"} stroke={chosen?"#0e5e76":"#b58d1e"} strokeWidth="1.7"/>{leaf&&<path d="M-3 0H3 M0 -3V3" stroke={chosen?"#fff":"#8e701d"} pointerEvents="none"/>}<title>{leaf?"Extremidade do cabo":"Ponto de ligação"}</title></>}
              </g>;
            })}
          </g>
        </svg>
        <div className="asi-map-hint">Arrasta para navegar · Clica no cabo para inserir válvulas · Arrasta as extremidades para editar o cabo.</div>
        <div className="asi-map-zoom"><button className="asi-tool" type="button" onClick={()=>zoom(1/1.2)} aria-label="Reduzir zoom"><ZoomOut size={18}/></button><span>{Math.round(camera.scale*100)}%</span><button className="asi-tool" type="button" onClick={()=>zoom(1.2)} aria-label="Aumentar zoom"><ZoomIn size={18}/></button><button className="asi-tool" type="button" onClick={fit} title="Ajustar à janela" aria-label="Ajustar à janela"><Maximize size={18}/></button></div>
      </div>
      <aside className="asi-map-inspector">
        <h3>Válvulas da linha L{bus}</h3><div className="asi-map-count">{valves.filter(v=>used.has(v.id)).length} / {valves.length} no mapa</div>
        <div className="asi-map-valves">{valves.map(v=>{const n=draft.nodes.find(n=>n.valveId===v.id);return <button type="button" key={v.id} className={"asi-map-valve"+(n?" placed":"")} disabled={busy||!n} title={n?"Localizar no mapa":"Clica no cabo para posicionar esta válvula"} onClick={()=>{if(!n)return;setSelected(n.id);const r=svg.current?.getBoundingClientRect();if(r)setCamera(c=>({...c,x:r.width/2-n.x*c.scale,y:r.height/2-n.y*c.scale}));}}><span>{v.address}</span><b>{v.name}</b><small>{n?"No mapa":"Por posicionar"}</small></button>})}</div>
      </aside>
    </div>
    {popup&&popupNode&&<dialog ref={dialog} className="asi-point-dialog" onCancel={e=>{e.preventDefault();closePopup();}} onClick={e=>{if(e.target===e.currentTarget)closePopup();}} aria-labelledby="asi-point-title">
      <div className="asi-point-content">
        <header className="asi-point-header"><div><h2 id="asi-point-title">{popupNode.valveId?"Válvula no cabo":popupNode.id==="root"?"Saída do Master ASi":"Ponto do cabo"}</h2><p>{masterName} · L{bus}</p></div><button type="button" className="icon-button" aria-label="Fechar" onClick={closePopup}><X size={19}/></button></header>
        {popupNode.valveId?<div className="asi-point-current"><b>{popupValve?popupValve.address+" · "+popupValve.name:"Válvula deslocada"}</b>{popupValve?.note&&<p>{popupValve.note}</p>}<button type="button" className="secondary" disabled={busy} onClick={removePopupPoint}><Trash2 size={16}/> Retirar do mapa</button><small>Não elimina a válvula do sistema.</small></div>:popupNode.id!=="root"&&<>
          <h3>Adicionar válvula</h3>
          <div className="asi-point-search"><Search size={17}/><input ref={search} value={valveQuery} onChange={e=>setValveQuery(e.target.value)} placeholder="Pesquisar nome ou endereço" aria-label="Pesquisar válvulas"/></div>
          <div className="asi-point-valves">{filteredValves.map(v=><button type="button" className="asi-point-valve" key={v.id} disabled={busy||used.has(v.id)} onClick={()=>chooseValve(v.id)}><span className="asi-point-address">{v.address}</span><span>{v.name}</span>{used.has(v.id)&&<small>No mapa</small>}</button>)}{!filteredValves.length&&<p className="asi-map-muted">{valves.length?"Nenhuma válvula encontrada.":"Não existem válvulas associadas a esta linha."}</p>}</div>
        </>}
        {problem&&<div className="sync-error" role="alert">{problem}</div>}
        <footer className="asi-point-footer"><button className="secondary" type="button" disabled={busy} onClick={createBranch}><GitBranch size={16}/> Criar ramificação</button>{popup.existing&&!popupNode.valveId&&popupNode.id!=="root"&&<button type="button" className="secondary" disabled={busy} onClick={removePopupPoint}><Trash2 size={16}/> Eliminar ponto</button>}</footer>
      </div>
    </dialog>}
    <div className="asi-map-footer"><span>{masterName} · L{bus}</span><span>{dirty?"Alterações por guardar":remoteSig?"Mapa guardado":"Novo mapa"} · Esquema sem escala real</span></div>
  </>;
}
