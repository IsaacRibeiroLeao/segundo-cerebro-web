"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import pt from "@/lib/pt-BR.json";

type Locale = "en-US" | "pt-BR";
const key = "sc_language";
const change = "sc-language-change";
let memory: Locale | undefined;

function snapshot(): Locale {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "en-US" || saved === "pt-BR") return saved;
  } catch { /* Private browsing may disable storage. */ }
  return memory ?? (navigator.language.toLowerCase().startsWith("pt") ? "pt-BR" : "en-US");
}

function subscribe(update: () => void) {
  window.addEventListener(change, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(change, update);
    window.removeEventListener("storage", update);
  };
}

function selectLanguage(locale: Locale) {
  memory = locale;
  try { localStorage.setItem(key, locale); } catch { /* Keep this session usable. */ }
  window.dispatchEvent(new Event(change));
}

const english = { locale: "en-US", tr: (text: string) => text } as const;
const portuguese = {
  locale: "pt-BR",
  tr: (text: string) => Object.hasOwn(pt, text) ? pt[text as keyof typeof pt] : text,
} as const;
const Language = createContext<typeof english | typeof portuguese>(english);
export const useLanguage = () => useContext(Language);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const locale = useSyncExternalStore(subscribe, snapshot, () => "en-US");
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return <Language.Provider value={locale === "pt-BR" ? portuguese : english}>{children}</Language.Provider>;
}

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { locale } = useLanguage();
  const label = locale === "pt-BR" ? "Idioma do site" : "Site language";
  return (
    <label className={compact ? "language compact" : "language"} title={label}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" /><ellipse cx="12" cy="12" rx="4" ry="9.5" /><path d="M3 12h18"/>
      </svg>
      <span>{compact ? (locale === "pt-BR" ? "PT" : "EN") : (locale === "pt-BR" ? "Português (Brasil)" : "English")}</span>
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m2 4 4 4 4-4"/></svg>
      <select aria-label={label} value={locale} onChange={e => selectLanguage(e.target.value as Locale)}>
        <option lang="pt-BR" value="pt-BR">Português (Brasil)</option>
        <option lang="en" value="en-US">English</option>
      </select>
    </label>
  );
}
