// Typed client for `capsoryn serve`. All calls go to /api on the same origin.

export type Usage = {
  runs: number;
  model_calls: number;
  input_tokens: number;
  output_tokens: number;
  model_cost_usd: number;
  sandbox_seconds: number;
  storage_bytes: number;
};

export type CapsuleSummary = {
  name: string;
  capsule_id: string;
  status: "created" | "running" | "paused" | "completed" | "failed";
  running: boolean;
  model: string;
  head: string | null;
  parent: { capsule_id: string; checkpoint: string } | null;
  created_at: string;
  updated_at: string;
  goal: string;
  usage: Usage;
  anchors: number;
  /** place in the queue of a hosted server, 1 is next; null when not waiting */
  waiting?: number | null;
  notice?: string | null;
};

export type CapsuleDetail = CapsuleSummary & {
  task: { goal: string; acceptance?: { command: string }; constraints?: string[] };
  branches: string[];
};

export type Checkpoint = {
  id: string;
  parent: string | null;
  created_at: string;
  model: string;
  workspace_commit: string;
  transcript_len: number;
  event_root: string;
  usage: { input_tokens: number; output_tokens: number; cost_usd: number };
};

export type CapsuleEvent = {
  seq: number;
  ts: string;
  type: string;
  data: Record<string, any>;
  hash: string;
};

export type Message = {
  role: "system" | "user" | "assistant" | "tool";
  content: { type: string; text?: string }[];
  tool_calls?: { id: string; name: string; arguments: Record<string, unknown> }[];
  tool_call_id?: string;
  model?: string;
  ts?: string;
};

export type BranchRow = {
  name: string;
  model: string;
  status: string;
  passed: boolean | null;
  steps: number;
  tokens: number;
  cost_usd: number;
  wall_s: number;
  files_changed: number;
  insertions: number;
  deletions: number;
};

export type Anchor = {
  checkpoint: string;
  event_root: string;
  network: string;
  chain_id: number;
  contract: string;
  tx_hash: string;
  block: number;
  submitter: string;
  anchored_at: string;
};

export type VerifyResult = {
  ok: boolean;
  problems: string[];
  events: number;
  anchors: Anchor[];
  onchain?: { checkpoint: string; ok: boolean; reason: string; tx_hash: string; explorer: string | null }[];
};

export type Meta = {
  version: string;
  spec_version: string;
  mode: "local" | "hosted";
  networks: Record<string, { chain_id: number; explorer: string | null; registry: string }>;
  models: string[];
  privy_app_id?: string | null;
  limits?: {
    daily_usd: number | null;
    spent_today_usd: number;
    per_user_usd: number | null;
    runs_per_day: number;
    max_run_usd: number | null;
    max_run_minutes: number;
    max_agents: number;
  } | null;
};

