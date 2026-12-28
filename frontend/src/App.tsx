import * as React from "react";
import "./masters.css";
import { useEffect, useMemo, useState } from "react";
import { Plus, Search, Building2, History, Network, X } from "lucide-react";

type Valve = { id: string; name: string; note: string; updatedAt: string };
type Master = { id: string; name: string; location: string; ip: string; company: string; note: string; positions: Record<string, Valve> };
type HistoryEntry = { company?: string; id: string; valveId: string; valveName: string; date: string; master: string; masterId: string; line: string; position: string; operation: string; observation: string };
const positions = (line: "A" | "B") => Array.from({ length: 31 }, (_, i) => `${i + 1}${line}`);
const initialMasters: Master[] = [{
  id: "demo-1", name: "Master ASi 01", location: "Exemplo — por configurar", ip: "192.168.0.10", company: "RNM", note: "Dados demonstrativos; substituir pelos dados reais.", positions: {
    "1A": { id: "v-1", name: "Válvula exemplo 01", note: "Exemplo de observação", updatedAt: new Date().toISOString() },
    "12B": { id: "v-2", name: "Válvula exemplo 02", note: "", updatedAt: new Date().toISOString() }
  }
}];
function MasterHistory({ masterId, history }: { masterId: string; history: HistoryEntry[] }) {
  const [expanded, setExpanded] = useState(false);
  const entries = history.filter(h => h.masterId === masterId && !h.valveId);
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
export default function App() {
  const [masters, setMasters] = useState<Master[]>(() => { try { const saved = localStorage.getItem("rnm-valve-masters"); return saved ? JSON.parse(saved) as Master[] : initialMasters; } catch { return initialMasters; } });
  const [page, setPage] = useState<"main" | "masters" | "history" | "companies">("main");
  const [expandedCompanies,setExpandedCompanies]=useState<string[]>([]);
  const [companyNames,setCompanyNames] = useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("rnm-companies")??"[]")}catch{return []}});
  const [companyDraft,setCompanyDraft] = useState("");
  const [companyModal,setCompanyModal] = useState(false);
  useEffect(()=>{localStorage.setItem("rnm-companies",JSON.stringify(companyNames))},[companyNames]);
  const [adminOpen,setAdminOpen]=useState(false);
  const [adminToken,setAdminToken]=useState("");
  const [adminVerified,setAdminVerified]=useState(false);
  const [adminError,setAdminError]=useState("");
  const [adminLogin,setAdminLogin]=useState("");
  async function loginAdmin(e:React.FormEvent){e.preventDefault();setAdminError("");try{const headers={Authorization:"Bearer "+adminToken.trim(),Accept:"application/vnd.github+json"};const [userRes,repoRes]=await Promise.all([fetch("https://api.github.com/user",{headers,cache:"no-store"}),fetch("https://api.github.com/repos/ezequielplay13/RNM-Valve-Manager",{headers,cache:"no-store"})]);const user=await userRes.json();const data=await repoRes.json();if(!userRes.ok||!repoRes.ok||typeof user.login!=="string"||data.permissions?.admin!==true)throw Error("Acesso reservado ao administrador do repositório.");setAdminLogin(user.login);setAdminVerified(true);setAdminOpen(false);setPage("companies");}catch{setAdminLogin("");setAdminVerified(false);setAdminError("Não foi possível confirmar a conta GitHub e as permissões de administrador.");}finally{setAdminToken("");}}
  const [company, setCompany] = useState("RNM");
  const [bus, setBus] = useState(1);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState("demo-1");
  const [searchOpen,setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<"master" | "valve" | null>(null);
  const [valveHistoryOpen,setValveHistoryOpen]=useState(false);
  const [transferOpen,setTransferOpen]=useState(false);
  const [removeOpen,setRemoveOpen]=useState(false);
  const [removeText,setRemoveText]=useState("");
  const [slot, setSlot] = useState("");
  const [masterForm, setMasterForm] = useState({ name: "", location: "", ip: "", company: "", note: "" });
  const [valveForm, setValveForm] = useState({ name: "", note: "" });
  const [history, setHistory] = useState<HistoryEntry[]>(() => { try { return JSON.parse(localStorage.getItem("rnm-valve-history") ?? "[]") as HistoryEntry[]; } catch { return []; } });
  const [masterEditing, setMasterEditing] = useState(false);
  const [moveTargetMaster, setMoveTargetMaster] = useState("");
  const [moveTargetPosition, setMoveTargetPosition] = useState("1A");
  const [moveTargetLine,setMoveTargetLine]=useState("1");
  const [historyValveId, setHistoryValveId] = useState<string | null>(null);
  useEffect(() => { localStorage.setItem("rnm-valve-masters", JSON.stringify(masters)); }, [masters]);
  useEffect(() => { localStorage.setItem("rnm-valve-history", JSON.stringify(history)); }, [history]);
  const current = masters.find(m => m.id === selected) ?? masters[0];
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = useMemo(() => masters.filter(m => !normalizedQuery || `${m.name} ${m.location} ${m.ip} ${m.company}`.toLowerCase().includes(normalizedQuery)), [masters, normalizedQuery]);
  const valveSearchResults = useMemo(() => masters.filter(m=>m.company===company).flatMap(m => Object.entries(m.positions).map(([position, valve]) => ({ master: m, position, valve }))).filter(x => !normalizedQuery || `${x.valve.name} ${x.valve.note} ${x.master.name} ${x.master.location} ${x.position}`.toLowerCase().includes(normalizedQuery)), [masters, normalizedQuery, company]);
  const [historySearchOpen,setHistorySearchOpen]=useState(false);
  const [historyQuery,setHistoryQuery]=useState("");
  const visibleHistory = history.filter(h => (!historyQuery.trim() || `${h.date} ${h.master} ${h.line} ${h.operation} ${h.observation} ${h.valveName} ${h.position}`.toLocaleLowerCase().includes(historyQuery.trim().toLocaleLowerCase())) && (h.company ? h.company===company : masters.some(m=>m.id===h.masterId&&m.company===company)) && (!historyValveId || h.valveId === historyValveId));
  const count = (m: Master) => Object.keys(m.positions).length;
  const companies = [...new Set([...companyNames,...masters.map(m => m.company || "Sem empresa")])].sort((a,b)=>a.localeCompare(b,"pt"));
  function addCompany(e: React.FormEvent){e.preventDefault();if(!adminVerified)return;const name=companyDraft.trim();if(!name)return;if(companies.some(c=>c.toLocaleLowerCase()===name.toLocaleLowerCase())){window.alert("Esta empresa já existe.");return;}setCompanyNames(old=>[...old,name]);setCompany(name);setCompanyDraft("");setCompanyModal(false);}
  function removeCompany(name:string){if(!adminVerified)return;if(masters.some(m=>(m.company||"Sem empresa")===name)){window.alert("Não é possível eliminar uma empresa com Masters associados.");return;}if(!window.confirm("Eliminar a empresa "+name+"?"))return;setCompanyNames(old=>old.filter(c=>c!==name));if(company===name)setCompany("");}
  const activeCompany = companies.includes(company) ? company : companies[0] ?? "";
  const free = (m: Master, line: number) => 62 - Object.keys(m.positions).filter(p => line === 2 ? p.startsWith("2:") : !p.includes(":")).length;
  const address = (p: string) => p.replace(/^2:/, "");
  const busName = (p: string) => p.startsWith("2:") ? "2" : "1";
  const allSlots = [...positions("A"), ...positions("B"), ...positions("A").map(p=>"2:"+p), ...positions("B").map(p=>"2:"+p)];
  const available = (m: Master) => allSlots.filter(p=>!m.positions[p]);
  const openDetail = (m: Master) => { setSelected(m.id); setBus(1); setDetailOpen(true); };
  function saveMaster(e: React.FormEvent) {
    e.preventDefault();
    const ipParts=masterForm.ip.split(".");if(masterForm.ip && (ipParts.length!==4 || ipParts.some(p=>!/^\d{1,3}$/.test(p)||Number(p)>255))){window.alert("Introduz um endereço IPv4 válido (quatro grupos de 0 a 255).");return;}
    if (masterEditing && current) {
      const date = new Date().toLocaleString("pt-PT");
      const changes: { field: "location" | "ip" | "name" | "note"; operation: string }[] = [
        { field: "location", operation: "Alteração de localização" },
        { field: "ip", operation: "Alteração de IP" },
        { field: "name", operation: "Alteração do nome do Master" },
        { field: "note", operation: "Alteração de observações do Master" }
      ];
      const entries: HistoryEntry[] = changes.filter(({field}) => current[field] !== masterForm[field]).map(({field, operation}) => ({
        id: crypto.randomUUID(), valveId: "", valveName: "", date, master: masterForm.name, masterId: current.id,
        company: current.company, line: "—", position: "", operation,
        observation: "Anterior: " + (current[field] || "—") + "\nNovo: " + (masterForm[field] || "—")
      }));
      setMasters(old => old.map(m => m.id === current.id ? { ...m, ...masterForm } : m));
      if (entries.length) setHistory(old => [...entries, ...old]);
    } else {
      const m: Master = { ...masterForm, id: crypto.randomUUID(), positions: {} };
      setMasters(old => [...old, m]); setHistory(old => [{id:crypto.randomUUID(),valveId:"",valveName:"",date:new Date().toLocaleString("pt-PT"),master:m.name,masterId:m.id,line:"—",position:"",operation:"Criação de Master",observation:m.note,company:m.company},...old]); setSelected(m.id); setCompany(m.company || "Sem empresa");
    }
    setCompany(masterForm.company || "Sem empresa"); setMasterEditing(false); setModal(null);
    setMasterForm({ name: "", location: "", ip: "", company: "", note: "" });
  }
  function openValve(position: string, master: Master = current) { setValveHistoryOpen(false);setTransferOpen(false);setRemoveOpen(false);setRemoveText(""); setSelected(master.id); setSlot(position); setValveForm({ name: master.positions[position]?.name ?? (master.company.trim().toUpperCase()==="RNM"?"V__[__,___]":""), note: master.positions[position]?.note ?? "" }); setMoveTargetMaster(master.id); setMoveTargetLine(busName(available(master)[0] ?? "")); setMoveTargetPosition(available(master)[0] ?? ""); setModal("valve"); }
  function editMaster() { if (!current) return; setMasterForm({ name: current.name, location: current.location, ip: current.ip, company: current.company, note: current.note }); setMasterEditing(true); setModal("master"); }
  function moveValve() {
    const valve = current.positions[slot]; if (!valve) return;
    const destination = masters.find(m => m.id === moveTargetMaster); if (!destination || destination.company !== current.company) return;
    const targetKey = moveTargetPosition;
    if (!targetKey || destination.positions[targetKey]) { window.alert("A posição selecionada já está ocupada."); return; }
    const now = new Date();
    setMasters(old => old.map(m => {
      if (current.id === destination.id && m.id === current.id) {
        const next = { ...m.positions }; delete next[slot]; next[targetKey] = valve; return { ...m, positions: next };
      }
      if (m.id === current.id) { const next = { ...m.positions }; delete next[slot]; return { ...m, positions: next }; }
      if (m.id === destination.id) return { ...m, positions: { ...m.positions, [targetKey]: valve } };
      return m;
    }));
    setHistory(old => [{ id: crypto.randomUUID(), valveId: valve.id, valveName: valve.name, date: now.toLocaleString("pt-PT"), master: destination.name, masterId: destination.id, line: busName(targetKey), position: targetKey, operation: `Transferência para ${address(targetKey)}`, observation: valve.note }, ...old]);
    setSelected(destination.id); setCompany(destination.company || "Sem empresa"); setBus(Number(busName(targetKey))); setTransferOpen(false);setModal(null);
  }
  function saveValve(e: React.FormEvent) {
    e.preventDefault(); const previous = current.positions[slot];
    if(current.company.trim().toUpperCase()==="RNM" && !/^V(?:[A-Z]{1,2}|[0-9])\[[0-9]{1,2},[0-9]{1,3}\]$/.test(valveForm.name.replace(/_/g,"").trim().toUpperCase())){window.alert("Formato inválido. Exemplos: VR[1,25], VLG[84,299], V6[2,105].");return;}
    const now = new Date();
    const next = { id: previous?.id ?? crypto.randomUUID(), name: current.company.trim().toUpperCase()==="RNM"?valveForm.name.replace(/_/g,"").trim().toUpperCase():valveForm.name.trim(), note: valveForm.note.trim(), updatedAt: now.toISOString() };
    setMasters(old => old.map(m => m.id === current.id ? { ...m, positions: { ...m.positions, [slot]: next } } : m));
    setHistory(old => [{ id: crypto.randomUUID(), valveId: next.id, valveName: next.name, date: now.toLocaleString("pt-PT"), master: current.name, masterId: current.id, line: busName(slot), position: slot, operation: previous ? `Atualização em ${address(slot)}` : `Instalação em ${address(slot)}`, observation: next.note }, ...old]);
    setModal(null);
  }
  function deleteMaster(target: Master) {
    if (!adminVerified || !target) return;
    if (count(target) > 0) { window.alert("Não é possível eliminar um Master com válvulas instaladas. Transfere ou remove primeiro as válvulas."); return; }
    if (!window.confirm(`Eliminar o Master ${target.name}?`)) return;
    const remaining = masters.filter(m => m.id !== target.id);
    setHistory(old=>[{id:crypto.randomUUID(),valveId:"",valveName:"",date:new Date().toLocaleString("pt-PT"),master:target.name,masterId:target.id,company:target.company,line:"—",position:"",operation:"Eliminação de Master",observation:target.note},...old]); setMasters(remaining); setSelected(remaining[0]?.id ?? ""); setDetailOpen(false); setModal(null);
  }
  function removeValve() {
    if(removeText.trim().toLowerCase()!=="remover")return;
    setRemoveOpen(false);
    const valve = current.positions[slot]; if (!valve) return;
    const now = new Date();
    setMasters(old => old.map(m => m.id === current.id ? { ...m, positions: Object.fromEntries(Object.entries(m.positions).filter(([p]) => p !== slot)) } : m));
    setHistory(old => [{ id: crypto.randomUUID(), valveId: valve.id, valveName: valve.name, date: now.toLocaleString("pt-PT"), master: current.name, masterId: current.id, line: busName(slot), position: slot, operation: `Remoção de ${address(slot)}`, observation: valve.note }, ...old]);
    setModal(null);
  }
  if(page==="main")return <div style={{maxWidth:960,margin:"60px auto",padding:24}}><div className="panel" style={{padding:32,textAlign:"center",background:"#003049",color:"white"}}><h1>RNM Valve Manager</h1><p>Gestão de Masters ASi</p></div><h2>Selecionar empresa</h2><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:16}}>{companies.filter(c=>c!=="Sem empresa").map(name=><button key={name} className="secondary" style={{minHeight:110,fontSize:18}} onClick={()=>{setCompany(name);setQuery("");setSearchOpen(false);setHistoryValveId(null);setHistoryQuery("");setHistorySearchOpen(false);setPage("masters");}}><Building2 size={28}/>{name}</button>)}<button className="secondary" style={{minHeight:110,fontSize:18}} onClick={()=>{setAdminError("");setAdminOpen(true);}}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="7" y="2" width="10" height="7" rx="1"/><path d="M12 9v3M9 12h6M2 13h20M4 13v9M20 13v9M4 16h16M15 16v6M15 19h5"/></svg>Administrador</button></div>{adminOpen&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget){setAdminOpen(false);setAdminToken("");setAdminError("");}}}><div className="modal"><div className="modal-head"><h2>Administrador</h2><button className="icon-button" onClick={()=>{setAdminOpen(false);setAdminToken("");}}><X size={18}/></button></div><form autoComplete="off" onSubmit={loginAdmin}><label>Token pessoal GitHub<input type="password" autoComplete="off" required value={adminToken} onChange={e=>setAdminToken(e.target.value)}/></label><p>Utiliza o token pessoal da tua conta GitHub. É necessário ter permissões de administrador do repositório.</p>{adminError&&<p role="alert">{adminError}</p>}<button className="primary">Entrar</button></form></div></div>}</div>;
  return <div className="app-shell">
    <aside className="sidebar"><button type="button" className="brand" title="Voltar à Main" aria-label="Voltar à página principal" style={{background:"transparent",border:0,color:"inherit",textAlign:"left",cursor:"pointer",font:"inherit",width:"100%"}} onClick={()=>{setPage("main");setAdminVerified(false);setAdminLogin("");setDetailOpen(false);setModal(null);setCompanyModal(false);setAdminOpen(false);}}><div className="brand-mark">RNM</div><div><b>Valve Manager</b><small>AS-i · Gestão industrial</small></div></button>{!adminVerified&&<span className="active-company-name" style={{borderLeft:"1px solid #ffffff40",paddingLeft:16,marginRight:12,fontSize:17,fontWeight:700,color:"#fff"}}>{activeCompany}</span>}
      <div className="nav-label">GESTÃO</div>{!adminVerified&&<button className={`nav ${page==="masters"?"active":""}`} onClick={()=>setPage("masters")}><Network size={18}/> Master ASi</button>}{adminVerified&&<button className={`nav ${page==="companies"?"active":""}`} onClick={()=>setPage("companies")}><Building2 size={18}/> Empresas</button>}{!adminVerified&&<button className={`nav ${page==="history"?"active":""}`} onClick={()=>{setHistoryValveId(null);setPage("history");}}><History size={18}/> Histórico</button>}
      <div className="sidebar-bottom">{adminVerified&&<small>Administrador: {adminLogin} <button type="button" className="nav" onClick={()=>{setAdminVerified(false);setAdminLogin("");setAdminToken("");setCompanyModal(false);setPage("main");}}>Terminar sessão</button></small>}<div className="connection"><span/> Ambiente de demonstração</div><small>RNM Valve Manager · v0.1.0</small></div>
    </aside>
    <main className="main"><header className="topbar"><div><span className="eyebrow">OPERAÇÕES / AUTOMAÇÃO</span><h1>{page==="masters"?"Master ASi":page==="companies"?"Empresas":"Histórico"}</h1></div>{page==="masters" && <button disabled={!activeCompany || activeCompany==="Sem empresa"} className="primary" onClick={() => { setMasterEditing(false); setMasterForm({ name: "", location: "", ip: "", company: activeCompany === "Sem empresa" ? "" : activeCompany, note: "" }); setModal("master"); }}><Plus size={17}/> Novo Master</button>}{page==="companies"&&adminVerified&&<button className="primary" onClick={()=>{setCompanyDraft("");setCompanyModal(true)}}><Plus size={17}/> Nova Empresa</button>}</header>
      
      {page==="masters" && <section className="panel company-masters">
        <div className="company-controls"><div className="master-search-control"><button className="icon-button" aria-label="Pesquisar" title="Pesquisar" onClick={()=>{setSearchOpen(!searchOpen);if(searchOpen)setQuery("");}}><Search size={20}/></button>{searchOpen&&<div className="search"><input autoComplete="off" spellCheck={false} autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="Pesquisar Master, localização ou IP" onKeyDown={e=>{if(e.key==="Escape"){setSearchOpen(false);setQuery("");}}}/></div>}</div></div>
        <div className="history-table-wrap"><table className="history-table master-table"><thead><tr><th>Nome</th><th>Localização</th><th>IP</th><th>Endereços livres L1</th><th>Endereços livres L2</th></tr></thead><tbody>{filtered.filter(m=>(m.company || "Sem empresa")===(companies.includes(company)?company:companies[0])).map(m=><tr key={m.id} tabIndex={0} onKeyDown={e=>{if(e.key==="Enter")openDetail(m)}} onClick={()=>openDetail(m)}><td><b>{m.name}</b></td><td>{m.location}</td><td>{m.ip}</td><td>{free(m,1)}</td><td>{free(m,2)}</td></tr>)}</tbody></table></div>
        {normalizedQuery && <div className="global-search-results">{valveSearchResults.map(({master,position,valve})=><button key={valve.id} className="search-valve-result" onClick={()=>{openDetail(master);setBus(Number(busName(position)));openValve(position,master);}}><b>{valve.name}</b><small>{master.name} · L{busName(position)} · {address(position)}</small></button>)}</div>}
      </section>}
      {detailOpen && current && <div className="overlay master-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setDetailOpen(false)}}><div className="modal master-popup" role="dialog" aria-modal="true" aria-label={current.name}>
      <div className="modal-head"><h2>{current.name}</h2><button className="icon-button" aria-label="Fechar" onClick={()=>setDetailOpen(false)}><X size={18}/></button></div>
      <div className="master-popup-body"><div className="master-popup-facts"><div><small>Empresa</small><b>{current.company || "—"}</b></div><div><small>Localização</small><b>{current.location}</b></div><div><small>IP</small><b>{current.ip || "—"}</b></div></div>
      <div className="bus-tabs">{[1,2].map(n=><button key={n} className={bus===n?"chosen":""} onClick={()=>setBus(n)}>Linha {n}</button>)}</div>
      <div className="line-title"><h3>Linha {bus}</h3><span>{free(current,bus)} de 62 endereços livres</span></div>
      <div className="address-scroll">{[0,16].map(offset=><div key={offset} className="address-grid" style={{gridTemplateColumns:"26px repeat(16,minmax(36px,1fr))"}}><span/>{Array.from({length:Math.min(16,31-offset)},(_,i)=><span className="address-number" key={i}>{offset+i+1}</span>)}{offset===16&&<span/>}{(["A","B"] as const).map(letter=><div className="address-row" key={letter}><span className="address-letter">{letter}</span>{Array.from({length:Math.min(16,31-offset)},(_,i)=>{const p=(bus===2?"2:":"")+(offset+i+1)+letter;const v=current.positions[p];return <button key={p} className={"address-cell "+(v?"associated":"")} title={v?v.name:address(p)+" livre"} aria-label={address(p)+(v?" "+v.name:" livre")} onClick={()=>openValve(p)}>{v&&<svg viewBox="0 0 24 30" width="24" height="30"><path d="M12 1v10m0 8v10M5 10l7 11" stroke="currentColor" fill="none" strokeWidth="1.5"/></svg>}</button>})}{offset===16&&<span/>}</div>)}</div>)}</div>
      <div className="address-legend"><span><i/> Livre</span><span><i className="associated"/> Válvula associada</span></div>{current.note&&<p>{current.note}</p>}</div>
      <div className="master-popup-footer"><button className="secondary" onClick={()=>setDetailOpen(false)}>Fechar</button><button className="primary" onClick={editMaster}>Editar Master</button></div><div style={{padding:"0 20px 20px"}}><MasterHistory key={current.id} masterId={current.id} history={history}/></div></div></div>}
      {page==="companies" && adminVerified && <section className="panel company-masters admin-company-panel"><div className="history-table-wrap"><table className="history-table admin-company-table"><colgroup><col style={{width:"32%"}}/><col style={{width:"24%"}}/><col style={{width:"18%"}}/><col style={{width:"14%"}}/><col style={{width:"12%"}}/></colgroup><thead><tr><th>Empresa</th><th>N.º de Masters</th><th colSpan={2}></th><th>Ações</th></tr></thead><tbody>{companies.map(name=>{const items=masters.filter(m=>(m.company||"Sem empresa")===name);const expanded=expandedCompanies.includes(name);return <React.Fragment key={name}><tr className="admin-company-row" onClick={()=>setExpandedCompanies(old=>old.includes(name)?old.filter(n=>n!==name):[...old,name])}><td><button type="button" className="admin-company-toggle" aria-expanded={expanded}><svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{transform:expanded?"rotate(90deg)":"none"}}><path d="M6 3.5L10.5 8L6 12.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round"/></svg>{name}</button></td><td>{items.length}</td><td colSpan={2}></td><td><button className="danger" disabled={items.length>0} onClick={e=>{e.stopPropagation();removeCompany(name)}}>Eliminar</button></td></tr>{expanded&&<React.Fragment>{items.length===0?<tr className="admin-master-row"><td colSpan={5}>Ainda não existem Masters nesta empresa.</td></tr>:<React.Fragment><tr className="admin-master-heading"><th>Nome</th><th>Localização</th><th>IP</th><th>Válvulas associadas</th><th>Ações</th></tr>{items.map(m=><tr className="admin-master-row" key={m.id}><td>{m.name}</td><td>{m.location}</td><td>{m.ip}</td><td>{count(m)}</td><td><button className="danger" disabled={count(m)>0} title={count(m)>0?"Remove ou transfere primeiro as válvulas":"Eliminar Master"} onClick={()=>deleteMaster(m)}>Eliminar</button></td></tr>)}</React.Fragment>}</React.Fragment>}</React.Fragment>})}</tbody></table></div>{companies.length===0&&<p className="empty">Ainda não existem empresas.</p>}</section>}
      {page==="history" && <section className="panel history-panel" id="history"><div className="company-controls"><div className="master-search-control"><button className="icon-button" aria-label="Pesquisar histórico" title="Pesquisar histórico" onClick={()=>{setHistorySearchOpen(!historySearchOpen);if(historySearchOpen)setHistoryQuery("");}}><Search size={20}/></button>{historySearchOpen&&<div className="search"><input autoComplete="off" spellCheck={false} autoFocus value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder="Pesquisar histórico" onKeyDown={e=>{if(e.key==="Escape"){setHistorySearchOpen(false);setHistoryQuery("");}}}/></div>}</div></div>{historyValveId && <div className="history-tools"><button className="secondary" onClick={()=>setHistoryValveId(null)}>Ver todo o histórico</button></div>}
        {visibleHistory.length===0?<div className="empty-history">Ainda não existem movimentos para esta seleção.</div>:<div className="history-table-wrap"><table className="history-table"><thead><tr><th>Data</th><th>Master</th><th>Linha</th><th>Operação</th><th>Observação</th></tr></thead><tbody>{visibleHistory.map(h=><tr key={h.id}><td>{h.date}</td><td>{h.master}</td><td><span className="line-chip">{h.line}</span></td><td>{h.operation}</td><td className="observation-cell">{h.observation || "—"}</td></tr>)}</tbody></table></div>}
      </section>}
    </main>
    {companyModal && <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setCompanyModal(false)}}><div className="modal"><div className="modal-head"><h2>Nova Empresa</h2><button className="icon-button" onClick={()=>setCompanyModal(false)} aria-label="Fechar"><X size={18}/></button></div><form autoComplete="off" onSubmit={addCompany}><label>Nome da empresa<input autoComplete="off" spellCheck={false} required autoFocus value={companyDraft} onChange={e=>setCompanyDraft(e.target.value)}/></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setCompanyModal(false)}>Cancelar</button><button className="primary">Guardar Empresa</button></div></form></div></div>}
    {modal && <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null)}}><div className="modal"><div className="modal-head"><div><span className="eyebrow">{modal==="master"?"INFRAESTRUTURA":"POSIÇÃO "+slot}</span><h2>{modal==="master"?(masterEditing?"Editar Master":"Adicionar Master"):"Válvula "+(current.positions[slot]?"— editar":"— novo registo")}</h2></div><button className="icon-button" onClick={()=>setModal(null)}><X size={18}/></button></div>
      {modal==="master"?<form autoComplete="off" onSubmit={saveMaster}><label>Nome do Master<input autoComplete="off" spellCheck={false} required value={masterForm.name} onChange={e=>setMasterForm({...masterForm,name:e.target.value})} placeholder="Ex.: Master ASi 02"/></label><label>Localização<input autoComplete="off" spellCheck={false} required value={masterForm.location} onChange={e=>setMasterForm({...masterForm,location:e.target.value})} placeholder="Ex.: Linha de enchimento"/></label><label>Endereço IP<input autoComplete="off" spellCheck={false} inputMode="decimal" maxLength={15} value={masterForm.ip} onChange={e=>{const raw=e.target.value.replace(/[^0-9.]/g,"");if(raw.length<masterForm.ip.length){setMasterForm({...masterForm,ip:raw});return;}const parts=raw.split(".");if(parts.length>4)return;const last=parts[parts.length-1];if(last.length>3){if(parts.length===4)return;parts[parts.length-1]=last.slice(0,3);parts.push(last.slice(3));}if(parts.length<4&&parts[parts.length-1].length===3)parts.push("");if(parts.some(p=>p.length>3||Number(p)>255))return;setMasterForm({...masterForm,ip:parts.join(".")});}} placeholder="___.___.___.___"/></label><label>Observações <span>(opcional)</span><textarea autoComplete="off" spellCheck={false} value={masterForm.note} onChange={e=>setMasterForm({...masterForm,note:e.target.value})}/></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>{setModal(null);setMasterEditing(false);}}>Cancelar</button><button className="primary">Guardar Master</button></div>{masterEditing && current && <MasterHistory key={current.id} masterId={current.id} history={history}/>}</form>:<form autoComplete="off" onSubmit={saveValve}><label>Nome da válvula{current.company.trim().toUpperCase()==="RNM"?<input autoComplete="off" spellCheck={false} required value={valveForm.name} onFocus={e=>{const el=e.currentTarget;const match=/^V([A-Z]{1,2}|[0-9])\[([0-9]{1,2}),([0-9]{1,3})\]$/.exec(valveForm.name);if(match)setValveForm({...valveForm,name:"V"+match[1].padEnd(2,"_")+"["+match[2].padEnd(2,"_")+","+match[3].padEnd(3,"_")+"]"});requestAnimationFrame(()=>el.setSelectionRange(1,1));}} onChange={()=>{}} onKeyDown={e=>{const el=e.currentTarget;const slots=[1,2,4,5,7,8,9];const pos=el.selectionStart??1;const chars=(/^V[A-Z0-9_]{2}\[[0-9_]{2},[0-9_]{3}\]$/.test(valveForm.name)?valveForm.name:"V__[__,___]").split("");let target=slots.find(p=>p>=pos);if(e.key==="Backspace"){e.preventDefault();target=[...slots].reverse().find(p=>p<pos)??1;chars[target]="_";}else if(e.key==="Delete"){e.preventDefault();if(target===undefined)return;chars[target]="_";}else if(e.key===","||e.key==="["){e.preventDefault();target=e.key==="["?4:7;}else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();if(target===undefined)return;const k=e.key.toUpperCase();if(target<=2){if(!/^[A-Z0-9]$/.test(k))return;if(/^[0-9]$/.test(k)){chars[1]=k;chars[2]="_";target=4;}else{if(target===2&&/[0-9]/.test(chars[1]))return;chars[target]=k;target=slots.find(p=>p>target!)??10;}}else{if(!/^[0-9]$/.test(k))return;chars[target]=k;target=slots.find(p=>p>target!)??10;}}else return;setValveForm({...valveForm,name:chars.join("")});const next=target??10;requestAnimationFrame(()=>el.setSelectionRange(next,next));}} onPaste={e=>{e.preventDefault();const v=e.clipboardData.getData("text").trim().toUpperCase();const m=/^V([A-Z]{1,2}|[0-9])\[([0-9]{1,2}),([0-9]{1,3})\]$/.exec(v);if(m)setValveForm({...valveForm,name:"V"+m[1].padEnd(2,"_")+"["+m[2].padEnd(2,"_")+","+m[3].padEnd(3,"_")+"]"});}} placeholder="V__[__,___]"/>:<input autoComplete="off" spellCheck={false} required value={valveForm.name} onChange={e=>setValveForm({...valveForm,name:e.target.value})} placeholder="Identificação da válvula"/>}</label><label>Observações <span>(opcional)</span><textarea autoComplete="off" spellCheck={false} value={valveForm.note} onChange={e=>setValveForm({...valveForm,note:e.target.value})} placeholder="Informação adicional"/></label><div className="modal-actions">{current.positions[slot]&&<button type="button" className="danger" onClick={()=>{setRemoveText("");setRemoveOpen(true);}}>Remover</button>}{current.positions[slot]&&<button type="button" className="secondary" onClick={()=>setTransferOpen(true)}>Transferir válvula</button>}<button className="primary">Guardar válvula</button></div>{current.positions[slot]&&<section style={{marginTop:14}}><button type="button" aria-expanded={valveHistoryOpen} onClick={()=>setValveHistoryOpen(!valveHistoryOpen)} style={{display:"block",border:0,background:"transparent",padding:"0 0 9px",color:"#007b80",font:"inherit",fontWeight:700,cursor:"pointer"}}>{valveHistoryOpen?"▼":"▶"} Histórico ({history.filter(h=>h.valveId===current.positions[slot].id).length})</button>{valveHistoryOpen&&<div style={{maxHeight:280,overflowY:"auto",borderTop:"1px solid #e1e4e6"}}>{history.filter(h=>h.valveId===current.positions[slot].id).map(h=><article key={h.id} style={{padding:"12px 0",borderBottom:"1px solid #e1e4e6",display:"grid",gap:4,fontSize:13}}><b style={{color:"#142b3b",fontSize:14}}>{h.operation}</b><time style={{color:"#718391"}}>{h.date}</time><div>{h.master} · Linha {h.line} · {address(h.position)}</div>{h.observation&&<div style={{color:"#60727c",whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{h.observation}</div>}</article>)}{!history.some(h=>h.valveId===current.positions[slot].id)&&<p style={{color:"#718391",fontSize:13}}>Sem histórico.</p>}</div>}</section>}<p className="demo-warning">Os dados desta demonstração ficam guardados apenas neste browser. Ainda não são partilhados com outros utilizadores.</p></form>}
    </div></div>}
{modal==="valve" && transferOpen && current.positions[slot] && <div className="overlay" style={{zIndex:60}} onMouseDown={e=>{if(e.target===e.currentTarget)setTransferOpen(false);}}><div className="modal"><div className="modal-head"><h2>Transferir válvula</h2><button className="icon-button" onClick={()=>setTransferOpen(false)}><X size={18}/></button></div><div className="move-box"><b>Transferir válvula</b><label>Master de destino<select value={moveTargetMaster} onChange={e=>{setMoveTargetMaster(e.target.value);const dest=masters.find(m=>m.id===e.target.value)!;const first=available(dest).find(p=>busName(p)===moveTargetLine)??available(dest)[0]??"";setMoveTargetLine(busName(first));setMoveTargetPosition(first);}}>{masters.filter(m=>m.company===current.company).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}><label>Linha<select value={moveTargetLine} onChange={e=>{const line=e.target.value;setMoveTargetLine(line);setMoveTargetPosition(available(masters.find(m=>m.id===moveTargetMaster)??current).find(p=>busName(p)===line)??"");}}><option value="1">Linha 1</option><option value="2">Linha 2</option></select></label><label>Endereço<select value={moveTargetPosition} onChange={e=>setMoveTargetPosition(e.target.value)}>{!moveTargetPosition&&<option value="">Sem endereços livres</option>}{available(masters.find(m=>m.id===moveTargetMaster)??current).filter(p=>busName(p)===moveTargetLine).map(p=><option key={p} value={p}>{address(p)}</option>)}</select></label></div><button type="button" className="secondary" disabled={!moveTargetPosition} onClick={moveValve}>Transferir válvula</button></div></div></div>}{modal==="valve"&&removeOpen&&<div className="overlay" style={{zIndex:61}} onMouseDown={e=>{if(e.target===e.currentTarget){setRemoveOpen(false);setRemoveText("");}}}><div className="modal"><div className="modal-head"><h2>Remover válvula</h2><button className="icon-button" onClick={()=>setRemoveOpen(false)}><X size={18}/></button></div><p>Escreve remover para confirmar.</p><input autoFocus autoComplete="off" spellCheck={false} value={removeText} onChange={e=>setRemoveText(e.target.value)}/><div className="modal-actions"><button className="danger" disabled={removeText.trim().toLowerCase()!=="remover"} onClick={removeValve}>Remover</button></div></div></div>}
  </div>;
}