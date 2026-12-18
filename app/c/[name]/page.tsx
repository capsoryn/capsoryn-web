"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import CapsuleView from "@/components/CapsuleView";
import { Pill, stateOf } from "@/components/Status";
import Strand from "@/components/Strand";
import { usePoll } from "@/components/usePoll";
import {
  api,
  bytes,
  money,
  parentOf,
  shortModel,
  spent,
  streamEvents,
  unpriced,
  when,
  type CapsuleEvent,
  type Checkpoint,
  type Message,
} from "@/lib/api";
import { useT } from "@/lib/i18n";
import { describe } from "@/lib/describe";
import { currentModel, modelOrder } from "@/lib/history";

type Tab = "activity" | "conversation" | "branches" | "receipts";

export default function CapsulePage() {
  const t = useT();
  const { name } = useParams<{ name: string }>();
  const router = useRouter();
  const cname = decodeURIComponent(name);
  const [detail, detailErr, reloadDetail] = usePoll(() => api.detail(cname), 2500, [cname]);
  const [cps, , reloadCps] = usePoll(() => api.checkpoints(cname), 2500, [cname]);
  const [all] = usePoll(api.list, 3000);
  const [meta] = usePoll(api.meta, 60000);
  const [events, setEvents] = useState<CapsuleEvent[]>([]);
  const [tab, setTab] = useState<Tab>("activity");
  const [selected, setSelected] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sandbox, setSandbox] = useState("docker");

  useEffect(() => {
    setEvents([]);
    setSelected(null);
    return streamEvents(
      cname,
      -1,
      (e) => setEvents((prev) => (prev.length && prev[prev.length - 1].seq >= e.seq ? prev : [...prev, e])),
      () => {
        reloadDetail();
        reloadCps();
      },
    );
  }, [cname, reloadDetail, reloadCps]);

  // "Run started." and "Pause requested." are out of date once the run has ended
  const last = events[events.length - 1];
  const ended = last?.type === "run_ended" ? last.seq : -1;
  useEffect(() => {
    if (ended >= 0) setMsg((m) => (m?.ok ? null : m));
  }, [ended]);

  const models = useMemo(() => modelOrder(events), [events]);

  const branches = useMemo(
    () => (all ?? []).filter((c) => parentOf(c, all ?? [])?.name === cname),
    [all, cname],
  );

  async function act(label: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ text: label, ok: true });
      reloadDetail();
      reloadCps();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  if (detailErr && !detail) {
    return (
      <p className="notice">
        {detailErr.includes("no capsule") ? t("There is no agent called “{name}”.", { name: cname }) : t(detailErr)}{" "}
        <Link href="/">{t("Back to all agents")}</Link>
      </p>
    );
  }
  if (!detail) return <p className="empty">{t("Loading…")}</p>;

  const running = detail.running;
  const cp = cps?.find((c) => c.id === selected) ?? null;
  const sandboxes = meta?.mode === "hosted" ? ["docker"] : ["docker", "e2b", "unsafe-local"];

  return (
    <>
      <header className="cap-head">
        <div className="cap-text">
          <h1>{detail.name}</h1>
          <p className="goal">{detail.task.goal}</p>
          <dl className="facts">
            <div><dt>{t("State")}</dt><dd><Pill c={detail} /></dd></div>
            <div><dt>{t("Model")}</dt><dd><i className={`model m${Math.max(0, models.indexOf(detail.model)) % 3}`} />{t(shortModel(detail.model))}</dd></div>
            <div><dt>{t("Spent")}</dt><dd>{t(spent(detail.model, detail.usage))}</dd></div>
            <div><dt>{t("Tokens")}</dt><dd>{(detail.usage.input_tokens + detail.usage.output_tokens).toLocaleString()}</dd></div>
            <div><dt>{t("Sandbox time")}</dt><dd>{t("{n} s", { n: detail.usage.sandbox_seconds.toFixed(1) })}</dd></div>
            <div><dt>{t("Size")}</dt><dd>{bytes(detail.usage.storage_bytes)}</dd></div>
            {detail.parent && (
              <div>
                <dt>{t("Branched from")}</dt>
                <dd>{parentOf(detail, all ?? [])?.name ?? t("another agent")}, {detail.parent.checkpoint}</dd>
              </div>
            )}
          </dl>
        <div className="actions">
          {detail.waiting ? (
            <>
              <span className="hint">{detail.waiting === 1 ? t("Next in line.") : t("Number {n} in line.", { n: detail.waiting })}</span>
              <button className="btn" disabled={busy} onClick={() => act(t("Taken out of the line."), () => api.pause(cname))}>
                {t("Don’t run")}
              </button>
            </>
          ) : running ? (
            <button className="btn" disabled={busy} onClick={() => act(t("Pause requested. The agent stops after its current step."), () => api.pause(cname))}>
              {t("Pause")}
            </button>
          ) : (
            <>
              {sandboxes.length > 1 && <label className="field inline">
                <span className="hint">{t("Sandbox")}</span>
                <select value={sandbox} onChange={(e) => setSandbox(e.target.value)} aria-label={t("Sandbox")}>
                  {sandboxes.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>}
              <button className="btn primary" disabled={busy || detail.status === "completed"}
                title={detail.status === "completed" ? t("This agent is done. Restore an earlier checkpoint to run it again.") : undefined}
                onClick={() => act(t("Run started."), () => api.run(cname, sandbox))}>
                {detail.status === "created" ? t("Start") : t("Resume")}
              </button>
            </>
          )}
          <SwitchModel disabled={busy || running} current={detail.model} offered={meta?.models ?? []}
            onSwitch={(m) => act(t("Handed over to {m}. Resume to continue.", { m: t(shortModel(m)) }), () => api.switchModel(cname, m))} />
          {!running && (
            <button className="btn" disabled={busy} onClick={() => {
              if (confirm(t("Delete {name} and all its files? This can’t be undone.", { name: cname })))
                api.remove(cname).then(() => router.push("/"), (e) => setMsg({ text: String(e.message ?? e) }));
            }}>
              {t("Delete")}
            </button>
          )}
        </div>
        </div>
        <CapsuleView events={events} state={stateOf(detail)} cap={Math.max(0, models.indexOf(currentModel(events) ?? detail.model))} />
      </header>
      {msg && <p className={`notice ${msg.ok ? "ok" : ""}`} role="status">{t(msg.text)}</p>}

      {!msg && detail.notice && <p className="notice" role="status">{t(detail.notice)}</p>}

      <Strand checkpoints={cps ?? []} head={detail.head} running={running} branches={branches} events={events} models={models}
        selected={selected} onSelect={(id) => setSelected(id === selected ? null : id)} />

      {cp && (
        <CheckpointPanel cp={cp} isHead={cp.id === detail.head} disabled={busy || running} offered={meta?.models ?? []}
          current={detail.model}
          onRestore={() => act(t("Moved back to {id}. Resume to continue from there.", { id: cp.id }), () => api.restore(cname, cp.id))}
          onFork={(models) => act(t(models.length > 1 ? "Started {n} branches from {id}." : "Started {n} branch from {id}.", { n: models.length, id: cp.id }),
            () => api.fork(cname, cp.id, models, sandbox))} />
      )}

      <div className="tabs" role="tablist">
        {(["activity", "conversation", "branches", "receipts"] as Tab[]).map((id) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {id === "activity" ? t("Activity") : id === "conversation" ? t("Conversation") : id === "branches" ? `${t("Branches")}${branches.length ? ` (${branches.length})` : ""}` : t("Receipts")}
          </button>
        ))}
      </div>
      <section className="panel" role="tabpanel">
        {tab === "activity" && <Activity events={events} models={models} />}
        {tab === "conversation" && <Conversation name={cname} />}
        {tab === "branches" && <Branches name={cname} count={branches.length}
          onPromote={(b) => act(t("Adopted {b}.", { b }), () => api.promote(cname, b))} disabled={busy || running} />}
        {tab === "receipts" && <Receipts name={cname} />}
      </section>
    </>
  );
}

