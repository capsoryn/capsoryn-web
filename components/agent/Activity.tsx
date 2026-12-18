"use client";
import type { CapsuleEvent } from "@/lib/api";
import { money, shortModel } from "@/lib/api";
import { describe, type Line } from "@/lib/describe";
import { useT } from "@/lib/i18n";

type Row = { e: CapsuleEvent; l: Line };
type Group = { call?: CapsuleEvent; rows: Row[]; saved?: string };

/** The log as work: each model reply and what it did together, with the saved step it ended in. */
function group(events: CapsuleEvent[], t: ReturnType<typeof useT>): Group[] {
  const out: Group[] = [];
  let open: Group | null = null;
  for (const e of events) {
    if (e.type === "model_call") {
      open = { call: e, rows: [] };
      out.push(open);
      continue;
    }
    if (e.type === "checkpoint") {
      if (open) open.saved = e.data.id;
      open = null;
      continue;
    }
    // a finished run repeats what the agent said in its last step
    const l = describe(e.type === "run_ended" && e.data.status === "completed" ? { ...e, data: { ...e.data, reason: "" } } : e, t);
    if (!l) continue;
    if (open && (e.type === "tool_call" || e.type === "tool_result")) open.rows.push({ e, l });
    else {
      open = null;
      out.push({ rows: [{ e, l }] });
    }
  }
  return out.reverse();
}

const clock = (ts: string) =>
  new Date(ts.replace(/(\.\d{3})\d*Z$/, "$1Z")).toLocaleTimeString([], { hour12: false });

export default function Activity({ events, models, running, onFile }: {
  events: CapsuleEvent[]; models: string[]; running: boolean; onFile: (path: string) => void;
}) {
  const t = useT();
  const groups = group(events, t);
  if (!groups.length) return <p className="empty">{t("Nothing has happened yet. Start the agent to see its work here as it happens.")}</p>;
  return (
    <ol className="feed" reversed>
      {running && <li className="now"><span className="t" /><i className="spot" /><div>{t("Working on the next step…")}</div></li>}
      {groups.map((g) => {
        const e = g.call ?? g.rows[0].e;
        const d = g.call?.data;
        return (
          <li key={e.seq} className={g.call ? "step" : `event ${g.rows[0].l.tone ?? ""}`}>
            <time className="t" dateTime={e.ts} title={t("Entry hash {h}", { h: e.hash })}>{clock(e.ts)}</time>
            <i className={`spot ${d ? `m${Math.max(0, models.indexOf(d.model)) % 3}` : ""}`} />
            <div>
              {g.rows.map(({ e: x, l }) => (
                <div key={x.seq} className={`row ${l.tone ?? ""}`}>
                  <strong>{l.title}</strong>
                  {l.detail && (x.type === "tool_call" && x.data.name === "run_command"
                    ? <code className="cmd">{l.detail}</code>
                    : <span className="detail">{l.detail}</span>)}
                  {l.code && <button type="button" className="text-btn" onClick={() => onFile(String(x.data.arguments.path))}>{t("Open file")}</button>}
                </div>
              ))}
              {d && !g.rows.length && <div className="row"><strong>{t("Replied without taking an action")}</strong></div>}
              {d && (
                <p className="by">
                  {t(shortModel(d.model))}
                  <span>{t("{n} tokens", { n: (d.input_tokens + d.output_tokens).toLocaleString() })}</span>
                  {!!d.cost_usd && <span>{money(d.cost_usd)}</span>}
                  {g.saved && <span>{t("Saved as step {n}", { n: Number(g.saved.replace(/\D/g, "")) })}</span>}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
