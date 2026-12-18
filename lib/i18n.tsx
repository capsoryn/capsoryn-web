"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { PATTERNS, ZH } from "./zh";

export type Lang = "en" | "zh";
/** Translates interface text. The English text is the key; `{name}` is filled from `vars`. */
export type T = (en: string, vars?: Record<string, string | number>) => string;

const COOKIE = "capsoryn_lang";
const fill = (s: string, vars?: Record<string, string | number>) =>
  vars ? s.replace(/\{(\w+)\}/g, (all, k) => String(vars[k] ?? all)) : s;

export const translator = (lang: Lang): T => (en, vars) => {
  if (lang === "en") return fill(en, vars);
  if (ZH[en] !== undefined) return fill(ZH[en], vars);
  // messages from the server arrive as finished English sentences
  const s = fill(en, vars);
  for (const [re, zh] of PATTERNS) if (re.test(s)) return s.replace(re, zh);
  return s;
};

const Ctx = createContext<{ lang: Lang; t: T; setLang: (l: Lang) => void }>({ lang: "en", t: translator("en"), setLang: () => {} });

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, set] = useState<Lang>(initial);
  const value = useMemo(() => ({
    lang,
    t: translator(lang),
    setLang: (l: Lang) => {
      document.cookie = `${COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
      set(l);
    },
  }), [lang]);
  const { setLang } = value;

  // the main site links here with ?lang=zh
  useEffect(() => {
    const url = new URL(location.href);
    const asked = url.searchParams.get("lang");
    if (asked !== "zh" && asked !== "en") return;
    setLang(asked);
    url.searchParams.delete("lang");
    history.replaceState(history.state, "", url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;
