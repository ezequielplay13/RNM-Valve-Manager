import {validMap,type NetworkMap} from "./networkModel";
// Shared GitHub transport. No credentials are embedded or persisted.
// The UI/domain layer must enforce lease ownership, validation and append-only history.
export const repository = "ezequielplay13/RNM-Valve-Manager";
const apiBase = "https://api.github.com";
const repoUrl = `${apiBase}/repos/${repository}`;
const stateUrl = `${repoUrl}/contents/data/state.json`;
const branch = "main";

export type Line = "A" | "B";
export type MasterRecord = { id: string; name: string; location: string; ip: string; active: boolean; company?: string; note?: string };
export type ValveRecord = { id: string; name: string; observation: string; active: boolean };
export type Assignment = { valveId: string; masterId: string; bus?: 1 | 2; line: Line; position: string };
export type LocationSnapshot = { masterId: string; masterName: string; company?: string; bus?: 1 | 2; line: Line; position: string };
export type HistoryRecord = { id: string; date: string; valveId: string; valveName: string; actor: string; operation: string; from: LocationSnapshot | null; to: LocationSnapshot | null; observation: string; previousObservation?: string; company?: string; masterId?: string; masterName?: string };
export type MasterLease = { masterId: string; holder: string; editId: string; expiresAt: string };
export type SharedState = {
  schemaVersion: 1;
  companies?: string[];
  masters: MasterRecord[];
  valves: ValveRecord[];
  assignments: Assignment[];
  history: HistoryRecord[];
  leases: MasterLease[];
  networkMaps?: NetworkMap[];
};
export type VersionedState = { state: SharedState; sha: string };

export class GitHubStorageError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GitHubStorageError";
    this.status = status;
  }
}

