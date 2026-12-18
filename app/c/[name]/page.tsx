"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Actions from "@/components/agent/Actions";
import Activity from "@/components/agent/Activity";
import Branches from "@/components/agent/Branches";
import CheckpointPanel from "@/components/agent/CheckpointPanel";
import Conversation from "@/components/agent/Conversation";
import Files from "@/components/agent/Files";
import Receipts from "@/components/agent/Receipts";
import CapsuleView from "@/components/CapsuleView";
import { Pill, stateOf } from "@/components/Status";
import Strand from "@/components/Strand";
import { usePoll } from "@/components/usePoll";
import { api, bytes, parentOf, shortModel, spent, streamEvents, type CapsuleEvent } from "@/lib/api";
import { currentModel, modelOrder } from "@/lib/history";
import { useT } from "@/lib/i18n";
import { takeNote } from "@/lib/session";

const TABS = ["activity", "files", "conversation", "branches", "record"] as const;
type Tab = (typeof TABS)[number];

export default function AgentPage() {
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
  const [file, setFile] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sandbox, setSandbox] = useState("docker");

  useEffect(() => {
    setEvents([]);
    setSelected(null);
    setFile(null);
    const note = takeNote(cname);
    setMsg(note ? { text: note } : null);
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

  // "Pause requested." is out of date once the run has ended
  const last = events[events.length - 1];
  const ended = last?.type === "run_ended" ? last.seq : -1;
  useEffect(() => {
    if (ended >= 0) setMsg((m) => (m?.ok ? null : m));
  }, [ended]);

  const models = useMemo(() => modelOrder(events), [events]);
  const branches = useMemo(() => (all ?? []).filter((c) => parentOf(c, all ?? [])?.name === cname), [all, cname]);

  async function act(done: string | null, fn: () => Promise<unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (done) setMsg({ text: done, ok: true });
      reloadDetail();
      reloadCps();
      return true;
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : String(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (detailErr && !detail)
    return (
      <div className="lost">
        <h1>{detailErr.includes("no capsule") ? t("There is no agent called “{name}”.", { name: cname }) : t(detailErr)}</h1>
        <Link className="btn" href="/">{t("Back to all agents")}</Link>
      </div>
    );
  if (!detail) return <p className="empty">{t("Loading…")}</p>;

  const state = stateOf(detail);
  const locked = busy || detail.running || !!detail.waiting;
  const cp = cps?.find((c) => c.id === selected) ?? null;
  const offered = meta?.models ?? [];
  const sandboxes = meta?.mode === "hosted" ? ["docker"] : ["docker", "e2b", "unsafe-local"];
  const colour = `model m${Math.max(0, models.indexOf(detail.model)) % 3}`;
  const check = detail.task.acceptance?.command;
  const from = detail.parent && parentOf(detail, all ?? []);
  const label: Record<Tab, string> = {
    activity: t("Activity"), files: t("Files"), conversation: t("Conversation"),
    branches: branches.length ? `${t("Branches")} ${branches.length}` : t("Branches"), record: t("Record"),
  };

  return (
    <div className="agent">
      <header className="agent-head">
        <div>
          <p className="agent-state"><Pill c={detail} /><Standing state={state} waiting={detail.waiting} events={events} notice={detail.notice} /></p>
          <h1>{detail.name}</h1>
        </div>
        <Actions c={detail} busy={busy} offered={offered} sandboxes={sandboxes} sandbox={sandbox} setSandbox={setSandbox}
          onRun={() => act(null, () => api.run(cname, sandbox))}
          onPause={() => act(detail.waiting ? t("Taken out of the line.") : t("Pause requested. The agent stops after its current step."), () => api.pause(cname))}
          onSwitch={(m) => act(t("Handed over to {m}. Resume to continue.", { m: t(shortModel(m)) }), () => api.switchModel(cname, m))}
          onDelete={() => act(null, () => api.remove(cname)).then((ok) => ok && router.push("/"))} />
      </header>
      {msg && <p className={`notice ${msg.ok ? "ok" : ""}`} role="status">{t(msg.text)}</p>}

      <div className="history slab">
        <Strand checkpoints={cps ?? []} head={detail.head} running={detail.running} branches={branches} events={events} models={models}
          selected={selected} onSelect={(id) => setSelected(id === selected ? null : id)} />
        {cp ? (
          <CheckpointPanel key={cp.id} cp={cp} isHead={cp.id === detail.head} disabled={locked} offered={offered} current={detail.model}
            onClose={() => setSelected(null)}
            onRestore={() => act(t("Moved back to step {n}. Resume to continue from there.", { n: Number(cp.id.replace(/\D/g, "")) }), () => api.restore(cname, cp.id)).then((ok) => ok && setSelected(null))}
            onFork={(ms) => act(null, () => api.fork(cname, cp.id, ms, sandbox)).then((ok) => { if (ok) { setSelected(null); setTab("branches"); } })} />
        ) : !!cps?.length && <p className="history-hint">{t("Each square is a saved step. Pick one to go back to it or split from it.")}</p>}
      </div>

      <div className="agent-body">
        <section className="work">
          <div className="tabs" role="tablist" onKeyDown={(e) => {
            const go = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!go) return;
            const next = TABS[(TABS.indexOf(tab) + go + TABS.length) % TABS.length];
            setTab(next);
            document.getElementById(`tab-${next}`)?.focus();
          }}>
            {TABS.map((id) => (
              <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="tab-panel"
                tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{label[id]}</button>
            ))}
          </div>
          <div className="panel" id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === "activity" && <Activity events={events} models={models} running={detail.running} onFile={(p) => { setFile(p); setTab("files"); }} />}
            {tab === "files" && <Files name={cname} open={file} onOpen={setFile} />}
            {tab === "conversation" && <Conversation name={cname} />}
            {tab === "branches" && <Branches name={cname} count={branches.length} disabled={locked}
              onAdopt={(b) => act(t("Adopted {b}.", { b }), () => api.promote(cname, b))} />}
            {tab === "record" && <Receipts name={cname} />}
          </div>
        </section>

        <aside className="about">
          <CapsuleView events={events} state={state} cap={Math.max(0, models.indexOf(currentModel(events) ?? detail.model))} />
          <div className="about-job">
            <h2>{t("The job")}</h2>
            <p>{detail.task.goal}</p>
          </div>
          <dl>
            <div><dt>{t("Model")}</dt><dd><i className={colour} />{t(shortModel(detail.model))}</dd></div>
            {check && <div><dt>{t("Success check")}</dt><dd><code>{check}</code></dd></div>}
            <div><dt>{t("Spent")}</dt><dd>{t(spent(detail.model, detail.usage))}</dd></div>
            <div><dt>{t("Tokens")}</dt><dd>{(detail.usage.input_tokens + detail.usage.output_tokens).toLocaleString()}</dd></div>
            <div><dt>{t("Sandbox time")}</dt><dd>{t("{n} s", { n: detail.usage.sandbox_seconds.toFixed(1) })}</dd></div>
            <div><dt>{t("Size")}</dt><dd>{bytes(detail.usage.storage_bytes)}</dd></div>
            {detail.parent && (
              <div>
                <dt>{t("Branched from")}</dt>
                <dd>{from ? <Link href={`/c/${encodeURIComponent(from.name)}`}>{from.name}</Link> : t("another agent")}</dd>
              </div>
            )}
          </dl>
        </aside>
      </div>
    </div>
  );
}

/** One sentence on where things stand and what to do about it. */
function Standing({ state, waiting, events, notice }: {
  state: string; waiting?: number | null; events: CapsuleEvent[]; notice?: string | null;
}) {
  const t = useT();
  if (notice && state !== "running" && state !== "waiting") return <span>{t(notice)}</span>;
  const end = [...events].reverse().find((e) => e.type === "run_ended");
  const check = [...events].reverse().find((e) => e.type === "acceptance");
  const reason = end?.data.reason ? t(String(end.data.reason)) : "";
  const say =
    state === "waiting" ? (waiting === 1 ? t("Next in line.") : t("Number {n} in line.", { n: waiting ?? 0 }))
    : state === "interrupted" ? t("The run was cut off. Resume picks up at the last saved step.")
    : state === "created" ? t("Ready to start.")
    : state === "completed" ? (check?.data.passed ? t("The success check passed.") : t("The agent says the job is done."))
    : state === "running" ? t("Every step is saved as it finishes.")
    : reason;
  return <span>{say}</span>;
}
