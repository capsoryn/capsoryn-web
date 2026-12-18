"use client";
import { useState } from "react";
import Menu from "@/components/Menu";
import { stateOf } from "@/components/Status";
import type { CapsuleDetail } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** What you can do with the agent now: the one main action, its model, and the rest in a menu. */
export default function Actions({ c, busy, offered, sandboxes, sandbox, setSandbox, onRun, onPause, onSwitch, onDelete }: {
  c: CapsuleDetail; busy: boolean; offered: string[]; sandboxes: string[]; sandbox: string; setSandbox: (s: string) => void;
  onRun: () => void; onPause: () => void; onSwitch: (m: string) => void; onDelete: () => void;
}) {
  const t = useT();
  const state = stateOf(c);
  const still = state !== "running" && state !== "waiting";
  return (
    <div className="actions">
      {state === "waiting" ? <button type="button" className="btn" disabled={busy} onClick={onPause}>{t("Don’t run")}</button>
        : state === "running" ? <button type="button" className="btn" disabled={busy} onClick={onPause}>{t("Pause")}</button>
        : state !== "completed" && (
          <button type="button" className="btn primary" disabled={busy} onClick={onRun}>{state === "created" ? t("Start") : t("Resume")}</button>
        )}
      {still && state !== "completed" && (
        <Menu className="btn" label={t("Change model")} disabled={busy}>
          {(close) => <ModelChoice current={c.model} offered={offered} onPick={(m) => { close(); onSwitch(m); }} />}
        </Menu>
      )}
      {still && (
        <Menu className="btn" label={t("More")} disabled={busy}>
          {(close) => (
            <>
              {sandboxes.length > 1 && (
                <label className="menu-field">
                  <span>{t("Sandbox")}</span>
                  <select value={sandbox} onChange={(e) => setSandbox(e.target.value)}>
                    {sandboxes.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </label>
              )}
              <Delete name={c.name} onDelete={() => { close(); onDelete(); }} />
            </>
          )}
        </Menu>
      )}
    </div>
  );
}

function ModelChoice({ current, offered, onPick }: { current: string; offered: string[]; onPick: (m: string) => void }) {
  const t = useT();
  const [m, setM] = useState("");
  const others = offered.filter((o) => o !== current);
  if (offered.length && !others.length) return <p className="menu-note">{t("No other model is offered here.")}</p>;
  if (others.length)
    return (
      <>
        <p className="menu-note">{t("The next model gets the same job, files and conversation.")}</p>
        {others.map((o) => <button key={o} type="button" className="menu-item" onClick={() => onPick(o)}>{o.split("/").pop()}</button>)}
      </>
    );
  return (
    <form className="menu-field" onSubmit={(e) => { e.preventDefault(); if (m.trim()) onPick(m.trim()); }}>
      <label htmlFor="new-model">{t("New model")}</label>
      <input id="new-model" autoFocus value={m} onChange={(e) => setM(e.target.value)} placeholder="provider/model" spellCheck={false} />
      <button className="btn primary" disabled={!m.trim()}>{t("Switch")}</button>
    </form>
  );
}

function Delete({ name, onDelete }: { name: string; onDelete: () => void }) {
  const t = useT();
  const [sure, setSure] = useState(false);
  if (!sure) return <button type="button" className="menu-item danger" onClick={() => setSure(true)}>{t("Delete agent")}</button>;
  return (
    <div className="menu-sure">
      <p>{t("Delete {name} and all its files? This can’t be undone.", { name })}</p>
      <button type="button" className="btn danger" autoFocus onClick={onDelete}>{t("Delete")}</button>
    </div>
  );
}
