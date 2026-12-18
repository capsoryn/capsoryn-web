"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, type CapsuleSummary, type Meta } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { askSignIn, leaveNote, loadDraft, nameFrom, saveDraft } from "@/lib/session";

// each can be done in an empty folder with Python alone, which is what the sandbox has
const EXAMPLES = [
  { label: "Parse dates", goal: "Write dates.py with a function that parses ISO 8601 dates and times, including time zones. Add unit tests for valid and invalid input." },
  { label: "Summarise a CSV", goal: "Write report.py that reads a CSV file and prints the row count and the minimum, maximum and mean of each numeric column. Add unit tests with a small sample file." },
  { label: "Solve a sudoku", goal: "Write sudoku.py that solves a 9 by 9 sudoku given as a string of 81 digits, with 0 for empty cells. Add unit tests with one easy and one hard puzzle." },
  { label: "Check passwords", goal: "Write strength.py that scores a password from 0 to 4 and says how to improve it. Use only the standard library. Add unit tests." },
];
const CHECK = "python -m unittest";
const NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;

/** Describe a job and start an agent on it. Signed out, the button signs you in and what you typed stays. */
export default function Composer({ meta, signedOut, list }: { meta: Meta | null; signedOut: boolean; list: CapsuleSummary[] }) {
  const t = useT();
  const router = useRouter();
  const box = useRef<HTMLTextAreaElement>(null);
  const [goal, setGoal] = useState("");
  const [model, setModel] = useState("");
  const [check, setCheck] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);

  const offered = meta?.models ?? [];
  const suggested = nameFrom(goal, list.map((c) => c.name));

  useEffect(() => {
    const d = loadDraft();
    if (d) {
      setGoal(d.goal);
      setModel(d.model);
      setCheck(d.check);
      setName(d.name);
    }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (loaded.current) saveDraft(goal || check || name ? { goal, model, check, name } : null);
  }, [goal, model, check, name]);

  async function start(e?: React.FormEvent) {
    e?.preventDefault();
    setErr(null);
    if (!goal.trim()) {
      setErr(t("Describe the job first, or pick an example."));
      box.current?.focus();
      return;
    }
    if (name.trim() && !NAME.test(name.trim())) return setErr(t("A name can use lowercase letters, numbers, dots and dashes."));
    if (signedOut) return askSignIn();
    setBusy(true);
    try {
      const picked = offered.includes(model) ? model : offered[0] ?? model.trim();
      const c = await api.create({
        name: name.trim() || suggested,
        goal: goal.trim(),
        model: picked || "fake",
        acceptance: check.trim() || undefined,
      });
      saveDraft(null);
      // the agent exists even if it can't start now; its page says why and offers Start
      await api.run(c.name, "docker").catch((e2) => leaveNote(c.name, String(e2?.message ?? e2)));
      router.push(`/c/${encodeURIComponent(c.name)}`);
    } catch (e2) {
      setErr(t(e2 instanceof Error ? e2.message : String(e2)));
      setBusy(false);
    }
  }

  return (
    <form className="composer slab" onSubmit={start} aria-label={t("New agent")} noValidate>
      <label className="job">
        <span>{t("The job")}</span>
        <textarea ref={box} rows={4} value={goal} onChange={(e) => { setGoal(e.target.value); setErr(null); }}
          placeholder={t("Say what to build and what counts as done.")} maxLength={8000}
          onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && start()} />
      </label>
      <div className="examples" role="group" aria-label={t("Examples")}>
        <span>{t("Examples")}</span>
        {EXAMPLES.map((x) => (
          <button key={x.label} type="button" aria-pressed={goal === t(x.goal)}
            onClick={() => { setGoal(t(x.goal)); setCheck(CHECK); setErr(null); }}>
            {t(x.label)}
          </button>
        ))}
      </div>
      <div className="settings">
        <label>
          <span>{t("Model")}</span>
          {offered.length ? (
            <select value={offered.includes(model) ? model : offered[0]} onChange={(e) => setModel(e.target.value)}>
              {offered.map((m) => <option key={m} value={m}>{m.split("/").pop()}</option>)}
            </select>
          ) : (
            <input value={model} onChange={(e) => setModel(e.target.value)} placeholder={t("scripted test model")} spellCheck={false} />
          )}
        </label>
        <label>
          <span>{t("Success check")}</span>
          <input className="code" value={check} onChange={(e) => setCheck(e.target.value)} placeholder={t("a command, optional")} spellCheck={false} />
        </label>
        <label>
          <span>{t("Name")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={suggested} spellCheck={false} autoCapitalize="none" />
        </label>
      </div>
      <div className="launch">
        <p role={err ? "alert" : undefined} className={err ? "bad" : ""}>
          {err ?? (offered.some((m) => m.startsWith("gigachat/"))
            ? t("The job and the agent’s files are sent to GigaChat, run by Sber. Leave out passwords, keys and private data.")
            : t("It works in a sandbox with no network and saves every step."))}
        </p>
        <button className="btn primary go" disabled={busy || !meta}>
          {busy ? t("Starting…") : signedOut ? t("Sign in and start") : t("Start agent")}
        </button>
      </div>
    </form>
  );
}
