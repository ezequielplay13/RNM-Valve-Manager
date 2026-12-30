/** Hash URLs work on GitHub Pages without server-side routing. No credentials in the URL or history. */
export type CompanyPage = "masters" | "history" | "network";
export type AppRoute = {page:"main"|"companies"} | {page:CompanyPage;company:string};
const sections:Record<CompanyPage,string>={masters:"masters",history:"historico",network:"mapa"};
export const mainRoute:AppRoute={page:"main"};

export function routeHash(route:AppRoute):string {
  if(route.page==="main")return "#/";
  if(route.page==="companies")return "#/administracao";
  if("company" in route)return "#/empresa/"+encodeURIComponent(route.company)+"/"+sections[route.page];
  return "#/";
}
export function parseRoute(hash:string):AppRoute {
  if(hash==="#/administracao")return {page:"companies"};
  const match=/^#\/empresa\/([^/]+)\/(masters|historico|mapa)$/.exec(hash);
  if(!match)return mainRoute;
  try {
    const company=decodeURIComponent(match[1]);
    if(!company.trim()||company==="Sem empresa")return mainRoute;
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
  const write=(mode:"pushState"|"replaceState",next:AppRoute,state:Entry)=>{
    browser.history[mode](state,"",routeHash(next));
  };
  write("replaceState",route,current);

  function accept(next:AppRoute,nextEntry:Entry) {
    const different=routeHash(route)!==routeHash(next);
    current=nextEntry;route=next;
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
      write(replace?"replaceState":"pushState",next,nextEntry);
      accept(next,nextEntry);
      return true;
    },
    dispose(){browser.removeEventListener("popstate",pop);}
  };
}
