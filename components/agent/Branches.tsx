"use client";
import Link from "next/link";
import { usePoll } from "@/components/usePoll";
import { api, money, shortModel, unpriced } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** The branches side by side, best first, with the button that brings one back. */
export default function Branches({ name, count, onAdopt, disabled }: {
  name: string; count: number; onAdopt: (b: string) => void; disabled: boolean;
}) {
  const t = useT();
  const [rows] = usePoll(() => api.compare(name), 3000, [name, count]);
  if (!rows) return <p className="empty">{t("Loading…")}</p>;
  if (!rows.length) return <p className="empty">{t("No branches yet. Pick a step on the history line above and split from it to try several models on the same work.")}</p>;
  return (
    <div className="scroll-x">
      <table className="grid">
        <thead>
          <tr>
            <th>{t("Branch")}</th><th>{t("Model")}</th><th>{t("Success check")}</th><th className="num">{t("Steps")}</th>
            <th className="num">{t("Cost")}</th><th className="num">{t("Time")}</th><th>{t("Changes")}</th><th><span className="sr">{t("Adopt")}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.name} className={i === 0 && r.passed ? "best" : ""}>
              <td><Link href={`/c/${encodeURIComponent(r.name)}`}>{r.name}</Link></td>
              <td>{t(shortModel(r.model))}</td>
              <td className={r.passed === null ? "" : r.passed ? "good" : "bad"}>{r.passed === null ? t("Not run") : r.passed ? t("Passed") : t("Failed")}</td>
              <td className="num">{r.steps}</td>
              <td className="num">{unpriced(r.model, r.cost_usd, r.tokens) ? t("Unknown") : money(r.cost_usd)}</td>
              <td className="num">{t("{n} s", { n: r.wall_s.toFixed(1) })}</td>
              <td>{t(r.files_changed === 1 ? "{n} file, +{a} −{b}" : "{n} files, +{a} −{b}", { n: r.files_changed, a: r.insertions, b: r.deletions })}</td>
              <td>{r.status === "completed" && <button type="button" className="btn small" disabled={disabled} onClick={() => onAdopt(r.name)}>{t("Adopt")}</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
