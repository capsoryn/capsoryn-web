"use client";
import { useEffect, useState } from "react";
import { money, type Me, type Meta } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** Hours and minutes until limits start again, at midnight UTC. Empty until the browser knows the time. */
function useReset() {
  const t = useT();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(1440 - (Math.floor(Date.now() / 60000) % 1440));
    tick();
    const id = setInterval(tick, 20000);
    return () => clearInterval(id);
  }, []);
  return left === null ? "" : t("{h} h {m} min", { h: Math.floor(left / 60), m: left % 60 });
}

/** What a visitor may use today, and how much of the shared budget is gone. */
export default function Limits({ meta, me }: { meta: Meta; me: Me | null }) {
  const t = useT();
  const reset = useReset();
  const l = meta.limits;
  if (!l) return null;
  const used = l.daily_usd ? Math.min(1, l.spent_today_usd / l.daily_usd) : 0;
  const mine = !!me?.address;
  const left = mine ? Math.max(0, l.runs_per_day - (me.runs_today ?? 0)) : l.runs_per_day;
  return (
    <section className="limits" aria-label={t("Today’s limits")}>
      <dl>
        <div>
          <dt>{mine ? t("Your runs left") : t("Runs for each person")}</dt>
          <dd>
            {left}
            <span className="ticks" aria-hidden="true">
              {l.runs_per_day <= 20 && Array.from({ length: l.runs_per_day }, (_, i) => <i key={i} className={i < left ? "on" : ""} />)}
            </span>
          </dd>
        </div>
        {(mine ? me.credits_usd != null : l.per_user_usd != null) && (
          <div>
            <dt>{mine ? t("Your budget left") : t("Budget for each person")}</dt>
            <dd>{money(mine ? me.credits_usd ?? 0 : l.per_user_usd ?? 0)}</dd>
          </div>
        )}
        {l.daily_usd != null && (
          <div>
            <dt>{t("Used by everyone")}</dt>
            <dd>
              {t("{a} of {b}", { a: money(l.spent_today_usd), b: money(l.daily_usd) })}
              <span className="meter" role="img" aria-label={t("{n}% used", { n: Math.round(used * 100) })}><i style={{ width: `${used * 100}%` }} /></span>
            </dd>
          </div>
        )}
        <div>
          <dt>{t("Longest run")}</dt>
          <dd>{t("{n} min", { n: l.max_run_minutes })}</dd>
        </div>
        <div>
          <dt>{t("Limits reset in")}</dt>
          <dd>{reset}</dd>
        </div>
      </dl>
    </section>
  );
}
