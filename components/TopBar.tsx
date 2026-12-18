"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, shortModel, tree } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import Account from "./Account";
import Menu from "./Menu";
import { Dot } from "./Status";
import { usePoll } from "./usePoll";

/** The header on every page: where you are, the other agents, the way out, and your account. */
export default function TopBar() {
  const { name } = useParams<{ name?: string }>();
  const here = name ? decodeURIComponent(name) : null;
  const { lang, t, setLang } = useLang();
  const [list, listErr] = usePoll(api.list, 3000);
  const [me] = usePoll(api.me, 15000);
  const [meta] = usePoll(api.meta, 60000);
  const signedOut = !!listErr?.includes("sign in");
  const site = `https://capsoryn.xyz/${lang === "zh" ? "zh/" : ""}`;
  const other = lang === "en" ? "zh" : "en";
  const links = (
    <>
      <a href={`${site}docs/`}>{t("Docs")}</a>
      <a href={site}>{t("Main site")}</a>
    </>
  );

  return (
    <>
      <header className="top">
        <Link href="/" className="brand" aria-label={t("Capsoryn, all agents")}>
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
            <path d="M12.00 0.50 17.43 3.63 7.47 9.38 2.04 6.25z" fill="#8b837a" />
            <path d="M2.04 17.75 12.00 23.50 12.00 17.23 7.47 14.62 7.47 9.38 2.04 6.25z" fill="#57504a" />
            <path d="M12.00 23.50 21.96 17.75 21.96 11.48 12.00 17.23z" fill="#36312d" />
            <path d="M17.98 3.95 21.96 6.25 12.00 12.00 8.02 9.70z" fill="#ffb37f" />
            <path d="M8.02 14.30 12.00 16.60 12.00 12.00 8.02 9.70z" fill="#ff6b1a" />
            <path d="M12.00 16.60 21.96 10.85 21.96 6.25 12.00 12.00z" fill="#c4480a" />
          </svg>
          <span>Capsoryn</span>
        </Link>
        {here && (
          <Menu className="top-here" align="left" title={t("Switch to another agent")} label={<span>{here}</span>}>
            {(close) => (
              <>
                <ul className="switcher">
                  {tree(list ?? []).map(({ c, depth }) => (
                    <li key={c.name} style={{ paddingLeft: depth * 18 }}>
                      <Link href={`/c/${encodeURIComponent(c.name)}`} onClick={close} aria-current={c.name === here ? "page" : undefined}>
                        <Dot c={c} /><span>{c.name}</span><small>{t(shortModel(c.model))}</small>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link className="menu-item" href="/" onClick={close}>{t("New agent")}</Link>
              </>
            )}
          </Menu>
        )}
        <nav className="top-links" aria-label={t("Site")}>{links}</nav>
        <button type="button" className="top-lang" lang={other === "zh" ? "zh-CN" : "en"}
          aria-label={other === "zh" ? "中文" : "English"} onClick={() => setLang(other)}>
          {other === "zh" ? "中文" : "EN"}
        </button>
        {meta?.mode === "hosted" && <Account meta={meta} me={me} signedIn={!signedOut && !!me?.address} />}
        <div className="top-more">
          <Menu label={t("Menu")} className="top-menu">{() => <nav className="menu-links" aria-label={t("Site")}>{links}</nav>}</Menu>
        </div>
      </header>
      {listErr && !signedOut && (
        <p className="offline" role="alert">
          {t("Can’t reach the Capsoryn API. Start it with")} <code>capsoryn serve</code>
        </p>
      )}
    </>
  );
}
