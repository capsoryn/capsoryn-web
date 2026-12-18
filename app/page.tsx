"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Limits from "@/components/Limits";
import { Pill } from "@/components/Status";
import { usePoll } from "@/components/usePoll";
import { api, shortModel, spent, when } from "@/lib/api";

export default function Home() {
  const router = useRouter();
  const [list] = usePoll(api.list, 3000);
  const [meta] = usePoll(api.meta, 60000);
  const [me] = usePoll(api.me, 15000);
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [model, setModel] = useState("");
  const [acceptance, setAcceptance] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const offered = meta?.models ?? [];
  const chosenModel = model || offered[0] || "";

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const c = await api.create({
        name: name.trim(),
        goal: goal.trim(),
        model: chosenModel.trim() || "fake",
        acceptance: acceptance.trim() || undefined,
      });
      router.push(`/c/${encodeURIComponent(c.name)}`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : String(e2));
      setBusy(false);
    }
  }

  const hosted = meta?.mode === "hosted";
  const signedOut = hosted && !me?.address;
  const roots = (list ?? []).filter((c) => !c.parent);

  return (
    <>
      <div className="overview-head">
        <div>
          <h1>Agents that keep their work</h1>
          <p className="lede">
            Each agent lives in a capsule: its task, its conversation, its files and a tamper-evident log.
            Stop it, crash it, hand it to another model or another machine, and it carries on.
          </p>
        </div>
      </div>

      {hosted && <Limits meta={meta} me={me} />}

      <form className="new-form" onSubmit={create} aria-label="Start a new agent">
        <label className="field">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="add-login-tests"
            pattern="[a-z0-9][a-z0-9._\-]{0,63}" required />
          <span className="hint">Lowercase letters, numbers, dots and dashes.</span>
        </label>
        <label className="field">
          Model
          {offered.length ? (
            <select value={chosenModel} onChange={(e) => setModel(e.target.value)}>
              {offered.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          ) : (
            <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="anthropic/claude-sonnet-5-5" />
          )}
          {!offered.length && <span className="hint">Leave empty to use the scripted test model.</span>}
        </label>
        <label className="field wide">
          What should the agent do?
          <textarea rows={3} value={goal} onChange={(e) => setGoal(e.target.value)} required
            placeholder="Add a function that parses ISO dates, with unit tests." />
        </label>
        <label className="field wide">
          How do we know it worked? <span className="hint">A command that exits 0 on success. Optional.</span>
          <input className="code" value={acceptance} onChange={(e) => setAcceptance(e.target.value)}
            placeholder="python -m unittest" />
        </label>
        <div className="wide">
          <button className="btn primary" disabled={busy || signedOut}>Create agent</button>
          {signedOut && <span className="hint"> Sign in first.</span>}
        </div>
        {err && <p className="notice wide">{err}</p>}
      </form>

      {roots.length > 0 && (
        <div className="scroll-x">
        <table className="grid">
          <thead>
            <tr>
              <th>Agent</th>
              <th>State</th>
              <th>Model</th>
              <th className="num">Model calls</th>
              <th className="num">Spent</th>
              <th>Last change</th>
            </tr>
          </thead>
          <tbody>
            {roots.map((c) => (
              <tr key={c.name}>
                <td><Link href={`/c/${encodeURIComponent(c.name)}`}>{c.name}</Link></td>
                <td><Pill c={c} /></td>
                <td>{shortModel(c.model)}</td>
                <td className="num">{c.usage.model_calls}</td>
                <td className="num">{spent(c.model, c.usage)}</td>
                <td>{when(c.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </>
  );
}
