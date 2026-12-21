import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { AppLanguage } from '../types/models';
import enDict from './en.json';
import hiDict from './hi.json';

type DictTree = typeof enDict;

interface I18nContextValue {
  lang: AppLanguage;
  transitioningTo: AppLanguage | null;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  t: (path: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const LANG_STORAGE_KEY = 'vakildesk_lang_v1';

function lookup(dict: DictTree, path: string): string {
  const parts = path.split('.');
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return path;
    }
  }
  return typeof current === 'string' ? current : path;
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'hi') return saved;
    } catch {
      // ignore storage errors
    }
    return 'en';
  });

  const [transitioningTo, setTransitioningTo] = useState<AppLanguage | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const setLang = (next: AppLanguage) => {
    if (next === lang) return;
    clearTimers();
    setTransitioningTo(next);

    // Swap dictionary mid-veil while frosted glass curtain covers the screen
    const swapTimer = window.setTimeout(() => {
      setLangState(next);
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        // ignore
      }
    }, 180);

    const endTimer = window.setTimeout(() => {
      setTransitioningTo(null);
    }, 520);

    timersRef.current.push(swapTimer, endTimer);
  };

  const toggleLang = () => setLang(lang === 'en' ? 'hi' : 'en');

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => () => clearTimers(), []);

  const t = (path: string) => {
    const dict = lang === 'hi' ? hiDict : enDict;
    return lookup(dict, path);
  };

  return (
    <I18nContext.Provider value={{ lang, transitioningTo, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
