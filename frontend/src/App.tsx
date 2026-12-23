import { useEffect, useMemo, useState } from "react";
import { Activity, Archive, Plus, Search, Settings2, History, MapPin, Network, X } from "lucide-react";

type Valve = { id: string; name: string; note: string; updatedAt: string };
type Master = { id: string; name: string; location: string; ip: string; company: string; note: string; positions: Record<string, Valve> };
type HistoryEntry = { id: string; valveId: string; valveName: string; date: string; master: string; masterId: string; line: string; position: string; operation: string; observation: string };
const positions = (line: "A" | "B") => Array.from({ length: 31 }, (_, i) => `${i + 1}${line}`);
const initialMasters: Master[] = [{
  id: "demo-1", name: "Master AS-i 01", location: "Exemplo — por configurar", ip: "192.168.0.10", company: "RNM", note: "Dados demonstrativos; substituir pelos dados reais.", positions: {
    "1A": { id: "v-1", name: "Válvula exemplo 01", note: "Exemplo de observação", updatedAt: new Date().toISOString() },
    "12B": { id: "v-2", name: "Válvula exemplo 02", note: "", updatedAt: new Date().toISOString() }
  }
}];
export default function App() {
  const [masters, setMasters] = useState<Master[]>(() => { try { const saved = localStorage.getItem("rnm-valve-masters"); return saved ? JSON.parse(saved) as Master[] : initialMasters; } catch { return initialMasters; } });
  const [selected, setSelected] = useState("demo-1");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<"master" | "valve" | null>(null);
  const [slot, setSlot] = useState("");
  const [masterForm, setMasterForm] = useState({ name: "", location: "", ip: "", company: "", note: "" });
  const [valveForm, setValveForm] = useState({ name: "", note: "" });
  const [history, setHistory] = useState<HistoryEntry[]>(() => { try { return JSON.parse(localStorage.getItem("rnm-valve-history") ?? "[]") as HistoryEntry[]; } catch { return []; } });
  const [masterEditing, setMasterEditing] = useState(false);
  const [moveTargetMaster, setMoveTargetMaster] = useState("");
  const [moveTargetPosition, setMoveTargetPosition] = useState("1A");
  const [historyValveId, setHistoryValveId] = useState<string | null>(null);
  useEffect(() => { localStorage.setItem("rnm-valve-masters", JSON.stringify(masters)); }, [masters]);
  useEffect(() => { localStorage.setItem("rnm-valve-history", JSON.stringify(history)); }, [history]);
  const current = masters.find(m => m.id === selected) ?? masters[0];
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = useMemo(() => masters.filter(m => !normalizedQuery || `${m.name} ${m.location} ${m.ip} ${m.company}`.toLowerCase().includes(normalizedQuery)), [masters, normalizedQuery]);
  const valveSearchResults = useMemo(() => masters.flatMap(m => Object.entries(m.positions).map(([position, valve]) => ({ master: m, position, valve }))).filter(x => !normalizedQuery || `${x.valve.name} ${x.valve.note} ${x.master.name} ${x.master.location} ${x.position}`.toLowerCase().includes(normalizedQuery)), [masters, normalizedQuery]);
  const visibleHistory = history.filter(h => !historyValveId || h.valveId === historyValveId);
  const count = (m: Master) => Object.keys(m.positions).length;
  function saveMaster(e: React.FormEvent) {
    e.preventDefault();
    if (masterEditing && current) {
      setMasters(old => old.map(m => m.id === current.id ? { ...m, ...masterForm } : m));
    } else {
      const m: Master = { ...masterForm, id: crypto.randomUUID(), positions: {} };
      setMasters(old => [...old, m]); setSelected(m.id);
    }
    setMasterEditing(false); setModal(null);
    setMasterForm({ name: "", location: "", ip: "", company: "", note: "" });
  }
  function openValve(position: string) { setSlot(position); setValveForm({ name: current.positions[position]?.name ?? "", note: current.positions[position]?.note ?? "" }); setMoveTargetMaster(current.id); setMoveTargetPosition(position); setModal("valve"); }
  function editMaster() { if (!current) return; setMasterForm({ name: current.name, location: current.location, ip: current.ip, company: current.company, note: current.note }); setMasterEditing(true); setModal("master"); }
  function moveValve() {
    const valve = current.positions[slot]; if (!valve) return;
    const destination = masters.find(m => m.id === moveTargetMaster); if (!destination) return;
    const targetKey = moveTargetPosition;
    if (destination.positions[targetKey]) { window.alert("A posição selecionada já está ocupada."); return; }
    const now = new Date();
    setMasters(old => old.map(m => {
      if (current.id === destination.id && m.id === current.id) {
        const next = { ...m.positions }; delete next[slot]; next[targetKey] = valve; return { ...m, positions: next };
      }
      if (m.id === current.id) { const next = { ...m.positions }; delete next[slot]; return { ...m, positions: next }; }
      if (m.id === destination.id) return { ...m, positions: { ...m.positions, [targetKey]: valve } };
      return m;
    }));
    setHistory(old => [{ id: crypto.randomUUID(), valveId: valve.id, valveName: valve.name, date: now.toLocaleString("pt-PT"), master: destination.name, masterId: destination.id, line: targetKey.slice(-1), position: targetKey, operation: `Transferência para ${targetKey}`, observation: valve.note }, ...old]);
    setSelected(destination.id); setModal(null);
  }
  function saveValve(e: React.FormEvent) {
    e.preventDefault(); const previous = current.positions[slot];
    const now = new Date();
    const next = { id: previous?.id ?? crypto.randomUUID(), name: valveForm.name.trim(), note: valveForm.note.trim(), updatedAt: now.toISOString() };
    setMasters(old => old.map(m => m.id === current.id ? { ...m, positions: { ...m.positions, [slot]: next } } : m));
    setHistory(old => [{ id: crypto.randomUUID(), valveId: next.id, valveName: next.name, date: now.toLocaleString("pt-PT"), master: current.name, masterId: current.id, line: slot.slice(-1), position: slot, operation: previous ? `Atualização em ${slot}` : `Instalação em ${slot}`, observation: next.note }, ...old]);
    setModal(null);
  }
  function deleteMaster() {
    if (!current) return;
    if (count(current) > 0) { window.alert("Não é possível eliminar um Master com válvulas instaladas. Transfere ou remove primeiro as válvulas."); return; }
    if (!window.confirm(`Eliminar o Master ${current.name}?`)) return;
    const remaining = masters.filter(m => m.id !== current.id);
    setMasters(remaining); setSelected(remaining[0]?.id ?? ""); setModal(null);
  }
  function openValveHistory(valveId: string) {
    setHistoryValveId(valveId); setModal(null);
    window.setTimeout(() => document.getElementById("history")?.scrollIntoView({ behavior: "smooth" }), 50);
  }
  function removeValve() {
    const valve = current.positions[slot]; if (!valve) return;
    const now = new Date();
    setMasters(old => old.map(m => m.id === current.id ? { ...m, positions: Object.fromEntries(Object.entries(m.positions).filter(([p]) => p !== slot)) } : m));
    setHistory(old => [{ id: crypto.randomUUID(), valveId: valve.id, valveName: valve.name, date: now.toLocaleString("pt-PT"), master: current.name, masterId: current.id, line: slot.slice(-1), position: slot, operation: `Remoção de ${slot}`, observation: valve.note }, ...old]);
    setModal(null);
  }
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark">RNM</div><div><b>Valve Manager</b><small>AS-i · Gestão industrial</small></div></div>
      <div className="nav-label">GESTÃO</div><button className="nav active"><Network size={18}/> Masters AS-i</button><button className="nav" onClick={() => document.getElementById("history")?.scrollIntoView({ behavior: "smooth" })}><History size={18}/> Histórico</button>
      <div className="sidebar-bottom"><div className="connection"><span/> Ambiente de demonstração</div><small>RNM Valve Manager · v0.1.0</small></div>
    </aside>
    <main className="main"><header className="topbar"><div><span className="eyebrow">OPERAÇÕES / AUTOMAÇÃO</span><h1>Gestão de válvulas AS-i</h1></div><button className="primary" onClick={() => { setMasterEditing(false); setMasterForm({ name: "", location: "", ip: "", company: "", note: "" }); setModal("master"); }}><Plus size={17}/> Novo Master</button></header>
      <section className="stats"><div className="stat"><span>Masters registados</span><strong>{masters.length.toString().padStart(2,"0")}</strong><small><Network size={14}/> Infraestrutura</small></div><div className="stat"><span>Válvulas posicionadas</span><strong>{masters.reduce((n,m)=>n+count(m),0).toString().padStart(2,"0")}</strong><small><Archive size={14}/> Posições ocupadas</small></div><div className="stat"><span>Posições disponíveis</span><strong>{masters.length * 62 - masters.reduce((n,m)=>n+count(m),0)}</strong><small><Activity size={14}/> Capacidade total</small></div></section>
      <section className="workspace"><div className="master-list panel"><div className="panel-heading"><div><h2>Masters</h2><p>Pesquisa Masters e válvulas registadas.</p></div></div><div className="search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Pesquisar master, localização ou IP"/></div>
        {filtered.map(m=><button key={m.id} className={`master-item ${m.id===selected?"selected":""}`} onClick={()=>setSelected(m.id)}><div className="master-icon"><Network size={18}/></div><div className="master-meta"><b>{m.name}</b><small><MapPin size={12}/>{m.location}</small></div><span className="master-count">{count(m)}/62</span></button>)}
        {filtered.length===0 && <p className="empty">Não foram encontrados Masters.</p>}{normalizedQuery && <div className="global-search-results"><div className="search-result-title">VÁLVULAS ENCONTRADAS ({valveSearchResults.length})</div>{valveSearchResults.map(({master,position,valve})=><button key={valve.id} className="search-valve-result" onClick={()=>{setSelected(master.id);openValve(position);}}><b>{valve.name}</b><small>{master.name} · {position}</small></button>)}</div>}
      </div>
      {current && <div className="detail panel"><div className="detail-head"><div><span className="eyebrow">MASTER SELECIONADO</span><h2>{current.name}</h2><p>{current.company || "Empresa não indicada"} · {current.location}</p></div><button className="icon-button" title="Editar Master" onClick={editMaster}><Settings2 size={18}/></button></div>
        <div className="master-facts"><div><small>ENDEREÇO IP</small><b>{current.ip || "Não configurado"}</b></div><div><small>POSIÇÕES OCUPADAS</small><b>{count(current)} / 62</b></div><div><small>LINHAS</small><b>A e B</b></div></div>
        {(["A","B"] as const).map(line=><div className="line-section" key={line}><div className="line-title"><h3>Linha {line}</h3><span>{positions(line).filter(p=>current.positions[p]).length} ocupadas</span></div><div className="position-grid">{positions(line).map(p=>{const valve=current.positions[p];return <button key={p} className={`position ${valve?"occupied":""}`} onClick={()=>openValve(p)} title={valve ? valve.name : `Posição ${p} livre`}><b>{p}</b><span>{valve ? valve.name : "Livre"}</span></button>})}</div></div>)}
        {current.note && <div className="master-note"><b>Observações</b><p>{current.note}</p></div>}
      </div>}</section>
      <section className="panel history-panel" id="history"><div className="panel-heading"><div><h2>{historyValveId ? `Histórico: ${history.find(h=>h.valveId===historyValveId)?.valveName ?? "Válvula"}` : "Histórico de válvulas"}</h2><p>Registo cronológico das operações e observações.</p></div><div className="history-tools">{historyValveId && <button className="secondary" onClick={()=>setHistoryValveId(null)}>Ver todo o histórico</button>}<History size={19}/></div></div>
        {visibleHistory.length===0?<div className="empty-history">Ainda não existem movimentos para esta seleção.</div>:<div className="history-table-wrap"><table className="history-table"><thead><tr><th>Data</th><th>Master</th><th>Linha</th><th>Operação</th><th>Observação</th></tr></thead><tbody>{visibleHistory.map(h=><tr key={h.id}><td>{h.date}</td><td>{h.master}</td><td><span className="line-chip">{h.line}</span></td><td>{h.operation}</td><td className="observation-cell">{h.observation || "—"}</td></tr>)}</tbody></table></div>}
      </section>
    </main>
    {modal && <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null)}}><div className="modal"><div className="modal-head"><div><span className="eyebrow">{modal==="master"?"INFRAESTRUTURA":"POSIÇÃO "+slot}</span><h2>{modal==="master"?(masterEditing?"Editar Master":"Adicionar Master"):"Válvula "+(current.positions[slot]?"— editar":"— novo registo")}</h2></div><button className="icon-button" onClick={()=>setModal(null)}><X size={18}/></button></div>
      {modal==="master"?<form onSubmit={saveMaster}><label>Nome do Master<input required value={masterForm.name} onChange={e=>setMasterForm({...masterForm,name:e.target.value})} placeholder="Ex.: Master AS-i 02"/></label><label>Empresa<input value={masterForm.company} onChange={e=>setMasterForm({...masterForm,company:e.target.value})} placeholder="Empresa"/></label><label>Localização<input required value={masterForm.location} onChange={e=>setMasterForm({...masterForm,location:e.target.value})} placeholder="Ex.: Linha de enchimento"/></label><label>Endereço IP<input value={masterForm.ip} onChange={e=>setMasterForm({...masterForm,ip:e.target.value})} placeholder="192.168.0.10"/></label><label>Observações <span>(opcional)</span><textarea value={masterForm.note} onChange={e=>setMasterForm({...masterForm,note:e.target.value})}/></label><div className="modal-actions">{masterEditing && count(current)===0 && <button type="button" className="danger" onClick={deleteMaster}>Eliminar Master</button>}<button type="button" className="secondary" onClick={()=>{setModal(null);setMasterEditing(false);}}>Cancelar</button><button className="primary">Guardar Master</button></div></form>:<form onSubmit={saveValve}><label>Nome da válvula<input required value={valveForm.name} onChange={e=>setValveForm({...valveForm,name:e.target.value})} placeholder="Identificação da válvula"/></label><label>Observações <span>(opcional)</span><textarea value={valveForm.note} onChange={e=>setValveForm({...valveForm,note:e.target.value})} placeholder="Informação adicional"/></label><div className="modal-actions">{current.positions[slot]&&<button type="button" className="secondary" onClick={()=>openValveHistory(current.positions[slot].id)}>Ver histórico</button>}{current.positions[slot]&&<button type="button" className="danger" onClick={removeValve}>Remover</button>}<button type="button" className="secondary" onClick={()=>setModal(null)}>Cancelar</button><button className="primary">Guardar válvula</button></div>{current.positions[slot] && <div className="move-box"><b>Transferir válvula</b><label>Master de destino<select value={moveTargetMaster} onChange={e=>setMoveTargetMaster(e.target.value)}>{masters.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Posição de destino<select value={moveTargetPosition} onChange={e=>setMoveTargetPosition(e.target.value)}>{(["A","B"] as const).flatMap(line=>positions(line)).filter(p=>!(moveTargetMaster===current.id && p===slot)).map(p=><option key={p} value={p}>{p}</option>)}</select></label><button type="button" className="secondary" onClick={moveValve}>Transferir válvula</button></div>}<p className="demo-warning">Os dados desta demonstração ficam guardados apenas neste browser. Ainda não são partilhados com outros utilizadores.</p></form>}
    </div></div>}
  </div>;
}