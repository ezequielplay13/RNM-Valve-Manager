/** Hash URLs work on GitHub Pages without server-side routing. No credentials in the URL or history. */
export type CompanyPage = "masters" | "history" | "network";
export type PositionRoute = {page:"position"|"address-history";company:string;masterId:string;bus:1|2;position:string} | {page:"valve-history";company:string;masterId:string;bus:1|2;position:string;valveId:string};
export type AppRoute = {page:"main"|"companies"} | {page:CompanyPage;company:string} | {page:"addresses";company:string;masterId:string;bus:1|2} | {page:"new-master";company:string} | {page:"master-history"|"edit-master";company:string;masterId:string} | PositionRoute;
const sections:Record<CompanyPage,string>={masters:"masters",history:"historico",network:"mapa"};
export const mainRoute:AppRoute={page:"main"};

export function routeHash(route:AppRoute):string {
  if(route.page==="main")return "#/";
  if(route.page==="companies")return "#/administracao";
  if(route.page==="new-master")return "#/empresa/"+encodeURIComponent(route.company)+"/novo-master";
  if(route.page==="master-history"||route.page==="edit-master")return "#/empresa/"+encodeURIComponent(route.company)+"/"+(route.page==="master-history"?"historico-master":"editar-master")+"/"+encodeURIComponent(route.masterId);
  if(route.page==="position"||route.page==="address-history"||route.page==="valve-history"){const path=route.page==="position"?"valvula":route.page==="address-history"?"historico-endereco":"historico-valvula";return "#/empresa/"+encodeURIComponent(route.company)+"/"+path+"/"+encodeURIComponent(route.masterId)+"/"+route.bus+"/"+encodeURIComponent(route.position)+(route.page==="valve-history"?"/"+encodeURIComponent(route.valveId):"");}
  if(route.page==="addresses")return "#/empresa/"+encodeURIComponent(route.company)+"/enderecos/"+encodeURIComponent(route.masterId)+"/"+route.bus;
  if("company" in route)return "#/empresa/"+encodeURIComponent(route.company)+"/"+sections[route.page];
  return "#/";
}
export function parseRoute(hash:string):AppRoute {
  if(hash==="#/administracao")return {page:"companies"};
  const addressMatch=/^#\/empresa\/([^/]+)\/enderecos\/([^/]+)\/([12])$/.exec(hash);
  if(addressMatch)try{
    const company=decodeURIComponent(addressMatch[1]),masterId=decodeURIComponent(addressMatch[2]);
    if(company.trim()&&company!=="Sem empresa"&&masterId.trim())return {page:"addresses",company,masterId,bus:addressMatch[3]==="2"?2:1};
    return mainRoute;
  }catch{return mainRoute;}
  const positionMatch=/^#\/empresa\/([^/]+)\/(valvula|historico-endereco|historico-valvula)\/([^/]+)\/([12])\/([^/]+)(?:\/([^/]+))?$/.exec(hash);
  if(positionMatch)try{
    const company=decodeURIComponent(positionMatch[1]),masterId=decodeURIComponent(positionMatch[3]),position=decodeURIComponent(positionMatch[5]),bus=positionMatch[4]==="2"?2:1;
    if(!company.trim()||company==="Sem empresa"||!masterId.trim()||!/^(?:[1-9]|[12][0-9]|3[01])[AB]$/.test(position))return mainRoute;
    if(positionMatch[2]==="historico-valvula"){const valveId=decodeURIComponent(positionMatch[6]??"");return valveId.trim()?{page:"valve-history",company,masterId,bus,position,valveId}:mainRoute;}
    if(positionMatch[6])return mainRoute;
    return {page:positionMatch[2]==="valvula"?"position":"address-history",company,masterId,bus,position};
  }catch{return mainRoute;}
  const masterHistoryMatch=/^#\/empresa\/([^/]+)\/(historico-master|editar-master)\/([^/]+)$/.exec(hash);
  if(masterHistoryMatch)try{
    const company=decodeURIComponent(masterHistoryMatch[1]),masterId=decodeURIComponent(masterHistoryMatch[3]);
    if(company.trim()&&company!=="Sem empresa"&&masterId.trim())return {page:masterHistoryMatch[2]==="editar-master"?"edit-master":"master-history",company,masterId};
    return mainRoute;
  }catch{return mainRoute;}
  const match=/^#\/empresa\/([^/]+)\/(masters|historico|mapa|novo-master)$/.exec(hash);
  if(!match)return mainRoute;
  try {
    const company=decodeURIComponent(match[1]);
    if(!company.trim()||company==="Sem empresa")return mainRoute;
    if(match[2]==="novo-master")return {page:"new-master",company};
    const page:CompanyPage=match[2]==="masters"?"masters":match[2]==="historico"?"history":"network";
    return {page,company};
  }catch{return mainRoute;}
}

