"use client";
import { money, type Me, type Meta } from "@/lib/api";

/** What a visitor may use today, and how much of the shared budget is gone. */
export default function Limits({ meta, me }: { meta: Meta; me: Me | null }) {
  const l = meta.limits;
  if (!l) return null;
  const used = l.daily_usd ? Math.min(1, l.spent_today_usd / l.daily_usd) : 0;
  return (
    <section className="limits" aria-label="Daily limits">
      {l.daily_usd != null && (
        <div>
          <p>
            <strong>{money(l.spent_today_usd)} of {money(l.daily_usd)}</strong> used today by everyone
          </p>
          <div className="meter" role="img" aria-label={`${Math.round(used * 100)}% used`}>
            <i style={{ width: `${used * 100}%` }} />
          </div>
        </div>
      )}
      <p>
        {me?.address ? (
          <>
            You have <strong>{money(me.credits_usd ?? 0)}</strong> and{" "}
            <strong>{Math.max(0, l.runs_per_day - (me.runs_today ?? 0))} of {l.runs_per_day} runs</strong> left today.
          </>
        ) : (
          <>Each person gets {l.per_user_usd != null && `${money(l.per_user_usd)} and `}{l.runs_per_day} runs a day.</>
        )}{" "}
        A run stops after {l.max_run_minutes} minutes. Limits start again at midnight UTC.
      </p>
      {meta.models.some((m) => m.startsWith("gigachat/")) && (
        <p>
          Your task, the conversation and the files an agent reads are sent to GigaChat, a model run by Sber.
          Don’t include passwords, keys or private data.
        </p>
      )}
    </section>
  );
}
