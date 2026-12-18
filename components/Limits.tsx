"use client";
import { useLang } from "@/lib/i18n";
import { money, type Me, type Meta } from "@/lib/api";

/** What a visitor may use today, and how much of the shared budget is gone. */
export default function Limits({ meta, me }: { meta: Meta; me: Me | null }) {
  const { t, lang } = useLang();
  const l = meta.limits;
  if (!l) return null;
  const used = l.daily_usd ? Math.min(1, l.spent_today_usd / l.daily_usd) : 0;
  return (
    <section className="limits" aria-label={t("Daily limits")}>
      {l.daily_usd != null && (
        <div>
          <p>
            <strong>{t("{a} of {b}", { a: money(l.spent_today_usd), b: money(l.daily_usd) })}</strong> {t("used today by everyone")}
          </p>
          <div className="meter" role="img" aria-label={t("{n}% used", { n: Math.round(used * 100) })}>
            <i style={{ width: `${used * 100}%` }} />
          </div>
        </div>
      )}
      <p>
        {me?.address ? (
          <>
            {t("You have")} <strong>{money(me.credits_usd ?? 0)}</strong> {t("and")}{" "}
            <strong>{t("{a} of {b} runs", { a: Math.max(0, l.runs_per_day - (me.runs_today ?? 0)), b: l.runs_per_day })}</strong>{lang === "en" && " "}{t("left today.")}
          </>
        ) : (
          l.per_user_usd != null
            ? t("Each person gets {usd} and {n} runs a day.", { usd: money(l.per_user_usd), n: l.runs_per_day })
            : t("Each person gets {n} runs a day.", { n: l.runs_per_day })
        )}{" "}
        {t("A run stops after {n} minutes. Limits start again at midnight UTC.", { n: l.max_run_minutes })}
      </p>
      {meta.models.some((m) => m.startsWith("gigachat/")) && (
        <p>
          {t("Your task, the conversation and the files an agent reads are sent to GigaChat, a model run by Sber. Don’t include passwords, keys or private data.")}
        </p>
      )}
    </section>
  );
}