function SwitchModel({ current, offered, disabled, onSwitch }: {
  current: string; offered: string[]; disabled: boolean; onSwitch: (m: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [m, setM] = useState("");
  if (!open) return <button className="btn" disabled={disabled} onClick={() => setOpen(true)}>{t("Switch model")}</button>;
  const choices = offered.filter((o) => o !== current);
  return (
    <form className="actions" onSubmit={(e) => { e.preventDefault(); if (m) { onSwitch(m); setOpen(false); } }}>
      {choices.length ? (
        <select value={m} onChange={(e) => setM(e.target.value)} aria-label={t("New model")}>
          <option value="">{t("Choose a model")}</option>
          {choices.map((o) => <option key={o}>{o}</option>)}
        </select>
      ) : (
        <input aria-label={t("New model")} placeholder="openai/gpt-5" value={m} onChange={(e) => setM(e.target.value)} />
      )}
      <button className="btn primary" disabled={!m}>{t("Switch")}</button>
      <button type="button" className="btn" onClick={() => setOpen(false)}>{t("Cancel")}</button>
    </form>
  );
}

function CheckpointPanel({ cp, isHead, disabled, offered, current, onRestore, onFork }: {
  cp: Checkpoint; isHead: boolean; disabled: boolean; offered: string[]; current: string;
  onRestore: () => void; onFork: (models: string[]) => void;
}) {
  const t = useT();
  const [models, setModels] = useState(current);
  return (
    <div className="cp-panel">
      <div>
        <h3>{cp.id}{isHead ? t(" (current)") : ""}</h3>
        <p>
          {t(unpriced(cp.model, cp.usage.cost_usd, cp.usage.input_tokens)
            ? "Saved {when} by {m}. {n} messages so far. Files at commit"
            : "Saved {when} by {m}. {n} messages so far, {usd} spent. Files at commit",
          { when: t(when(cp.created_at)), m: t(shortModel(cp.model)), n: cp.transcript_len, usd: money(cp.usage.cost_usd) })}{" "}
          <code>{cp.workspace_commit.slice(0, 10)}</code>
        </p>
      </div>
      <div className="row">
        {!isHead && <button className="btn" disabled={disabled} onClick={onRestore}>{t("Restore here")}</button>}
        <input aria-label={t("Models for the branches, comma separated")} value={models}
          onChange={(e) => setModels(e.target.value)} size={28}
          list="offered-models" placeholder="model-a, model-b" />
        <datalist id="offered-models">{offered.map((o) => <option key={o} value={o} />)}</datalist>
        <button className="btn primary" disabled={disabled || !models.trim()}
          onClick={() => onFork(models.split(",").map((s) => s.trim()).filter(Boolean))}>
          {t("Fork from here")}
        </button>
      </div>
    </div>
  );
}

function Activity({ events, models }: { events: CapsuleEvent[]; models: string[] }) {
  const t = useT();
  const lines = events
    .map((e) => ({ e, l: describe(e, t) }))
    .filter((x) => x.l !== null)
    .reverse();
  if (!lines.length) return <p className="empty">{t("Nothing has happened yet. Start the agent to see its work here as it happens.")}</p>;
  return (
    <ol className="feed" reversed>
      {lines.map(({ e, l }) => (
        <li key={e.seq} className={`${l!.tone ?? ""} ${e.type}`}>
          <span className="t">{new Date(e.ts.replace(/(\.\d{3})\d*Z$/, "$1Z")).toLocaleTimeString([], { hour12: false })}</span>
          <code className="h" title={t("Entry hash {h}", { h: e.hash })}>{e.hash.replace(/^sha256:/, "").slice(0, 10)}</code>
          <span className="what">
            <strong>
              {e.type === "model_call" && <i className={`model m${Math.max(0, models.indexOf(e.data.model)) % 3}`} />}
              {l!.title}
            </strong>
            {l!.detail && <span className="detail">{l!.detail}</span>}
            {l!.code && <pre tabIndex={0}>{l!.code}</pre>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Conversation({ name }: { name: string }) {
  const t = useT();
  const [msgs] = usePoll(() => api.transcript(name), 4000, [name]);
  if (!msgs) return <p className="empty">{t("Loading…")}</p>;
  const text = (m: Message) => m.content.map((c) => c.text ?? "").join("");
  return (
    <div>
      {msgs.map((m, i) => (
        <div key={i} className={`msg ${m.role}`}>
          <div className="who">
            {m.role === "assistant" ? t(shortModel(m.model ?? "agent")) : m.role === "tool" ? t("Tool result") : m.role === "system" ? t("Instructions") : t("Task")}
            {m.ts && <span> {t(when(m.ts))}</span>}
          </div>
          {text(m) && <pre>{text(m)}</pre>}
          {m.tool_calls?.map((c) => (
            <pre key={c.id} className="call">{c.name}({JSON.stringify(c.arguments, null, 1)})</pre>
          ))}
        </div>
      ))}
    </div>
  );
}

function Branches({ name, count, onPromote, disabled }: {
  name: string; count: number; onPromote: (b: string) => void; disabled: boolean;
}) {
  const t = useT();
  const [rows] = usePoll(() => api.compare(name), 3000, [name, count]);
  if (!rows) return <p className="empty">{t("Loading…")}</p>;
  if (!rows.length)
    return <p className="empty">{t("No branches yet. Pick a checkpoint on the history line and fork from it to try several models on the same state.")}</p>;
  return (
    <div className="scroll-x">
    <table className="grid">
      <thead>
        <tr>
          <th>{t("Branch")}</th><th>{t("Model")}</th><th>{t("Success check")}</th>
          <th className="num">{t("Steps")}</th><th className="num">{t("Tokens")}</th><th className="num">{t("Cost")}</th>
          <th className="num">{t("Time")}</th><th>{t("Changes")}</th><th />
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.name} className={i === 0 && r.passed ? "best" : ""}>
            <td><Link href={`/c/${encodeURIComponent(r.name)}`}>{r.name}</Link></td>
            <td>{t(shortModel(r.model))}</td>
            <td>{r.passed === null ? t("Not run") : r.passed ? t("Passed") : t("Failed")}</td>
            <td className="num">{r.steps}</td>
            <td className="num">{r.tokens.toLocaleString()}</td>
            <td className="num">{unpriced(r.model, r.cost_usd, r.tokens) ? t("Unknown") : money(r.cost_usd)}</td>
            <td className="num">{t("{n} s", { n: r.wall_s.toFixed(1) })}</td>
            <td>{t("{n} files, +{a} −{b}", { n: r.files_changed, a: r.insertions, b: r.deletions })}</td>
            <td>{r.status === "completed" && <button className="btn" disabled={disabled} onClick={() => onPromote(r.name)}>{t("Adopt")}</button>}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

function Receipts({ name }: { name: string }) {
  const t = useT();
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.verify>> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function check(onchain: boolean) {
    setBusy(true);
    setErr(null);
    try {
      setRes(await api.verify(name, onchain));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    check(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  return (
    <div className="split">
      <div>
        <h3>{t("Is the record intact?")}</h3>
        <p className="note">
          {t("Every action is chained to the one before it by a hash. Changing, removing or reordering anything breaks the chain.")}
        </p>
        {res && (
          <p className={`notice ${res.ok ? "ok" : ""}`}>
            {res.ok ? t("Intact: all {n} log entries and every checkpoint match.", { n: res.events }) : res.problems.join(" ")}
          </p>
        )}
        {err && <p className="notice">{t(err)}</p>}
        <div className="actions">
          <button className="btn" disabled={busy} onClick={() => check(false)}>{t("Check again")}</button>
          <button className="btn" disabled={busy || !res?.anchors.length} onClick={() => check(true)}>
            {t("Check on-chain receipts")}
          </button>
        </div>
      </div>
      <div>
        <h3>{t("On-chain receipts")}</h3>
        {!res?.anchors.length ? (
          <p className="note">
            {t("None yet. Publish a checkpoint with")} <code>capsoryn anchor {name}</code>{t(". A receipt proves the record hasn’t changed since; it doesn’t prove the agent’s work is correct.")}
          </p>
        ) : (
          <table className="grid">
            <thead><tr><th>{t("Checkpoint")}</th><th>{t("Network")}</th><th>{t("Block")}</th><th>{t("Result")}</th></tr></thead>
            <tbody>
              {res.anchors.map((a) => {
                const c = res.onchain?.find((o) => o.tx_hash === a.tx_hash);
                return (
                  <tr key={a.tx_hash}>
                    <td>{a.checkpoint}</td>
                    <td>{a.network}</td>
                    <td>{c?.explorer ? <a href={c.explorer} target="_blank" rel="noreferrer">{a.block}</a> : a.block}</td>
                    <td>{c ? (c.ok ? t("Matches") : c.reason) : t("Not checked")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
