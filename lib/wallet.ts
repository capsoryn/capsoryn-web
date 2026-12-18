// Sign-In with Ethereum using the browser wallet (EIP-1193). No extra libraries.
import { api } from "./api";
import type { T } from "./i18n";

type Eip1193 = { request: (a: { method: string; params?: unknown[] }) => Promise<any> };

export function hasWallet(): boolean {
  return typeof window !== "undefined" && !!(window as any).ethereum;
}

export async function signInWithWallet(t: T): Promise<string> {
  const eth = (window as any).ethereum as Eip1193 | undefined;
  if (!eth) throw new Error(t("No browser wallet found. Install one, then try again."));
  const [address] = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  const chainHex = (await eth.request({ method: "eth_chainId" })) as string;
  const chainId = parseInt(chainHex, 16);
  const { nonce, domain, chain_ids } = await api.nonce();
  if (!chain_ids.includes(chainId)) {
    throw new Error(t("Switch your wallet to Robinhood Chain (chain {ids}), then sign in again.", { ids: chain_ids.join(t(" or ")) }));
  }
  const checksummed = address; // the server compares case-insensitively and recovers the signer
  const message = [
    `${domain} wants you to sign in with your Ethereum account:`,
    checksummed,
    "",
    "Sign in to Capsoryn. This costs nothing and sends no transaction.",
    "",
    `URI: ${window.location.origin}`,
    "Version: 1",
    `Chain ID: ${chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${new Date().toISOString()}`,
  ].join("\n");
  const signature = (await eth.request({ method: "personal_sign", params: [message, address] })) as string;
  const res = await api.signIn(message, signature);
  return res.address;
}
