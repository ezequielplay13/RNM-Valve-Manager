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
export type Assignment = { valveId: string; masterId: string; line: Line; position: string };
export type LocationSnapshot = { masterId: string; masterName: string; line: Line; position: string };
export type HistoryRecord = { id: string; date: string; valveId: string; valveName: string; actor: string; operation: string; from: LocationSnapshot | null; to: LocationSnapshot | null; observation: string; previousObservation?: string };
export type MasterLease = { masterId: string; holder: string; editId: string; expiresAt: string };
export type SharedState = {
  schemaVersion: 1;
  masters: MasterRecord[];
  valves: ValveRecord[];
  assignments: Assignment[];
  history: HistoryRecord[];
  leases: MasterLease[];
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

async function requireOk(response: Response): Promise<void> {
  if (response.ok) return;
  const message = response.status === 401 ? "Credencial GitHub inválida ou expirada."
    : response.status === 403 ? "Acesso negado ou limite de pedidos GitHub atingido."
    : response.status === 409 ? "Os dados foram alterados por outro utilizador. Atualiza antes de tentar novamente."
    : response.status === 404 ? "Recurso GitHub não encontrado ou inacessível."
    : `Não foi possível concluir o pedido GitHub (HTTP ${response.status}).`;
  throw new GitHubStorageError(message, response.status);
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

function assertState(value: unknown): asserts value is SharedState {
  if (!value || typeof value !== "object") throw new Error("JSON partilhado inválido.");
  const data = value as Record<string, unknown>;
  if (data.schemaVersion !== 1 || !["masters", "valves", "assignments", "history", "leases"].every(key => Array.isArray(data[key]))) {
    throw new Error("Estrutura ou versão do JSON partilhado incompatível.");
  }
}

/** Public read; accepts an optional individual credential for authenticated rate limits. */
export async function loadSharedState(token?: string): Promise<VersionedState> {
  const response = await fetch(`${stateUrl}?ref=${branch}`, { headers: headers(token), cache: "no-store" });
  await requireOk(response);
  const file = await response.json() as { type?: string; sha?: string; encoding?: string; content?: string };
  if (file.type !== "file" || file.encoding !== "base64" || !file.sha || typeof file.content !== "string") {
    throw new Error("Resposta inesperada ao carregar o JSON partilhado.");
  }
  const state: unknown = JSON.parse(decode(file.content));
  assertState(state);
  return { state, sha: file.sha };
}

/** Verify individual identity and repository-level push permission. Actual write is still checked by GitHub. */
export async function verifyEditor(token: string): Promise<string> {
  if (!token.trim()) throw new GitHubStorageError("Autenticação GitHub necessária para editar.", 401);
  const [user, repo] = await Promise.all([
    fetch(`${apiBase}/user`, { headers: headers(token), cache: "no-store" }),
    fetch(repoUrl, { headers: headers(token), cache: "no-store" }),
  ]);
  await requireOk(user);
  await requireOk(repo);
  const profile = await user.json() as { login?: string };
  const metadata = await repo.json() as { permissions?: { push?: boolean; admin?: boolean } };
  if (!profile.login || !(metadata.permissions?.push || metadata.permissions?.admin)) {
    throw new GitHubStorageError("Esta conta não tem permissão para editar este repositório.", 403);
  }
  return profile.login;
}

/** One version-checked write. No automatic retry: re-read and revalidate the domain operation on conflict. */
export async function saveSharedState(state: SharedState, expectedSha: string, token: string): Promise<string> {
  assertState(state);
  if (!/^[a-f0-9]{40}$/i.test(expectedSha)) throw new Error("É necessário indicar a versão atual do ficheiro.");
  await verifyEditor(token);
  const requestHeaders = headers(token);
  requestHeaders.set("Content-Type", "application/json");
  const response = await fetch(stateUrl, {
    method: "PUT",
    headers: requestHeaders,
    body: JSON.stringify({ message: "Atualizar dados RNM Valve Manager", branch, sha: expectedSha, content: encode(JSON.stringify(state, null, 2) + "\n") }),
  });
  await requireOk(response);
  const result = await response.json() as { content?: { sha?: string } };
  if (!result.content?.sha) throw new Error("O GitHub não devolveu a nova versão. Volta a carregar os dados antes de editar.");
  return result.content.sha;
}
