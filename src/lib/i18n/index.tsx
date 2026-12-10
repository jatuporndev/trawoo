"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { setDateLang } from "../dates";
import { common } from "./common";
import { money } from "./money";
import { social } from "./social";
import { trip } from "./trip";

export type Lang = "en" | "th";
export const LANGS: readonly (readonly [Lang, string])[] = [
  ["en", "English"],
  ["th", "ไทย"],
];

const en = { ...common.en, ...trip.en, ...money.en, ...social.en };
const th = { ...common.th, ...trip.th, ...money.th, ...social.th };
export type MsgKey = keyof typeof en;
const DICTS: Record<Lang, Record<MsgKey, string>> = { en, th };

type Vars = Record<string, string | number>;

function fill(s: string, vars?: Vars) {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** t("place.costs", { n: 3 }) → "3 costs" */
  t: (key: MsgKey, vars?: Vars) => string;
  /** Like t, but placeholders can be elements: rich("settle.pays", { from: <b>Mint</b> }) */
  rich: (key: MsgKey, vars: Record<string, ReactNode>) => ReactNode;
}

const STORE = "trawoo:lang";
const I18nContext = createContext<I18n | null>(null);

/**
 * The chosen language lives on this device (localStorage): no Firestore reads or
 * writes. English until the saved choice is read. Switching remounts the app once,
 * so plain helpers (dates) pick the new language up too.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORE);
      if (saved === "th" || saved === "en") setLangState(saved);
    } catch {
      /* private mode: stay English */
    }
  }, []);

  setDateLang(lang); // before children render
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORE, l);
    } catch {
      /* not saved; fine for this visit */
    }
  }, []);

  const value = useMemo<I18n>(() => {
    const dict = DICTS[lang];
    const t = (key: MsgKey, vars?: Vars) => fill(dict[key] ?? en[key] ?? key, vars);
    const rich = (key: MsgKey, vars: Record<string, ReactNode>) => {
      const parts = (dict[key] ?? en[key] ?? key).split(/(\{\w+\})/);
      return parts.map((p, i) => {
        const m = p.match(/^\{(\w+)\}$/);
        return <Fragment key={i}>{m && m[1] in vars ? vars[m[1]] : p}</Fragment>;
      });
    };
    return { lang, setLang, t, rich };
  }, [lang, setLang]);

  return (
    <I18nContext.Provider value={value}>
      <Fragment key={lang}>{children}</Fragment>
    </I18nContext.Provider>
  );
}

export function useT() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useT outside LanguageProvider");
  return ctx;
}