type Entry={rnmNavigation:string;index:number};
type Browser=Pick<Window,"history"|"location"|"addEventListener"|"removeEventListener">;
function entry(value:unknown):Entry|null {
  if(!value||typeof value!=="object")return null;
  const s=value as Partial<Entry>;
  return typeof s.rnmNavigation==="string"&&Number.isSafeInteger(s.index)?s as Entry:null;
}

/** Keep the accepted page mounted until a traversal is confirmed.
 * If a back/forward traversal is refused, go back to its original history entry rather
 * than pushing a new entry (which would destroy the forward stack).
 */
export function createNavigation(browser:Browser,onChange:(route:AppRoute)=>void,canLeave:()=>boolean) {
  let route=parseRoute(browser.location.hash);
  let current=entry(browser.history.state)??{rnmNavigation:crypto.randomUUID(),index:0};
  let restoring=false;
  const knownRoutes=new Map<number,string>([[current.index,routeHash(route)]]);
  const write=(mode:"pushState"|"replaceState",next:AppRoute,state:Entry)=>{
    browser.history[mode](state,"",routeHash(next));
  };
  write("replaceState",route,current);

  function accept(next:AppRoute,nextEntry:Entry) {
    const different=routeHash(route)!==routeHash(next);
    if(current.rnmNavigation!==nextEntry.rnmNavigation)knownRoutes.clear();
    current=nextEntry;route=next;knownRoutes.set(current.index,routeHash(route));
    if(different)onChange(next);
  }

  function pop(event:PopStateEvent) {
    const next=parseRoute(browser.location.hash);
    const target=entry(event.state);
    const known=target?.rnmNavigation===current.rnmNavigation;
    if(restoring&&known&&target!.index===current.index){
      restoring=false;return;
    }
    // A second traversal while restoring must not discard the guarded route.
    const different=routeHash(next)!==routeHash(route);
    if((restoring||different)&& (restoring||!canLeave())){
      if(known&&target!.index!==current.index){
        restoring=true;browser.history.go(current.index-target!.index);
      }else{
        // A manually edited fragment has no tagged entry. Preserve the draft
        // and repair the address on that entry rather than leaving mismatched UI.
        restoring=false;
        current={rnmNavigation:crypto.randomUUID(),index:0};
        knownRoutes.clear();knownRoutes.set(current.index,routeHash(route));
        write("replaceState",route,current);
      }
      return;
    }
    const nextEntry=known?target!:{rnmNavigation:crypto.randomUUID(),index:0};
    write("replaceState",next,nextEntry);
    accept(next,nextEntry);
  }
  browser.addEventListener("popstate",pop);
  return {
    navigate(next:AppRoute,replace=false):boolean {
      if(restoring)return false;
      if(routeHash(route)===routeHash(next))return true;
      if(!canLeave())return false;
      const nextEntry=replace?current:{...current,index:current.index+1};
      if(!replace)for(const index of knownRoutes.keys())if(index>current.index)knownRoutes.delete(index);
      write(replace?"replaceState":"pushState",next,nextEntry);
      accept(next,nextEntry);
      return true;
    },
    returnTo(next:AppRoute):boolean {
      if(restoring)return false;
      if(knownRoutes.get(current.index-1)===routeHash(next)){browser.history.go(-1);return true;}
      return this.navigate(next,true);
    },
    dispose(){browser.removeEventListener("popstate",pop);}
  };
}
