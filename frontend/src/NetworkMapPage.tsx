import {useEffect,useMemo,useRef,useState} from "react";
import type {PointerEvent as ReactPointerEvent} from "react";
import {GitBranch,Undo2,Redo2,ZoomIn,ZoomOut,Maximize,Minimize2,Expand,Save,Trash2,Grid3X3,X,Search} from "lucide-react";
import type {SharedState,Edit} from "./githubStorage";
import {addBranch,attachValve,describePoint,findMap,initialMap,movePoint,removePoint,removeValveFromMap,saveNetworkMap,signature,snap,splitEdge,zoomCamera,pinchCamera,GRID,type Bus,type Camera,type NetworkMap,type Point} from "./networkModel";
import "./networkMap.css";
import {mobileLayout} from "./deviceLayout";
type Props={data:SharedState;busy:boolean;commit:(edit:Edit,adminOnly?:boolean)=>Promise<SharedState>;onDirty:(dirty:boolean)=>void};
type CablePoint={map:NetworkMap;nodeId:string;existing:boolean};
type Gesture={pointerId:number;kind:"pan"|"node";start:Point;camera:Camera;nodeId?:string;edgeId?:string;clickable:boolean;moved:boolean;original:NetworkMap;origin?:Point;latest?:NetworkMap;started:number;touch:boolean;holdTimer?:number};
type Pinch={camera:Camera;first:Point;second:Point};
const HOLD_MS=300;
const msg=(e:unknown)=>e instanceof Error?e.message:"Não foi possível concluir a operação.";
const confirmDiscard=()=>window.confirm("Descartar as alterações não guardadas do mapa?");
const id=()=>crypto.randomUUID();

