"use client";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Me, type Meta } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { SIGN_IN } from "@/lib/session";
import { AccountMenu } from "./Account";

/**
 * Sign in with email or a wallet through Privy, then swap Privy's token for our own session
 * cookie. Loaded only on a hosted server, so a local dashboard never contacts Privy.
 */
export default function PrivySignIn({ appId, signedIn, me, meta }: { appId: string; signedIn: boolean; me: Me | null; meta: Meta }) {
  const { t } = useLang();
  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ["email", "wallet"],
        appearance: { theme: "#131110", accentColor: "#ff8a4a", landingHeader: t("Sign in to Capsoryn") },
        // signing in only proves who you are; nobody needs a new wallet for that
        embeddedWallets: { ethereum: { createOnLogin: "off" } },
      }}
    >
      <Box signedIn={signedIn} me={me} meta={meta} />
    </PrivyProvider>
  );
}

function Box({ signedIn, me, meta }: { signedIn: boolean; me: Me | null; meta: Meta }) {
  const t = useT();
  const { ready, authenticated, user, login, logout, getAccessToken } = usePrivy();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tried = useRef(false);

  const exchange = useCallback(async () => {
    setBusy(true);
    setErr(null);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Privy didn’t confirm the sign-in. Try again.");
      await api.privySignIn(token);
      location.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }, [getAccessToken]);

  useEffect(() => {
    if (ready && authenticated && !signedIn && !tried.current) {
      tried.current = true;
      void exchange();
    }
  }, [ready, authenticated, signedIn, exchange]);

  // a page can ask for this before Privy has finished loading; open the window as soon as it can
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    const ask = () => setAsked(true);
    window.addEventListener(SIGN_IN, ask);
    return () => window.removeEventListener(SIGN_IN, ask);
  }, []);
  useEffect(() => {
    if (!asked || !ready || signedIn) return;
    setAsked(false);
    if (authenticated) void exchange();
    else login();
  }, [asked, ready, signedIn, authenticated, exchange, login]);

  async function signOut() {
    setBusy(true);
    // our session first: it is the one that can run agents
    await api.signOut().catch(() => {});
    await logout().catch(() => {});
    location.reload();
  }

  if (signedIn) {
    const w = user?.wallet?.address;
    const who = user?.email?.address ?? (w ? `${w.slice(0, 6)}…${w.slice(-4)}` : null);
    return <AccountMenu who={who ?? t("Signed in")} me={me} meta={meta} busy={busy} onSignOut={signOut} />;
  }
  return (
    <div className="top-sign">
      <button type="button" className="btn small" disabled={busy || asked} onClick={() => setAsked(true)}>
        {busy || asked ? t("Signing in…") : t("Sign in")}
      </button>
      {err && <p className="top-err" role="alert">{t(err)}</p>}
    </div>
  );
}
