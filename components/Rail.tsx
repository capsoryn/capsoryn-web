"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api, money, parentOf, shortModel, type CapsuleSummary } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { hasWallet, signInWithWallet } from "@/lib/wallet";
import Contained from "./Contained";
import { Dot } from "./Status";
import { usePoll } from "./usePoll";
import { useState } from "react";

const PrivySignIn = dynamic(() => import("./PrivySignIn"), { ssr: false });

function tree(list: CapsuleSummary[]) {
  const above = new Map(list.map((c) => [c.name, parentOf(c, list)?.name]));
  const roots = list.filter((c) => !above.get(c.name));
  const kids = (name: string) => list.filter((c) => above.get(c.name) === name);
  const out: { c: CapsuleSummary; depth: number }[] = [];
  const walk = (c: CapsuleSummary, depth: number) => {
    out.push({ c, depth });
    kids(c.name).forEach((k) => walk(k, depth + 1));
  };
  roots.forEach((r) => walk(r, 0));
  return out;
}

export default function Rail() {
  const path = usePathname();
  const { lang, t, setLang } = useLang();
  const [list, listErr] = usePoll(api.list, 3000);
  const [me, , reloadMe] = usePoll(api.me, 15000);
  const [meta] = usePoll(api.meta, 60000);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const needsLogin = !!listErr?.includes("sign in");
  const privy = meta?.privy_app_id;

  async function login() {
    setAuthErr(null);
    try {
      await signInWithWallet(t);
      reloadMe();
      location.reload();
    } catch (e) {
      setAuthErr(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <nav className="rail" aria-label={t("Capsules")}>
      <Link href="/" className="brand">
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
          <path d="M12.00 0.50 17.43 3.63 7.47 9.38 2.04 6.25z" fill="#8b837a" />
          <path d="M2.04 17.75 12.00 23.50 12.00 17.23 7.47 14.62 7.47 9.38 2.04 6.25z" fill="#57504a" />
          <path d="M12.00 23.50 21.96 17.75 21.96 11.48 12.00 17.23z" fill="#36312d" />
          <path d="M17.98 3.95 21.96 6.25 12.00 12.00 8.02 9.70z" fill="#ffb37f" />
          <path d="M8.02 14.30 12.00 16.60 12.00 12.00 8.02 9.70z" fill="#ff6b1a" />
          <path d="M12.00 16.60 21.96 10.85 21.96 6.25 12.00 12.00z" fill="#c4480a" />
        </svg>
        Capsoryn
      </Link>
      <Link href="/" className="rail-new">
        {t("New agent")} <span aria-hidden="true">+</span>
      </Link>
      <div className="rail-head">{t("Your agents")}</div>
      {list && list.length === 0 && <p className="rail-foot">{t("No agents yet.")}</p>}
      <ul className="rail-list">
        {list &&
          tree(list).map(({ c, depth }) => {
            const href = `/c/${encodeURIComponent(c.name)}`;
            return (
              <li key={c.name} className={`rail-item ${depth ? "child" : ""}`}>
                <Link href={href} aria-current={path === href ? "page" : undefined}>
                  <span className="nm">
                    <Dot c={c} />
                    {c.name}
                  </span>
                  <span className="sub">
                    {t(shortModel(c.model))}
                  </span>
                </Link>
              </li>
            );
          })}
      </ul>
      {listErr && !needsLogin && (
        <p className="rail-foot">
          {t("Can’t reach the Capsoryn API. Start it with")} <code>capsoryn serve</code>{lang === "en" && "."}
        </p>
      )}
      {privy && (needsLogin || me?.address) && (
        <div className="rail-foot">
          {needsLogin && <p style={{ marginTop: 0 }}>{t("Sign in with your email or wallet to run agents.")}</p>}
          <Contained fallback={<p className="notice">{t("Sign-in didn’t load. Reload the page to try again.")}</p>}>
            <PrivySignIn appId={privy} signedIn={!needsLogin} />
          </Contained>
        </div>
      )}
      {!privy && me?.mode === "hosted" && (
        <div className="rail-foot">
          {me.address ? (
            <>
              <div>
                {t("Signed in as")} <code>{me.address.slice(0, 6)}…{me.address.slice(-4)}</code>
              </div>
              <div>{t("Credits: {usd}", { usd: money(me.credits_usd ?? 0) })}</div>
              <button className="btn" style={{ marginTop: 8 }} onClick={() => api.signOut().then(() => location.reload())}>
                {t("Sign out")}
              </button>
            </>
          ) : null}
        </div>
      )}
      {needsLogin && meta && !privy && (
        <div className="rail-foot">
          <p style={{ marginTop: 0 }}>{t("Sign in with your wallet to see your agents.")}</p>
          <button className="btn primary" onClick={login} disabled={!hasWallet()}>
            {t("Sign in with wallet")}
          </button>
          {!hasWallet() && <p>{t("No browser wallet found.")}</p>}
          {authErr && <p className="notice">{authErr}</p>}
        </div>
      )}
      <div className="rail-links">
        <a href={`https://capsoryn.xyz/${lang === "zh" ? "zh/" : ""}`}>{t("Main site")}</a>
        <a href={`https://capsoryn.xyz/${lang === "zh" ? "zh/" : ""}docs/`}>{t("Docs")}</a>
        <button type="button" lang={lang === "en" ? "zh-CN" : "en"} aria-label={lang === "en" ? "中文" : "English"}
          onClick={() => setLang(lang === "en" ? "zh" : "en")}>
          {lang === "en" ? "中文" : "EN"}
        </button>
      </div>
    </nav>
  );
}