export default function NetworkMapPage({data,busy,commit,onDirty,company}:Props & {company:string}){
  const useFreeMap=mobileLayout;
  const masters=data.masters.filter(m=>m.active&&(m.company||"Sem empresa")===company).sort((a,b)=>a.name.localeCompare(b.name));
  const [masterChoice,setMaster]=useState("");
  const master=masters.find(m=>m.id===masterChoice)??masters[0];
  const [bus,setBus]=useState<Bus>(1);
  const [dirty,setDirty]=useState(false);
  const [fullScreen,setFullScreen]=useState(false);
  useEffect(()=>{if(!fullScreen)return;const previous=document.body.style.overflow;document.body.style.overflow="hidden";const key=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")&&!e.defaultPrevented)setFullScreen(false);};window.addEventListener("keydown",key);return()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",key);};},[fullScreen]);
  const change=(fn:()=>void)=>{if(!busy&&(!dirty||confirmDiscard())){setDirty(false);onDirty(false);fn();}};
  const markDirty=(value:boolean)=>{setDirty(value);onDirty(value);};
  return <section className={"panel asi-map-page"+(fullScreen?" asi-map-fullscreen":"")}>
    <div className="asi-map-selectors">
      <label>Master ASi<select disabled={busy} value={master?.id??""} onChange={e=>change(()=>setMaster(e.target.value))}>{!master&&<option value="">Sem Masters</option>}{masters.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      {useFreeMap&&<div className="asi-map-line" aria-label="Linha ASi">{([1,2] as const).map(b=><button type="button" key={b} disabled={busy} className={bus===b?"primary":"secondary"} aria-pressed={bus===b} onClick={()=>{if(b!==bus)change(()=>setBus(b));}}>L{b}</button>)}</div>}
    </div>
    {master?(!useFreeMap?<TreeEditor key={master.id} data={data} busy={busy} commit={commit} onDirty={markDirty} masterId={master.id} masterName={master.name} fullScreen={fullScreen} toggleFullScreen={()=>setFullScreen(v=>!v)}/>:<Editor key={master.id+":"+bus} data={data} busy={busy} commit={commit} onDirty={markDirty} masterId={master.id} masterName={master.name} bus={bus} fullScreen={fullScreen} toggleFullScreen={()=>setFullScreen(v=>!v)}/>):<div className="asi-map-empty">Esta empresa ainda não tem Masters ASi registados. {fullScreen&&<button type="button" className="secondary" onClick={()=>setFullScreen(false)}>Sair do ecrã inteiro</button>}</div>}
  </section>;
}
function Editor({data,busy,commit,onDirty,masterId,masterName,bus,fullScreen,toggleFullScreen}:Props & {masterId:string;masterName:string;bus:Bus;fullScreen:boolean;toggleFullScreen:()=>void}){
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
  const [description,setDescription]=useState("");
  const dialog=useRef<HTMLDialogElement>(null);
  const search=useRef<HTMLInputElement>(null);
  const [grid,setGrid]=useState(true);
  const [camera,setCamera]=useState<Camera>({x:180,y:200,scale:1});
  const cameraRef=useRef(camera);
  function updateCamera(next:Camera){cameraRef.current=next;setCamera(next);}
  const [touchUI,setTouchUI]=useState(()=>window.matchMedia("(any-pointer: coarse)").matches);
  useEffect(()=>{const q=window.matchMedia("(any-pointer: coarse)");const change=()=>setTouchUI(q.matches);q.addEventListener("change",change);return()=>q.removeEventListener("change",change);},[]);
  const [problem,setProblem]=useState("");
  const [notice,setNotice]=useState("");
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<Gesture|null>(null);
  const touches=useRef(new Map<number,Point>());
  const pinch=useRef<Pinch|null>(null);
  const suppressTouch=useRef(false);
  const [held,setHeld]=useState("");
  useEffect(()=>()=>{if(drag.current?.holdTimer)window.clearTimeout(drag.current.holdTimer);},[]);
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
  useEffect(()=>{if(popup&&dialog.current&&!dialog.current.open){dialog.current.showModal();if(!touchUI)search.current?.focus();}},[popup]);
  const unsaved=dirty||!!(popupNode&&description.trim()!==(popupNode.description??""));
  useEffect(()=>{onDirty(unsaved);},[unsaved]); // parent callback only updates dirty flags
  useEffect(()=>{if(!unsaved&&changed&&!busy){const next=remote??initialMap(masterId,bus);setDraft(next);setBase(signature(next));setExpected(remoteSig);setPast([]);setFuture([]);setPopup(null);setSelected("");}},[unsaved,changed,busy,remoteSig,masterId,bus]);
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
    updateCamera({scale,x:r.width/2-(minX+maxX)*scale/2,y:r.height/2-(minY+maxY)*scale/2});
  }
  useEffect(()=>{fit();const el=svg.current;if(!el)return;let old={width:el.clientWidth,height:el.clientHeight};const observer=new ResizeObserver(()=>{const next={width:el.clientWidth,height:el.clientHeight};if(next.width&&next.height&&old.width&&old.height&&(next.width!==old.width||next.height!==old.height)){const c=cameraRef.current;updateCamera({...c,x:c.x+(next.width-old.width)/2,y:c.y+(next.height-old.height)/2});}old=next;});observer.observe(el);return()=>observer.disconnect();},[]);
  useEffect(()=>{
    const el=svg.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{e.preventDefault();if(drag.current||touches.current.size)return;const r=el.getBoundingClientRect();updateCamera(zoomCamera(cameraRef.current,{x:e.clientX-r.left,y:e.clientY-r.top},Math.exp(-e.deltaY*.0015)));};
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[]);
  function closePopup(){setPopup(null);setValveQuery("");setProblem("");}
  function openPoint(nodeId?:string,edgeId?:string,p?:Point){
    if(busy||(!nodeId&&!edgeId))return;
    try{
      const target=edgeId?splitEdge(draft,edgeId,p!,id()):{map:draft,nodeId:nodeId!};
      setSelected(target.nodeId);setValveQuery("");setProblem("");setNotice("");
      setDescription(target.map.nodes.find(n=>n.id===target.nodeId)?.description??"");
      setPopup({...target,existing:target.map===draft});
    }catch(e){setProblem(msg(e));}
  }
  function saveDescription(){
    if(!popup||busy)return;
    try{apply(describePoint(popup.map,popup.nodeId,description));setSelected(popup.nodeId);closePopup();}catch(e){setProblem(msg(e));}
  }
  function chooseValve(valveId:string){
    if(!popup||busy||used.has(valveId)||!valves.some(v=>v.id===valveId))return;
    try{const next=attachValve(describePoint(popup.map,popup.nodeId,description),popup.nodeId,valveId);apply(next);setSelected(popup.nodeId);setValveQuery("");}catch(e){setProblem(msg(e));}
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
      const nextId=id();apply(addBranch(popupNode.id==="root"?popup.map:describePoint(popup.map,popup.nodeId,description),popup.nodeId,p,nextId));setSelected(nextId);
    }catch(e){setProblem(msg(e));}
  }
  function removePopupPoint(){
    if(!popup||!popupNode||busy||!popup.existing||popupNode.id==="root")return;
    try{apply(popupNode.valveId?removeValveFromMap(draft,popupNode.id):removePoint(draft,popupNode.id));setSelected("");}catch(e){setProblem(msg(e));}
  }
  function clearGesture(){
    if(drag.current?.holdTimer)window.clearTimeout(drag.current.holdTimer);
    drag.current=null;setHeld("");setPreview(null);
  }
  function beginPinch(){
    const points=[...touches.current.values()];
    if(points.length<2)return;
    clearGesture();suppressTouch.current=true;setDragging(true);
    pinch.current={camera:cameraRef.current,first:points[0],second:points[1]};
  }
  function pointerDown(e:ReactPointerEvent<SVGSVGElement>){
    const touch=e.pointerType==="touch";
    if(!touch&&((e.button!==0&&e.button!==1)||!e.isPrimary||drag.current||touches.current.size))return;
    const p=local(e.clientX,e.clientY);
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if(touch){
      touches.current.set(e.pointerId,p);
      if(touches.current.size>=2){if(!pinch.current)beginPinch();return;}
      if(suppressTouch.current)return;
    }else e.currentTarget.focus({preventScroll:true});
    const hit=(e.target as Element).closest("[data-map-node],[data-map-edge]");
    const nodeId=hit?.getAttribute("data-map-node")??undefined;
    const edgeId=hit?.getAttribute("data-map-edge")??undefined;
    const node=draft.nodes.find(n=>n.id===nodeId);
    const editNode=e.button===0&&!busy&&!!node?.parentId;
    const d:Gesture={pointerId:e.pointerId,kind:editNode?"node":"pan",start:p,camera:cameraRef.current,nodeId,edgeId,clickable:e.button===0&&!busy,moved:false,original:draft,origin:node?{x:node.x,y:node.y}:undefined,started:performance.now(),touch};
    drag.current=d;
    if(touch&&editNode)d.holdTimer=window.setTimeout(()=>{if(drag.current===d&&!d.moved)setHeld(nodeId!);},HOLD_MS);
  }
  function pointerMove(e:ReactPointerEvent<SVGSVGElement>){
    const p=local(e.clientX,e.clientY);
    if(e.pointerType==="touch"&&touches.current.has(e.pointerId)){
      touches.current.set(e.pointerId,p);
      if(pinch.current){
        const points=[...touches.current.values()];
        if(points.length>=2){const g=pinch.current;updateCamera(pinchCamera(g.camera,g.first,g.second,points[0],points[1]));}
        return;
      }
      if(suppressTouch.current)return;
    }
    const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
    const dx=p.x-d.start.x,dy=p.y-d.start.y;
    if(!d.moved&&Math.hypot(dx,dy)<(d.touch?7:5))return;
    if(!d.moved){
      if(d.holdTimer)window.clearTimeout(d.holdTimer);
      if(d.touch&&d.kind==="node"&&performance.now()-d.started<HOLD_MS){d.kind="pan";setHeld("");}
    }
    d.moved=true;setDragging(true);
    if(d.kind==="pan"){updateCamera({...d.camera,x:d.camera.x+dx,y:d.camera.y+dy});return;}
    const raw={x:d.origin!.x+dx/d.camera.scale,y:d.origin!.y+dy/d.camera.scale};
    const q=grid?snap(raw):raw;
    const source=d.original.nodes.find(n=>n.id===d.nodeId)!;
    const parent=d.original.nodes.find(n=>n.id===source.parentId);
    const neighbors=[parent,...d.original.nodes.filter(n=>n.parentId===source.id)];
    if(!parent||neighbors.some(n=>n&&Math.hypot(q.x-n.x,q.y-n.y)<10)){d.latest=undefined;setPreview(null);return;}
    d.latest=movePoint(d.original,source.id,q);
    setPreview(d.latest);
  }
  function end(e:ReactPointerEvent<SVGSVGElement>,cancel=false){
    if(touches.current.has(e.pointerId)){
      touches.current.delete(e.pointerId);
      if(suppressTouch.current){
        if(touches.current.size>=2)beginPinch();
        else pinch.current=null;
        if(!touches.current.size){suppressTouch.current=false;setDragging(false);}
        if(svg.current?.hasPointerCapture(e.pointerId))svg.current.releasePointerCapture(e.pointerId);
        return;
      }
    }
    const d=drag.current;if(!d||d.pointerId!==e.pointerId)return;
    clearGesture();setDragging(false);
    if(svg.current?.hasPointerCapture(e.pointerId))svg.current.releasePointerCapture(e.pointerId);
    if(cancel){if(d.kind==="pan")updateCamera(d.camera);return;}
    if(d.moved){if(d.latest&&!busy&&signature(d.original)===signature(draft)){apply(d.latest);setSelected(d.nodeId??"");}return;}
    if(d.touch&&performance.now()-d.started>=HOLD_MS)return;
    if(d.clickable&&!busy){const p=local(e.clientX,e.clientY);openPoint(d.nodeId,d.edgeId,{x:(p.x-d.camera.x)/d.camera.scale,y:(p.y-d.camera.y)/d.camera.scale});}
  }
  async function save(){
    if(!dirty||busy||changed||stale.length)return;
    setProblem("");setNotice("");
    try{const state=await commit((s,actor)=>saveNetworkMap(s,actor,draft,expected),true);const saved=findMap(state,masterId,bus);setExpected(signature(saved));setBase(signature(draft));setNotice("Mapa guardado no GitHub.");onDirty(false);}
    catch(e){setProblem(msg(e));}
  }
  function reload(){if(unsaved&&!confirmDiscard())return;const next=remote??initialMap(masterId,bus);setDraft(next);setBase(signature(next));setExpected(remoteSig);setPast([]);setFuture([]);setPopup(null);setSelected("");setProblem("");setNotice("");}
  function zoom(factor:number){const r=svg.current?.getBoundingClientRect();if(r)updateCamera(zoomCamera(cameraRef.current,{x:r.width/2,y:r.height/2},factor));}
  return <>
    <div className="asi-map-toolbar">
      <div className="asi-map-actions"><button type="button" className="asi-tool" disabled={busy||!past.length} onClick={undo} title="Desfazer" aria-label="Desfazer"><Undo2 size={18}/></button><button type="button" className="asi-tool" disabled={busy||!future.length} onClick={redo} title="Refazer" aria-label="Refazer"><Redo2 size={18}/></button><button type="button" className={"asi-tool"+(grid?" active":"")} aria-pressed={grid} title="Grelha e encaixe" aria-label="Grelha e encaixe" onClick={()=>setGrid(!grid)}><Grid3X3 size={18}/></button></div>
      <button type="button" className="asi-tool asi-fullscreen-toggle" title={fullScreen?"Sair do ecrã inteiro":"Ecrã inteiro"} aria-label={fullScreen?"Sair do ecrã inteiro":"Ecrã inteiro"} aria-pressed={fullScreen} onClick={toggleFullScreen}>{fullScreen?<Minimize2 size={18}/>:<Expand size={18}/>}</button><button className="primary asi-map-save" type="button" disabled={busy||!dirty||changed||!!stale.length} onClick={()=>void save()}><Save size={17}/> {busy?"A guardar…":"Guardar mapa"}</button>
    </div>
    {(changed||!!stale.length||(problem&&!popup)||notice)&&<div className="asi-map-notices" role="status">{changed&&<div>O mapa remoto foi alterado. <button type="button" className="secondary" disabled={busy} onClick={reload}>Carregar versão do GitHub</button></div>}{!!stale.length&&<div>{stale.length} válvula(s) já não pertencem a esta linha. Retira-as do desenho antes de guardar.</div>}{problem&&!popup&&<div className="sync-error">{problem}</div>}{notice&&<div>{notice}</div>}</div>}
    <div className="asi-map-workspace">
      <div className="asi-map-canvas">
        <svg ref={svg} className={"asi-map-svg"+(dragging?" dragging":"")} aria-label={"Mapa do Master "+masterName+", linha "+bus} tabIndex={0} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>{if(drag.current?.pointerId===e.pointerId||touches.current.has(e.pointerId))end(e,true);}} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{if(e.key==="Escape"){setSelected("");closePopup();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();e.shiftKey?redo():undo();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="y"){e.preventDefault();redo();}}}>
          <defs><pattern id="asi-grid" x={camera.x} y={camera.y} width={GRID*camera.scale} height={GRID*camera.scale} patternUnits="userSpaceOnUse"><circle cx={0} cy={0} r={Math.min(1,camera.scale)} fill="#a5b4c3"/></pattern></defs>
          <rect width="100%" height="100%" fill={grid?"url(#asi-grid)":"transparent"}/>
          <g transform={`translate(${camera.x} ${camera.y}) scale(${camera.scale})`}>
            {model.nodes.filter(n=>n.parentId).map(n=>{const p=model.nodes.find(x=>x.id===n.parentId)!;return <g key={n.id} data-map-edge={n.id} className="asi-map-edge"><line x1={p.x} y1={p.y} x2={n.x} y2={n.y} stroke="transparent" strokeWidth={(touchUI?32:18)/camera.scale}/><line x1={p.x} y1={p.y} x2={n.x} y2={n.y} stroke="#d5aa32" strokeWidth={4} strokeLinecap="round" pointerEvents="none"/></g>;})}
            <g data-map-node="root"><rect x="-148" y="-42" width="148" height="84" rx="8" fill="#102a43"/><text x="-74" y="-13" textAnchor="middle" fill="#aebfce" fontSize="11">MASTER ASi · L{bus}</text><text x="-74" y="9" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700">{masterName.length>19?masterName.slice(0,17)+"…":masterName}</text><title>{masterName}</title><circle cx="0" cy="0" r="6" fill="#e8b44b"/></g>
            {model.nodes.filter(n=>n.id!=="root").map(n=>{
              const v=valves.find(v=>v.id===n.valveId),chosen=selected===n.id||held===n.id,leaf=!model.nodes.some(x=>x.parentId===n.id);
              return <g key={n.id} transform={`translate(${n.x} ${n.y})`} data-map-node={n.id} className="asi-map-node endpoint">
                <circle r={(touchUI?22:15)/camera.scale} fill="transparent"/>
                {n.valveId?<><rect x="-15" y="-15" width="30" height="30" rx="5" fill={v?"#fff":"#fff0ee"} stroke={chosen?"#1483a3":v?"#536979":"#be443b"} strokeWidth={chosen?3:1.6}/><path d="M-9 -6 L9 6 V-6 L-9 6 Z" fill="none" stroke={v?"#102a43":"#be443b"} strokeWidth="1.5"/><text x="0" y="32" fill={v?"#102a43":"#be443b"} fontSize="12" fontWeight="700" textAnchor="middle" paintOrder="stroke" stroke="#f8fafc" strokeWidth="4">{v?v.address+" · "+v.name:"Válvula deslocada"}</text><title>{v?v.address+" · "+v.name+(v.note?" — "+v.note:""):"Válvula já não pertence à linha"}</title></>:<><circle r={leaf?7:5} fill={chosen?"#1483a3":leaf?"white":"#d5aa32"} stroke={chosen?"#0e5e76":"#b58d1e"} strokeWidth="1.7"/>{leaf&&<path d="M-3 0H3 M0 -3V3" stroke={chosen?"#fff":"#8e701d"} pointerEvents="none"/>}<title>{leaf?"Extremidade do cabo":"Ponto de ligação"}</title></>}
                {n.description&&<text x="0" y={n.valveId?-24:-14} textAnchor="middle" fill="#506675" fontSize="11" fontWeight="600" paintOrder="stroke" stroke="#f8fafc" strokeWidth="4">{n.description}</text>}
              </g>;
            })}
          </g>
        </svg>
        <div className="asi-map-hint">{touchUI?"Arrasta para navegar · Dois dedos para zoom · Toca no cabo · Segura 300 ms para mover pontos ou válvulas.":"Arrasta para navegar · Clica no cabo para inserir válvulas · Arrasta os pontos ou válvulas para editar o cabo."}</div>
        <div className="asi-map-zoom"><button className="asi-tool" type="button" onClick={()=>zoom(1/1.2)} aria-label="Reduzir zoom"><ZoomOut size={18}/></button><span>{Math.round(camera.scale*100)}%</span><button className="asi-tool" type="button" onClick={()=>zoom(1.2)} aria-label="Aumentar zoom"><ZoomIn size={18}/></button><button className="asi-tool" type="button" onClick={fit} title="Ajustar à janela" aria-label="Ajustar à janela"><Maximize size={18}/></button></div>
      </div>
      
    </div>
    {popup&&popupNode&&<dialog ref={dialog} className="asi-point-dialog" onCancel={e=>{e.preventDefault();closePopup();}} onClick={e=>{if(e.target===e.currentTarget)closePopup();}} aria-labelledby="asi-point-title">
      <div className="asi-point-content">
        <header className="asi-point-header"><div><h2 id="asi-point-title">{popupNode.valveId?"Válvula no cabo":popupNode.id==="root"?"Saída do Master ASi":"Ponto do cabo"}</h2><p>{masterName} · L{bus}</p></div><button type="button" className="icon-button" aria-label="Fechar" onClick={closePopup}><X size={19}/></button></header>
        {popupNode.id!=="root"&&<div style={{display:"grid",gap:6}}><label htmlFor="asi-point-description">Descrição do ponto (opcional)</label><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><input id="asi-point-description" value={description} maxLength={80} disabled={busy} onChange={e=>setDescription(e.target.value)} autoComplete="off" style={{flex:"1 1 180px",minWidth:0,fontSize:16,padding:8,border:"1px solid #d5dce0",borderRadius:6}}/><button type="button" className="secondary" disabled={busy||description.trim()===(popupNode.description??"")} onClick={saveDescription}>Aplicar descrição</button></div></div>}
        {popupNode.valveId?<div className="asi-point-current"><b>{popupValve?popupValve.address+" · "+popupValve.name:"Válvula deslocada"}</b>{popupValve?.note&&<p>{popupValve.note}</p>}<button type="button" className="secondary" disabled={busy} onClick={removePopupPoint}><Trash2 size={16}/> Retirar do mapa</button><small>Não elimina a válvula do sistema.</small><details><summary style={{cursor:"pointer",fontWeight:600}}>Show more · Histórico</summary><div className="asi-point-valves" style={{marginTop:10}}>{data.history.filter(h=>h.valveId===popupNode.valveId).sort((a,b)=>b.date.localeCompare(a.date)).map(h=><div key={h.id} style={{padding:12,borderBottom:"1px solid #e3e9ed",overflowWrap:"anywhere"}}><b>{h.operation}</b><p>{new Date(h.date).toLocaleString("pt-PT")}</p>{h.from&&<p>Origem: {h.from.masterName} · L{h.from.bus??1} · {h.from.position}</p>}{h.to&&<p>Destino: {h.to.masterName} · L{h.to.bus??1} · {h.to.position}</p>}{h.observation&&<p>{h.observation}</p>}</div>)}{!data.history.some(h=>h.valveId===popupNode.valveId)&&<p style={{padding:12}}>Sem histórico registado.</p>}</div></details></div>:popupNode.id!=="root"&&<>
          <h3>Adicionar válvula</h3>
          <div className="asi-point-search"><Search size={17}/><input ref={search} autoComplete="off" value={valveQuery} onChange={e=>setValveQuery(e.target.value)}  aria-label="Pesquisar válvulas"/></div>
          <div className="asi-point-valves">{filteredValves.map(v=><button type="button" className="asi-point-valve" key={v.id} disabled={busy||used.has(v.id)} onClick={()=>chooseValve(v.id)}><span className="asi-point-address">{v.address}</span><span>{v.name}</span>{used.has(v.id)&&<small>No mapa</small>}</button>)}{!filteredValves.length&&<p className="asi-map-muted">{valves.length?"Nenhuma válvula encontrada.":"Não existem válvulas associadas a esta linha."}</p>}</div>
        </>}
        {problem&&<div className="sync-error" role="alert">{problem}</div>}
        <footer className="asi-point-footer"><button className="secondary" type="button" disabled={busy} onClick={createBranch}><GitBranch size={16}/> Criar ramificação</button>{popup.existing&&!popupNode.valveId&&popupNode.id!=="root"&&<button type="button" className="secondary" disabled={busy} onClick={removePopupPoint}><Trash2 size={16}/> Eliminar ponto</button>}</footer>
      </div>
    </dialog>}
    <div className="asi-map-footer"><span>{masterName} · L{bus}</span><span>{dirty?"Alterações por guardar":remoteSig?"Mapa guardado":"Novo mapa"} · Esquema sem escala real</span></div>
  </>;
}

