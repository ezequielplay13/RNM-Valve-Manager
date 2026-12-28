import {useCallback,useEffect,useRef,useState} from "react";
import {loadPublicState,loadSharedState,transact,verifyEditor,type SharedState,type Edit,type Identity} from "./githubStorage";
export type Auth=Identity & {token:string};
export const message=(e:unknown)=>e instanceof Error?e.message:"Não foi possível comunicar com o GitHub.";
export function useSharedState(){
  const [shared,setShared]=useState<SharedState|null>(null);
  const [auth,setAuth]=useState<Auth|null>(null);
  const authRef=useRef<Auth|null>(null);
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  const version=useRef(0);
  const [status,setStatus]=useState("A carregar…");
  const [error,setError]=useState("");
  const refresh=useCallback(async()=>{
    if(pending.current)return;
    const generation=++version.current;
    try{
      const data=authRef.current? (await loadSharedState(authRef.current.token)).state:await loadPublicState();
      if(version.current===generation&&!pending.current){setShared(data);setStatus("Sincronizado");setError("");}
    }catch(e){if(version.current===generation&&!pending.current){setStatus("Não sincronizado");setError(message(e));}}
  },[]);
  useEffect(()=>{
    void refresh();
    const timer=setInterval(()=>{if(document.visibilityState==="visible")void refresh();},auth?20_000:45_000);
    const visible=()=>{if(document.visibilityState==="visible")void refresh();};
    document.addEventListener("visibilitychange",visible);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",visible);++version.current;};
  },[auth,refresh]);
  const run=useCallback(async<T,>(fn:()=>Promise<T>):Promise<T>=>{
    if(pending.current)throw Error("Aguarda a conclusão da operação em curso.");
    pending.current=true;++version.current;setBusy(true);
    try{return await fn();}
    finally{pending.current=false;setBusy(false);}
  },[]);
  const login=useCallback((token:string,adminOnly:boolean)=>run(async()=>{
    const clean=token.trim();
    const identity=await verifyEditor(clean);
    if(adminOnly&&!identity.admin)throw Error("Acesso reservado ao administrador do repositório.");
    const latest=await loadSharedState(clean);
    const next={...identity,token:clean};
    authRef.current=next;setAuth(next);setShared(latest.state);setStatus("Sincronizado");setError("");
  }),[run]);
  const logout=useCallback(()=>{
    if(pending.current)return;
    ++version.current;authRef.current=null;setAuth(null);setError("");setStatus("A atualizar…");
  },[]);
  const commit=useCallback((edit:Edit,adminOnly=false)=>run(async()=>{
    const credential=authRef.current;
    if(!credential)throw Error("Inicia sessão com o teu token GitHub para editar.");
    try{
      const next=await transact(credential.token,(state,actor)=>{
        if(actor.login!==credential.login)throw Error("A identidade da sessão mudou. Inicia sessão novamente.");
        return edit(state,actor);
      },adminOnly);
      setShared(next);setStatus("Sincronizado");setError("");
      return next;
    }catch(e){
      setError(message(e));setStatus("Gravação não confirmada");
      // A network failure can occur after GitHub accepted the write; fresh read, never a blind retry.
      try{setShared((await loadSharedState(credential.token)).state);}catch{/* keep last known version */}
      throw e;
    }
  }),[run]);
  return {shared,auth,busy,status,error,refresh,login,logout,commit};
}
