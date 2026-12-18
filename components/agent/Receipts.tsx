"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** Whether the log is intact, and where its fingerprint was published. */
export default function Receipts({ name }: { name: string }) {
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
        <h2>{t("Is the record intact?")}</h2>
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
          <button type="button" className="btn small" disabled={busy} onClick={() => check(false)}>{t("Check again")}</button>
          <button type="button" className="btn small" disabled={busy || !res?.anchors.length} onClick={() => check(true)}>
            {t("Check on-chain receipts")}
          </button>
        </div>
      </div>
      <div>
        <h2>{t("On-chain receipts")}</h2>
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