function headers(token?: string): Headers {
  const result = new Headers({ Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" });
  if (token) result.set("Authorization", `Bearer ${token}`);
  return result;
}

async function requireOk(response: Response, writing = false): Promise<void> {
  if (response.ok) return;
  let detail = "";
  try {
    const body = await response.json() as {message?: string; errors?: unknown};
    detail = (String(body.message ?? "") + " " + JSON.stringify(body.errors ?? [])).toLowerCase();
  } catch { /* non-JSON response */ }
  const status = response.status;
  const limited = status === 429 || ((status === 403) && (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after") || /rate limit|abuse detection/.test(detail)));
  let message: string;
  if (limited) {
    const retry = response.headers.get("retry-after");
    const reset = response.headers.get("x-ratelimit-reset");
    const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : reset && /^\d+$/.test(reset) ? Math.max(0, Math.ceil(Number(reset) - Date.now()/1000)) : null;
    message = "Limite de pedidos ao GitHub atingido. " + (seconds !== null ? "Aguarda aproximadamente " + Math.max(1, Math.ceil(seconds/60)) + " minuto(s)." : "Aguarda alguns minutos antes de tentar novamente.");
  } else if (status === 401) message = "Token GitHub inválido, expirado ou revogado. Termina a sessão e entra com um token válido.";
  else if (/protected branch|branch protection|repository rule|ruleset|gh006|gh013|archived|read.only repository/.test(detail)) message = "O repositório tem restrições de escrita. O administrador deve verificar as regras do ramo main e o estado do repositório.";
  else if (status === 409 || (status === 422 && /sha|conflict|does not match/.test(detail))) message = "Conflito de sincronização: os dados foram alterados por outro utilizador. Atualiza e tenta novamente.";
  else if (status === 403 && /resource not accessible by personal access token|resource not accessible by integration|insufficient scope|permission/.test(detail)) message = "Token sem permissões suficientes. Verifica o acesso ao RNM-Valve-Manager e Contents: Read and write.";
  else if (status === 403) message = writing ? "O GitHub recusou a gravação. Verifica Contents: Read and write, acesso ao repositório e regras do ramo main. A causa exata não foi confirmada." : "Acesso GitHub recusado. Verifica as permissões e a validade do token.";
  else if (status === 404) message = "Recurso GitHub não encontrado ou inacessível. Verifica se o token inclui RNM-Valve-Manager.";
  else if (status === 422) message = "O GitHub rejeitou os dados ou a operação de gravação. Atualiza antes de tentar novamente.";
  else message = "Não foi possível concluir o pedido GitHub (HTTP " + status + ").";
  throw new GitHubStorageError(message, status);
}

function decode(content: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g, "")), c => c.charCodeAt(0)));
}
function encode(content: string): string {
  // Avoid spreading potentially large arrays into a single function call.
  let binary = "";
  for (const byte of new TextEncoder().encode(content)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function assertState(value: unknown): asserts value is SharedState {
  if (!value || typeof value !== "object") throw new Error("JSON partilhado inválido.");
  const data = value as Record<string, unknown>;
  if (data.schemaVersion !== 1 || !["masters", "valves", "assignments", "history", "leases"].every(key => Array.isArray(data[key]))) {
    throw new Error("Estrutura ou versão do JSON partilhado incompatível.");
  }
  if (data.companies !== undefined && (!Array.isArray(data.companies) || !data.companies.every(c => typeof c === "string"))) throw new Error("Empresas inválidas no JSON partilhado.");
  const state=value as SharedState;
  const valid=(ok:unknown)=>{if(!ok)throw new Error("Registos partilhados inconsistentes. A edição foi bloqueada.");};
  const text=(x:unknown)=>typeof x==="string";
  const unique=(items:string[])=>new Set(items).size===items.length;
  valid(state.masters.every(m=>m&&text(m.id)&&text(m.name)&&text(m.location)&&text(m.ip)&&typeof m.active==="boolean"&&(m.company===undefined||text(m.company))&&(m.note===undefined||text(m.note))));
  valid(state.valves.every(v=>v&&text(v.id)&&text(v.name)&&text(v.observation)&&typeof v.active==="boolean"));
  valid(unique(state.masters.map(m=>m.id))&&unique(state.valves.map(v=>v.id)));
  const masterIds=new Set(state.masters.filter(m=>m.active).map(m=>m.id)),valveIds=new Set(state.valves.filter(v=>v.active).map(v=>v.id));
  const address=/^(?:[1-9]|[12][0-9]|3[01])[AB]$/;
  valid(state.assignments.every(a=>a&&masterIds.has(a.masterId)&&valveIds.has(a.valveId)&&address.test(a.position)&&a.position.endsWith(a.line)&&["A","B"].includes(a.line)&&(a.bus===undefined||a.bus===1||a.bus===2)));
  valid(unique(state.assignments.map(a=>a.valveId))&&unique(state.assignments.map(a=>JSON.stringify([a.masterId,a.bus??1,a.position]))));
  valid(state.history.every(h=>h&&[h.id,h.date,h.valveId,h.valveName,h.actor,h.operation,h.observation].every(text)));
  valid(unique(state.history.map(h=>h.id)));
  valid(state.leases.every(l=>l&&[l.masterId,l.holder,l.editId,l.expiresAt].every(text)&&Number.isFinite(Date.parse(l.expiresAt))));
  valid(unique(state.leases.map(l=>l.masterId)));
  if(state.networkMaps!==undefined){
    valid(Array.isArray(state.networkMaps)&&state.networkMaps.every(validMap));
    valid(unique(state.networkMaps.map(m=>JSON.stringify([m.masterId,m.bus]))));
  }

}

/** Public read; accepts an optional individual credential for authenticated rate limits. */
export async function loadSharedState(token?: string): Promise<VersionedState> {
  const response = await fetch(`${stateUrl}?ref=${branch}`, { headers: headers(token), cache: "no-store" });
  await requireOk(response);
  const file = await response.json() as { type?: string; sha?: string; encoding?: string; content?: string };
  if (file.type !== "file" || !file.sha || !/^[a-f0-9]{40}$/i.test(file.sha)) {
    throw new Error("Resposta inesperada ao carregar o JSON partilhado.");
  }
  let json: string;
  if (file.encoding === "base64" && file.content) {
    json = decode(file.content);
  } else {
    // Contents API omits inline content for files above 1 MB.
    // Read the immutable blob by SHA, not the mutable branch, to keep optimistic writes safe.
    const rawHeaders = headers(token);
    rawHeaders.set("Accept", "application/vnd.github.raw+json");
    const raw = await fetch(`${repoUrl}/git/blobs/${file.sha}`, { headers: rawHeaders, cache: "no-store" });
    await requireOk(raw);
    json = await raw.text();
  }
  const state: unknown = JSON.parse(json);
  assertState(state);
  return { state, sha: file.sha };
}

/** Verify individual identity and repository-level push permission. Actual write is still checked by GitHub. */
export async function verifyEditor(token: string): Promise<{login:string; admin:boolean}> {
  if (!token.trim()) throw new GitHubStorageError("Autenticação GitHub necessária para editar.", 401);
  const [user, repo] = await Promise.all([
    fetch(`${apiBase}/user`, { headers: headers(token), cache: "no-store" }),
    fetch(repoUrl, { headers: headers(token), cache: "no-store" }),
  ]);
  await requireOk(user);
  await requireOk(repo);
  // When GitHub exposes classic-token scopes, reject known read-only credentials.
  // Fine-grained token write grants are not reliably discoverable from repo metadata.
  const scopes = user.headers.get("x-oauth-scopes");
  if (scopes !== null && token.startsWith("ghp_") && !scopes.split(",").some(s => ["repo", "public_repo"].includes(s.trim()))) {
    throw new GitHubStorageError("Token sem permissões de escrita no repositório. Utiliza um token limitado ao RNM-Valve-Manager com Contents: Read and write.", 403);
  }
  const profile = await user.json() as { login?: string };
  const metadata = await repo.json() as { permissions?: { push?: boolean; admin?: boolean } };
  if (!profile.login || !(metadata.permissions?.push || metadata.permissions?.admin)) {
    throw new GitHubStorageError("Esta conta não tem permissão para editar este repositório.", 403);
  }
  return {login:profile.login, admin:metadata.permissions?.admin === true};
}

/** One version-checked write. No automatic retry: re-read and revalidate the domain operation on conflict. */
export async function saveSharedState(state: SharedState, expectedSha: string, token: string): Promise<string> {
  assertState(state);
  if (!/^[a-f0-9]{40}$/i.test(expectedSha)) throw new Error("É necessário indicar a versão atual do ficheiro.");
  const requestHeaders = headers(token);
  requestHeaders.set("Content-Type", "application/json");
  const response = await fetch(stateUrl, {
    method: "PUT",
    headers: requestHeaders,
    body: JSON.stringify({ message: "Atualizar dados RNM Valve Manager", branch, sha: expectedSha, content: encode(JSON.stringify(state, null, 2) + "\n") }),
  });
  await requireOk(response, true);
  const result = await response.json() as { content?: { sha?: string } };
  if (!result.content?.sha) throw new Error("O GitHub não devolveu a nova versão. Volta a carregar os dados antes de editar.");
  return result.content.sha;
}


/** Public viewers use the raw public file to avoid REST's shared anonymous-IP quota. */
export async function loadPublicState(): Promise<SharedState> {
  // Public REST reads require no token. Prefer the same authoritative endpoint
  // used by authenticated sessions; raw CDN responses can lag behind commits.
  try {
    return (await loadSharedState()).state;
  } catch (restError) {
    try {
      const response = await fetch(`https://raw.githubusercontent.com/${repository}/${branch}/data/state.json?t=${Date.now()}`, { cache: "no-store" });
      await requireOk(response);
      const state: unknown = await response.json();
      assertState(state);
      return state;
    } catch {
      throw restError;
    }
  }
}
export type Identity = {login:string; admin:boolean};
export type Edit = (state: SharedState, actor: Identity) => SharedState;
/** Retry only when a fresh file SHA proves another commit won. Reapply the operation, never the stale document. */
export async function transact(token: string, edit: Edit, adminOnly = false): Promise<SharedState> {
  const actor = await verifyEditor(token);
  if (adminOnly && !actor.admin) throw new GitHubStorageError("Operação reservada ao administrador do repositório.",403);
  let latest = await loadSharedState(token);
  for (let attempt=0; attempt<4; attempt++) {
    const next = edit(latest.state,actor);
    if (JSON.stringify(next) === JSON.stringify(latest.state)) return latest.state;
    try {
      await saveSharedState(next,latest.sha,token);
      return next;
    } catch (error) {
      if (!(error instanceof GitHubStorageError) || ![409,422].includes(error.status) || attempt===3) throw error;
      await new Promise(resolve=>setTimeout(resolve,1000 + Math.random()*500));
      const fresh = await loadSharedState(token);
      if (fresh.sha===latest.sha) throw error;
      latest=fresh;
    }
  }
  throw new Error("Conflito de gravação. Tenta novamente.");
}
