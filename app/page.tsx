"use client";
import Composer from "@/components/Composer";
import Fleet, { Abilities } from "@/components/Fleet";
import Limits from "@/components/Limits";
import Machine from "@/components/Machine";
import { usePoll } from "@/components/usePoll";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

export default function Home() {
  const { t, lang } = useLang();
  const [list, listErr] = usePoll(api.list, 3000);
  const [meta] = usePoll(api.meta, 60000);
  const [me] = usePoll(api.me, 15000);
  const hosted = meta?.mode === "hosted";
  const signedOut = hosted && !me?.address;
  const any = !!list?.length;

  return (
    <div className="home">
      <div className="start">
        <Machine scene="run" active className="backdrop" />
        <h1>{t("Give an agent a job")}</h1>
        <p className="lede">{t("It works in steps and saves each one, so you can stop it, crash it or change its model, and it carries on.")}</p>
        <Composer meta={meta} signedOut={signedOut} list={list ?? []} />
      </div>
      {hosted && <Limits meta={meta} me={me} />}
      {any && <Fleet list={list} />}
      {!any && (list || listErr) && <Abilities site={`https://capsoryn.xyz/${lang === "zh" ? "zh/" : ""}`} />}
    </div>
  );
}