export type Me = {
  mode: "local" | "hosted";
  address: string | null;
  credits_usd?: number;
  runs_today?: number;
  history?: { ts: string; delta_usd: number; kind: string; capsule: string | null; note: string | null }[];
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

const post = <T>(path: string, body: unknown) =>
  call<T>(path, { method: "POST", body: JSON.stringify(body) });

const enc = encodeURIComponent;

export const api = {
  meta: () => call<Meta>("/meta"),
  me: () => call<Me>("/me"),
  list: () => call<CapsuleSummary[]>("/capsules"),
  detail: (n: string) => call<CapsuleDetail>(`/capsules/${enc(n)}`),
  checkpoints: (n: string) => call<Checkpoint[]>(`/capsules/${enc(n)}/checkpoints`),
  transcript: (n: string) => call<Message[]>(`/capsules/${enc(n)}/transcript`),
  compare: (n: string) => call<BranchRow[]>(`/capsules/${enc(n)}/compare`),
  verify: (n: string, onchain = false) =>
    call<VerifyResult>(`/capsules/${enc(n)}/verify${onchain ? "?onchain=true" : ""}`),
  create: (b: { name: string; goal: string; model: string; acceptance?: string }) =>
    post<CapsuleSummary>("/capsules", b),
  run: (n: string, sandbox: string) => post(`/capsules/${enc(n)}/run`, { sandbox }),
  pause: (n: string) => post(`/capsules/${enc(n)}/pause`, {}),
  restore: (n: string, checkpoint: string) => post(`/capsules/${enc(n)}/restore`, { checkpoint }),
  switchModel: (n: string, model: string) => post(`/capsules/${enc(n)}/switch`, { model }),
  fork: (n: string, checkpoint: string, models: string[], sandbox: string) =>
    post<{ branches: string[] }>(`/capsules/${enc(n)}/fork`, { checkpoint, models, run: true, sandbox }),
  promote: (n: string, branch: string) => post(`/capsules/${enc(n)}/promote`, { branch }),
  remove: (n: string) => call(`/capsules/${enc(n)}`, { method: "DELETE" }),
  privySignIn: (token: string) => post<{ address: string }>("/auth/privy", { token }),
  nonce: () => call<{ nonce: string; domain: string; chain_ids: number[] }>("/auth/nonce"),
  signIn: (message: string, signature: string) =>
    post<{ address: string }>("/auth/verify", { message, signature }),
  signOut: () => post("/auth/logout", {}),
};

/**
 * The agent `c` was branched from. Copies of a capsule keep its id, so when there are several,
 * the branch belongs to the one it is named after (`demo.b1` to `demo`).
 */
export function parentOf<T extends CapsuleSummary>(c: CapsuleSummary, list: T[]): T | undefined {
  const same = list.filter((p) => p.capsule_id === c.parent?.capsule_id && p.name !== c.name);
  return same.find((p) => c.name.startsWith(p.name + ".")) ?? same[0];
}

export function streamEvents(
  name: string,
  after: number,
  onEvent: (e: CapsuleEvent) => void,
  onStatus: (s: { status: string; running: boolean }) => void,
): () => void {
  let es: EventSource;
  let last = after;
  let retry: ReturnType<typeof setTimeout>;
  const connect = () => {
    es = new EventSource(`/api/capsules/${enc(name)}/stream?after=${last}`);
    es.addEventListener("ev", (m) => {
      const e: CapsuleEvent = JSON.parse((m as MessageEvent).data);
      last = Math.max(last, e.seq);
      onEvent(e);
    });
    es.addEventListener("status", (m) => onStatus(JSON.parse((m as MessageEvent).data)));
    // the browser gives up for good on an error reply (API restarting, agent away on another machine)
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) retry = setTimeout(connect, 1500);
    };
  };
  connect();
  return () => {
    clearTimeout(retry);
    es.close();
  };
}

export const money = (usd: number) =>
  usd === 0 ? "$0" : usd < 0.01 ? `$${usd.toFixed(4)}` : `$${usd.toFixed(2)}`;

/** Some providers' prices aren't known to the runtime; it records 0 for them, which isn't "free". */
export const unpriced = (model: string, usd: number, tokens: number) =>
  usd === 0 && tokens > 0 && !model.startsWith("fake");

export const spent = (model: string, u: Pick<Usage, "model_cost_usd" | "input_tokens">) =>
  unpriced(model, u.model_cost_usd, u.input_tokens) ? "Unknown" : money(u.model_cost_usd);

export const bytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`;

export const shortModel = (m: string) => (m.startsWith("fake") ? "scripted model" : m.split("/").pop() ?? m);

export const when = (iso: string) => {
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

/** Agents with their branches right below them. */
export function tree(list: CapsuleSummary[]) {
  const above = new Map(list.map((c) => [c.name, parentOf(c, list)?.name]));
  const roots = list.filter((c) => !above.get(c.name));
  const kids = (name: string) => list.filter((c) => above.get(c.name) === name);
  const out: { c: CapsuleSummary; depth: number }[] = [];
  const walk = (c: CapsuleSummary, depth: number) => {
    out.push({ c, depth });
    kids(c.name).forEach((k) => walk(k, depth + 1));
  };
  roots.forEach((r) => walk(r, 0));
  return out;
}
