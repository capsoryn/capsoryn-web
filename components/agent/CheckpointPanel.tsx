"use client";
import { useState } from "react";
import { money, shortModel, unpriced, when, type Checkpoint } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** A saved step picked on the history line: what it holds, and the two things you can do from it. */
export default function CheckpointPanel({ cp, isHead, disabled, offered, current, onRestore, onFork, onClose }: {
  cp: Checkpoint; isHead: boolean; disabled: boolean; offered: string[]; current: string;
  onRestore: () => void; onFork: (models: string[]) => void; onClose: () => void;
}) {
  const t = useT();
  const [picked, setPicked] = useState<string[]>([current]);
  const [typed, setTyped] = useState(current);
  const models = offered.length ? offered.filter((m) => picked.includes(m)) : typed.split(",").map((s) => s.trim()).filter(Boolean);
  const free = unpriced(cp.model, cp.usage.cost_usd, cp.usage.input_tokens);
  return (
    <section className="cp-panel" aria-label={cp.id}>
      <div className="cp-about">
        <h2>{t("Step {n}", { n: Number(cp.id.replace(/\D/g, "")) })}{isHead && <small>{t("current")}</small>}</h2>
        <p>
          {t(free ? "Saved {when} by {m}. {n} messages so far." : "Saved {when} by {m}. {n} messages so far, {usd} spent.",
            { when: t(when(cp.created_at)), m: t(shortModel(cp.model)), n: cp.transcript_len, usd: money(cp.usage.cost_usd) })}
        </p>
      </div>
      {!isHead && (
        <div className="cp-do">
          <h3>{t("Go back")}</h3>
          <p>{t("The agent continues from this step. Later steps stay in the history.")}</p>
          <button type="button" className="btn" disabled={disabled} onClick={onRestore}>{t("Go back to this step")}</button>
        </div>
      )}
      <div className="cp-do">
        <h3>{t("Split into branches")}</h3>
        <p>{t("Each model continues from this step in its own copy.")}</p>
        {offered.length ? (
          <div className="choices" role="group" aria-label={t("Models for the branches")}>
            {offered.map((m) => (
              <button key={m} type="button" aria-pressed={picked.includes(m)}
                onClick={() => setPicked(picked.includes(m) ? picked.filter((x) => x !== m) : [...picked, m])}>
                {m.split("/").pop()}
              </button>
            ))}
          </div>
        ) : (
          <input aria-label={t("Models for the branches, comma separated")} value={typed} onChange={(e) => setTyped(e.target.value)}
            placeholder="model-a, model-b" spellCheck={false} />
        )}
        <button type="button" className="btn primary" disabled={disabled || !models.length} onClick={() => onFork(models)}>
          {models.length > 1 ? t("Start {n} branches", { n: models.length }) : t("Start a branch")}
        </button>
      </div>
      {disabled && <p className="cp-wait">{t("Pause the agent to use these.")}</p>}
      <button type="button" className="cp-close" aria-label={t("Close")} onClick={onClose}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M1 1l10 10M11 1L1 11" /></svg>
      </button>
    </section>
  );
}
