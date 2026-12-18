"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { api, money, type Me, type Meta } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { SIGN_IN } from "@/lib/session";
import { hasWallet, signInWithWallet } from "@/lib/wallet";
import Contained from "./Contained";
import Menu from "./Menu";

const PrivySignIn = dynamic(() => import("./PrivySignIn"), { ssr: false });

/** Who is signed in and what they have left today, with the way out. */
export function AccountMenu({ who, me, meta, busy, onSignOut }: {
  who: string; me: Me | null; meta: Meta | null; busy?: boolean; onSignOut: () => void;
}) {
  const t = useT();
  const runs = meta?.limits?.runs_per_day;
  return (
    <Menu className="top-account" label={<span className="who">{who}</span>} title={t("Your account")}>
      {() => (
        <>
          <p className="menu-who">{who}</p>
          <dl className="menu-facts">
            <div><dt>{t("Left today")}</dt><dd>{money(me?.credits_usd ?? 0)}</dd></div>
            {runs != null && <div><dt>{t("Runs left")}</dt><dd>{t("{a} of {b}", { a: Math.max(0, runs - (me?.runs_today ?? 0)), b: runs })}</dd></div>}
          </dl>
          <button type="button" className="menu-item" disabled={busy} onClick={onSignOut}>{t("Sign out")}</button>
        </>
      )}
    </Menu>
  );
}

/** The header's account control on a hosted server: sign in, or who you are. */
export default function Account({ meta, me, signedIn }: { meta: Meta; me: Me | null; signedIn: boolean }) {
  const t = useT();
  if (meta.privy_app_id)
    return (
      <Contained fallback={<span className="top-err">{t("Sign-in didn’t load. Reload the page to try again.")}</span>}>
        <PrivySignIn appId={meta.privy_app_id} signedIn={signedIn} me={me} meta={meta} />
      </Contained>
    );
  return <WalletSignIn me={me} meta={meta} signedIn={signedIn} />;
}

function WalletSignIn({ me, meta, signedIn }: { me: Me | null; meta: Meta; signedIn: boolean }) {
  const t = useT();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function login() {
    setErr(null);
    if (!hasWallet()) return setErr(t("No browser wallet found. Install one, then try again."));
    setBusy(true);
    try {
      await signInWithWallet(t);
      location.reload();
    } catch (e) {
      setErr(t(e instanceof Error ? e.message : String(e)));
      setBusy(false);
    }
  }
  useEffect(() => {
    if (signedIn) return;
    const open = () => void login();
    window.addEventListener(SIGN_IN, open);
    return () => window.removeEventListener(SIGN_IN, open);
  });

  if (signedIn && me?.address)
    return <AccountMenu who={`${me.address.slice(0, 6)}…${me.address.slice(-4)}`} me={me} meta={meta}
      onSignOut={() => api.signOut().then(() => location.reload())} />;
  return (
    <div className="top-sign">
      <button type="button" className="btn small" disabled={busy} onClick={login}>{busy ? t("Signing in…") : t("Sign in")}</button>
      {err && <p className="top-err" role="alert">{err}</p>}
    </div>
  );
}