type TreePair=[NetworkMap,NetworkMap];
function TreeEditor({data,busy,commit,onDirty,masterId,masterName,fullScreen,toggleFullScreen}:Props & {masterId:string;masterName:string;fullScreen:boolean;toggleFullScreen:()=>void}){
  const read=():TreePair=>[findMap(data,masterId,1)??initialMap(masterId,1),findMap(data,masterId,2)??initialMap(masterId,2)];
  const remote=[signature(findMap(data,masterId,1)),signature(findMap(data,masterId,2))];
  const [expected,setExpected]=useState(remote);
  const [draft,setDraft]=useState<TreePair>(read);
  const [base,setBase]=useState(()=>JSON.stringify(read()));
  const [past,setPast]=useState<TreePair[]>([]),[future,setFuture]=useState<TreePair[]>([]);
  const [popup,setPopup]=useState<{bus:Bus;id:string;edge?:string}|null>(null);
  const [mode,setMode]=useState<"menu"|"valve"|"branch"|"detail">("menu");
  const [description,setDescription]=useState(""),[query,setQuery]=useState(""),[problem,setProblem]=useState(""),[notice,setNotice]=useState("");
  const [collapsed,setCollapsed]=useState<string[]>([]);
  const [direction,setDirection]=useState<"up"|"down">("down");
  const [editing,setEditing]=useState(false);
  const [search,setSearch]=useState("");
  const [hoverEdge,setHoverEdge]=useState("");
  const [camera,setCamera]=useState<Camera>({x:0,y:30,scale:1});
  const [grid,setGrid]=useState(true);
  const svg=useRef<SVGSVGElement>(null),dialog=useRef<HTMLDialogElement>(null);
  const pan=useRef<{x:number;y:number;camera:Camera;moved:boolean}|null>(null);
  const dirty=JSON.stringify(draft)!==base;
  const changed=remote.some((v,i)=>v!==expected[i]);
  const node=popup?draft[popup.bus-1].nodes.find(n=>n.id===popup.id):undefined;
  const unsaved=dirty||!!(node&&((mode==="branch"&&description.trim())||(mode==="detail"&&description.trim()!==(node.description??""))));
  useEffect(()=>{onDirty(unsaved);},[unsaved]);
  function reload(){const next=read();setDraft(next);setBase(JSON.stringify(next));setExpected(remote);setPast([]);setFuture([]);setPopup(null);setProblem("");setNotice("");}
  useEffect(()=>{if(changed&&!unsaved&&!busy)reload();},[remote[0],remote[1],unsaved,busy]);
  useEffect(()=>{if(popup&&dialog.current&&!dialog.current.open)dialog.current.showModal();},[popup]);
  const layout=useMemo(()=>{
    type N=NetworkMap["nodes"][number];
    type P={bus:Bus;node:N;x:number;y:number;branch:boolean;hidden:number};
    const points:P[]=[];let bottom=40;
    for(const map of draft){
      const children=new Map<string,N[]>();for(const n of map.nodes)if(n.parentId)children.set(n.parentId,[...(children.get(n.parentId)??[]),n]);
      const local:P[]=[];
      const count=(n:N):number=>(n.valveId?1:0)+(children.get(n.id)??[]).reduce((a,c)=>a+count(c),0);
      function visit(n:N,x:number,y:number,branch:boolean):number{
        const closed=collapsed.includes(map.bus+":"+n.id);
        local.push({bus:map.bus,node:n,x,y,branch,hidden:closed?count(n):0});
        if(closed)return x+210;
        const cs=children.get(n.id)??[];
        const continuation=cs.find(c=>Math.abs(c.y-n.y)<1);
        let next=x+210;
        const branches=cs.filter(c=>c!==continuation);
        for(const c of branches){
          const sign=c.y<n.y?-1:1;
          const start=local.length;
          const end=visit(c,next,y+sign*135,true)+35;
          const subtree=local.slice(start);
          const shift=sign<0?Math.min(0,y-135-Math.max(...subtree.map(p=>p.y))):Math.max(0,y+135-Math.min(...subtree.map(p=>p.y)));
          for(const p of subtree)p.y+=shift;
          next=end;
        }
        if(continuation)next=visit(continuation,next,y,false);
        return next;
      }
      visit(map.nodes.find(n=>n.id==="root")!,210,0,false);
      const min=Math.min(...local.map(p=>p.y))-65,max=Math.max(...local.map(p=>p.y))+65;
      const offset=bottom-min;for(const p of local)points.push({...p,y:p.y+offset});
      bottom=max+offset+70;
    }
    return points;
  },[draft,collapsed]);
  const roots=layout.filter(p=>p.node.id==="root");
  function fit(){const r=svg.current?.getBoundingClientRect();if(!r)return;const w=Math.max(...layout.map(p=>p.x))+150,h=Math.max(...layout.map(p=>p.y))+85;const scale=Math.max(.15,Math.min(1.2,(r.width-40)/w,(r.height-40)/h));setCamera({x:20,y:20,scale});}
  useEffect(()=>{fit();},[]);
  useEffect(()=>{const el=svg.current;if(!el)return;const wheel=(e:WheelEvent)=>{e.preventDefault();const r=el.getBoundingClientRect();setCamera(c=>zoomCamera(c,{x:e.clientX-r.left,y:e.clientY-r.top},Math.exp(-e.deltaY*.0015)));};el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);},[]);
  const valves=(bus:Bus)=>data.assignments.filter(a=>a.masterId===masterId&&(a.bus??1)===bus).flatMap(a=>{const v=data.valves.find(v=>v.active&&v.id===a.valveId);return v?[{id:v.id,name:v.name,address:a.position,note:v.observation}]:[];});
  const stale=draft.some(m=>m.nodes.some(n=>n.valveId&&!valves(m.bus).some(v=>v.id===n.valveId)));
  function apply(map:NetworkMap){const next=[...draft] as TreePair;next[map.bus-1]=map;setPast(p=>[...p.slice(-99),draft]);setFuture([]);setDraft(next);setPopup(null);setProblem("");setNotice("");}
  function edit(fn:(map:NetworkMap,n:NetworkMap["nodes"][number])=>NetworkMap){if(!popup||!node||busy)return;try{apply(fn(draft[popup.bus-1],node));}catch(e){setProblem(msg(e));}}
  function add(map:NetworkMap,n:NetworkMap["nodes"][number],valveId?:string){
    const newId=id(),edge=map.nodes.find(c=>c.id===popup?.edge);
    let next=map, parent=n;
    if(!valveId&&!edge&&map.nodes.some(c=>c.parentId===n.id&&(direction==="up"?c.y<n.y:c.y>n.y)))throw Error("Já existe uma ramificação nesta direção. Seleciona outro ponto do cabo.");
    if(edge&&!valveId){
      const junction=id();const point={x:(n.x+edge.x)/2,y:(n.y+edge.y)/2};
      next={...next,nodes:[...next.nodes.map(c=>c.id===edge.id?{...c,parentId:junction}:c),{...point,id:junction,parentId:n.id}]};
      parent=next.nodes.find(c=>c.id===junction)!;
    }
    const p=valveId?edge?{x:(n.x+edge.x)/2,y:(n.y+edge.y)/2}:{x:n.x+120,y:n.y}:{x:parent.x+120,y:parent.y+(direction==="up"?-120:120)};
    next={...next,nodes:[...next.nodes,{...p,id:newId,parentId:parent.id}]};
    if(valveId&&edge)next={...next,nodes:next.nodes.map(c=>c.id===edge.id?{...c,parentId:newId}:c)};
    if(valveId)next=attachValve(next,newId,valveId);else if(description.trim())next=describePoint(next,newId,description);
    setCollapsed(c=>c.filter(k=>k!==map.bus+":"+n.id));return next;
  }
  function remove(map:NetworkMap,n:NetworkMap["nodes"][number]){if(!n.parentId)throw Error("Não é possível eliminar a linha.");const ids=new Set([n.id]);let grew=true;while(grew){grew=false;for(const c of map.nodes)if(c.parentId&&ids.has(c.parentId)&&!ids.has(c.id)){ids.add(c.id);grew=true;}}if(map.nodes.some(c=>ids.has(c.id)&&c.valveId))throw Error("Retira primeiro as válvulas desta ramificação.");const nodes=map.nodes.filter(c=>!ids.has(c.id));if(nodes.length<2)throw Error("Mantém pelo menos um ponto na linha.");return {...map,nodes};}
  async function save(){if(busy||changed||stale||!dirty)return;try{const original=JSON.parse(base) as TreePair;const state=await commit((s,actor)=>draft.reduce((acc,m,i)=>signature(m)===signature(original[i])?acc:saveNetworkMap(acc,actor,m,expected[i]),s),true);setExpected([signature(findMap(state,masterId,1)),signature(findMap(state,masterId,2))]);setBase(JSON.stringify(draft));setNotice("Mapa guardado no GitHub.");}catch(e){setProblem(msg(e));}}
  const pv=popup&&node?.valveId?valves(popup.bus).find(v=>v.id===node.valveId):undefined;
  return <>
    <div className="asi-map-toolbar"><div className="asi-map-actions"><button className={editing?"primary":"secondary"} onClick={()=>setEditing(v=>!v)}>{editing?"Modo de consulta":"Editar mapa"}</button><input aria-label="Pesquisar mapa" placeholder="Pesquisar válvula ou zona" value={search} onChange={e=>setSearch(e.target.value)}/><button className="secondary" onClick={()=>setCollapsed(c=>c.length?[]:layout.filter(p=>p.branch).map(p=>p.bus+":"+p.node.id))}>{collapsed.length?"Expandir":"Compactar"}</button><button className="asi-tool" title="Desfazer" disabled={busy||!past.length} onClick={()=>{setFuture(f=>[draft,...f]);setDraft(past[past.length-1]);setPast(p=>p.slice(0,-1));}}><Undo2 size={18}/></button><button className="asi-tool" title="Refazer" disabled={busy||!future.length} onClick={()=>{setPast(p=>[...p,draft]);setDraft(future[0]);setFuture(f=>f.slice(1));}}><Redo2 size={18}/></button><button className="asi-tool" title="Grelha" onClick={()=>setGrid(v=>!v)}><Grid3X3 size={18}/></button></div><button className="asi-tool" title="Ecrã inteiro" onClick={toggleFullScreen}>{fullScreen?<Minimize2 size={18}/>:<Expand size={18}/>}</button><button className="primary asi-map-save" disabled={busy||!dirty||changed||stale} onClick={()=>void save()}><Save size={17}/>Guardar mapa</button></div>
    {(changed||stale||notice||(!popup&&problem))&&<div className="asi-map-notices">{changed&&<div>O mapa remoto foi alterado. <button onClick={()=>{if(!unsaved||confirmDiscard())reload();}}>Atualizar</button></div>}{stale&&<div>Retira as válvulas deslocadas antes de guardar.</div>}{notice}{!popup&&problem}</div>}
    <div className="asi-map-workspace"><div className="asi-map-canvas"><svg ref={svg} className="asi-map-svg" aria-label="Topologia da rede ASi" onPointerDown={e=>{if(e.button!==0)return;pan.current={x:e.clientX,y:e.clientY,camera,moved:false};}} onPointerMove={e=>{const p=pan.current;if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;if(Math.hypot(dx,dy)>5){p.moved=true;setCamera({...p.camera,x:p.camera.x+dx,y:p.camera.y+dy});}}} onPointerUp={()=>{if(pan.current?.moved)window.setTimeout(()=>{pan.current=null;},0);else pan.current=null;}} onPointerLeave={()=>{pan.current=null;}}>
    <defs><pattern id="tree-grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#a5b4c3"/></pattern></defs><rect width="100%" height="100%" fill={grid?"url(#tree-grid)":"transparent"}/><g transform={`translate(${camera.x} ${camera.y}) scale(${camera.scale})`}>
    <rect x="10" y={roots[0].y-35} width="135" height={roots[1].y-roots[0].y+70} rx="8" fill="#102a43"/><text x="77" y={(roots[0].y+roots[1].y)/2} textAnchor="middle" fill="white" fontSize="12">{masterName.slice(0,20)}</text>
    {roots.map(p=><g key={p.bus}><path d={`M145 ${p.y} H${p.x}`} stroke="#e8b44b" strokeWidth="3"/><text x="125" y={p.y-9} fill="white" fontSize="12">L{p.bus}</text></g>)}
    {layout.filter(p=>p.node.parentId).map(p=>{const parent=layout.find(q=>q.bus===p.bus&&q.node.id===p.node.parentId)!;const mid=p.branch?(parent.node.valveId?parent.x+90:parent.x):p.x-105,key=p.bus+":"+p.node.id,d=`M${parent.x} ${parent.y} H${mid} V${p.y} H${p.x}`;return <g key={key} onPointerEnter={()=>setHoverEdge(key)} onPointerLeave={()=>setHoverEdge("")}><path d={d} fill="none" stroke="#e8b44b" strokeWidth="3"/>{p.branch&&parent.node.valveId&&<circle cx={mid} cy={parent.y} r="4.5" fill="#102a43"/>}{editing&&<><path d={`M${mid} ${p.y} H${p.x-18}`} fill="none" stroke="transparent" strokeWidth="28" style={{cursor:"pointer"}} onClick={()=>{if(busy||pan.current?.moved)return;setMode("menu");setDescription("");setQuery("");setProblem("");setPopup({bus:p.bus,id:parent.node.id,edge:p.node.id});}}/>{hoverEdge===key&&<g transform={`translate(${p.x-65} ${p.y})`} style={{cursor:"pointer"}} onClick={()=>{if(busy||pan.current?.moved)return;setMode("menu");setDescription("");setQuery("");setProblem("");setPopup({bus:p.bus,id:parent.node.id,edge:p.node.id});}}><circle r="10" fill="#102a43"/><text y="4" textAnchor="middle" fill="white">+</text></g>}</>}</g>;})}
    {layout.map(p=>{const v=valves(p.bus).find(v=>v.id===p.node.valveId),root=p.node.id==="root",key=p.bus+":"+p.node.id,has=draft[p.bus-1].nodes.some(n=>n.parentId===p.node.id),label=root?"Linha "+p.bus:v?v.address+" · "+v.name:p.node.description??(p.branch?"Ramificação":""),match=!!search.trim()&&label.toLowerCase().includes(search.toLowerCase());return <g key={key} transform={`translate(${p.x} ${p.y})`} style={{cursor:"pointer"}} onClick={()=>{if(busy||pan.current?.moved)return;setMode("detail");setPopup({bus:p.bus,id:p.node.id});setDescription(p.node.description??"");setQuery("");setProblem("");}}>{root?<rect x="-32" y="-17" width="64" height="34" rx="5" fill="#102a43"/>:v||p.node.valveId?<><rect x="-15" y="-15" width="30" height="30" rx="4" fill="white" stroke={match?"#e8b44b":v?"#102a43":"#be443b"} strokeWidth={match?4:1.5}/><path d="M-8 -6L8 6V-6L-8 6Z" fill="none" stroke="#102a43"/></>:(p.branch||draft[p.bus-1].nodes.filter(n=>n.parentId===p.node.id).length>1||!has||p.node.description)?<circle r="5" fill="#102a43"/>:null}<text y={root?4:-23} textAnchor="middle" fill={root?"white":match?"#b17b10":"currentColor"} fontSize="12">{label.slice(0,30)}{p.hidden?" · "+p.hidden:""}</text><title>{label}</title>{editing&&!has&&<g transform="translate(40 0)" onClick={e=>{e.stopPropagation();setMode("menu");setDescription("");setQuery("");setProblem("");setPopup({bus:p.bus,id:p.node.id});}}><circle r="10" fill="#102a43"/><text y="4" textAnchor="middle" fill="white">+</text></g>}{has&&!root&&p.branch&&<g transform="translate(0 30)" onClick={e=>{e.stopPropagation();setCollapsed(c=>c.includes(key)?c.filter(k=>k!==key):[...c,key]);}}><circle r="9" fill="#102a43"/><text y="4" textAnchor="middle" fill="white">{collapsed.includes(key)?"▸":"▾"}</text></g>}</g>;})}</g></svg><div className="asi-map-hint">Arrasta para navegar · Clica num elemento para editar · Organização automática</div><div className="asi-map-zoom"><button className="asi-tool" onClick={()=>setCamera(c=>zoomCamera(c,{x:300,y:200},1/1.2))}><ZoomOut size={18}/></button><span>{Math.round(camera.scale*100)}%</span><button className="asi-tool" onClick={()=>setCamera(c=>zoomCamera(c,{x:300,y:200},1.2))}><ZoomIn size={18}/></button><button className="asi-tool" onClick={fit}><Maximize size={18}/></button></div></div></div>
    {popup&&node&&<dialog ref={dialog} className="asi-point-dialog" onCancel={e=>{e.preventDefault();setPopup(null);}} onClick={e=>{if(e.target===e.currentTarget)setPopup(null);}}><div className="asi-point-content"><header className="asi-point-header"><div><h2>{pv?pv.name:node.id==="root"?"Linha "+popup.bus:"Ramificação"}</h2><p>{masterName} · L{popup.bus}</p></div><button className="icon-button" onClick={()=>setPopup(null)}><X size={19}/></button></header>
    {mode==="menu"&&<><button className="secondary" onClick={()=>setMode("branch")}><GitBranch size={16}/> Adicionar ramificação</button><button className="secondary" onClick={()=>setMode("valve")}>Adicionar válvula</button></>}
    {mode==="branch"&&<><label>Direção<select value={direction} onChange={e=>setDirection(e.target.value==="up"?"up":"down")}><option value="up">Para cima</option><option value="down">Para baixo</option></select></label><label>Descrição da ramificação (opcional)</label><input maxLength={80} autoComplete="off" value={description} onChange={e=>setDescription(e.target.value)}/><button className="primary" disabled={busy} onClick={()=>edit((m,n)=>add(m,n))}>Adicionar ramificação</button></>}
    {mode==="valve"&&<><h3>Válvulas disponíveis</h3><input aria-label="Pesquisar válvulas" autoComplete="off" value={query} onChange={e=>setQuery(e.target.value)}/><div className="asi-point-valves">{valves(popup.bus).filter(v=>!draft[popup.bus-1].nodes.some(n=>n.valveId===v.id)&&(v.address+" "+v.name).toLowerCase().includes(query.toLowerCase())).map(v=><button className="asi-point-valve" key={v.id} disabled={busy} onClick={()=>edit((m,n)=>add(m,n,v.id))}>{v.address} · {v.name}</button>)}</div></>}
    {mode==="detail"&&<>{editing&&<><h3>Derivações neste ponto</h3>{(["up","down"] as const).map(d=>{const occupied=draft[popup.bus-1].nodes.some(c=>c.parentId===node.id&&(d==="up"?c.y<node.y:c.y>node.y));return <button key={d} className="secondary" disabled={busy||occupied} onClick={()=>{setDirection(d);setDescription("");setMode("branch");}}>{d==="up"?"↑ Superior":"↓ Inferior"} · {occupied?"Existente":"Adicionar ramificação"}</button>;})}</>}{editing&&node.parentId&&!node.valveId&&<><label>Descrição</label><input maxLength={80} value={description} onChange={e=>setDescription(e.target.value)}/><button className="secondary" onClick={()=>edit((m,n)=>describePoint(m,n.id,description))}>Aplicar descrição</button><button className="secondary" onClick={()=>edit(remove)}><Trash2 size={16}/>Eliminar ramificação</button></>}{node.valveId&&<><p>{pv?.address} · {pv?.note}</p>{editing&&<button className="secondary" onClick={()=>edit((m,n)=>removeValveFromMap(m,n.id))}>Retirar válvula do mapa</button>}<details><summary>Histórico da válvula</summary>{data.history.filter(h=>h.valveId===node.valveId).sort((a,b)=>b.date.localeCompare(a.date)).map(h=><p key={h.id}>{new Date(h.date).toLocaleString("pt-PT")} · {h.operation} · {h.observation}</p>)}</details></>}</>}
    {problem&&<p role="alert">{problem}</p>}</div></dialog>}
    <div className="asi-map-footer"><span>{masterName} · L1 / L2</span><span>{dirty?"Alterações por guardar":"Esquema sem escala real"}</span></div>
  </>;
}
