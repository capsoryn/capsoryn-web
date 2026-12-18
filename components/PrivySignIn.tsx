"use client";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";

/**
 * Sign in with email or a wallet through Privy, then swap Privy's token for our own session
 * cookie. Loaded only on a hosted server, so a local dashboard never contacts Privy.
 */
export default function PrivySignIn({ appId, signedIn }: { appId: string; signedIn: boolean }) {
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
      <Box signedIn={signedIn} />
    </PrivyProvider>
  );
}

function Box({ signedIn }: { signedIn: boolean }) {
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
    return (
      <>
        {who && <div className="who">{t("Signed in as")} {who}</div>}
        <button className="btn" disabled={busy} onClick={signOut}>{t("Sign out")}</button>
      </>
    );
  }
  return (
    <>
      <button className="btn primary" disabled={!ready || busy} onClick={() => (authenticated ? exchange() : login())}>
        {busy ? t("Signing in…") : t("Sign in")}
      </button>
      {err && <p className="notice">{t(err)}</p>}
    </>
  );
}
