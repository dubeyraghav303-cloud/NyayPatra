import { useCallback, useEffect, useState } from 'react';
import type { FormTemplateId, NavSection } from '../types/models';
import { BRAND } from '../config/brand';

export type RouteStage = 'landing' | 'auth' | 'login' | 'dashboard';

export interface ParsedAppRoute {
  pathname: string;
  stage: RouteStage;
  nav: NavSection;
  caseEditId: number | null;
  templateSlug: FormTemplateId | null;
}

const SLUG_TO_TEMPLATE: Record<string, FormTemplateId> = {
  vakalatnama: 'vakalatnama',
  'nakal-arji': 'nakal_arji',
  nakal_arji: 'nakal_arji',
  fehrist: 'fehrist',
  'haziri-maafi': 'haziri_maafi',
  haziri_maafi: 'haziri_maafi',
  adjournment: 'adjournment',
  'bail-application': 'bail_application',
  bail_application: 'bail_application',
  'sec-63-bsa': 'sec_63_bsa',
  sec_63_bsa: 'sec_63_bsa',
  'ni-138-notice': 'ni_138_notice',
  ni_138_notice: 'ni_138_notice',
  'maintenance-144': 'maintenance_144',
  maintenance_144: 'maintenance_144',
  razinama: 'razinama',
  'talwana-memo': 'talwana_memo',
  talwana_memo: 'talwana_memo',
};

export function templateIdToSlug(id: string): string {
  return id.replace(/_/g, '-');
}

export function navToPath(nav: NavSection, extra?: { caseId?: number; templateId?: string }): string {
  switch (nav) {
    case 'diary':
      return '/cases';
    case 'add_case':
      return extra?.caseId ? `/cases/${extra.caseId}/edit` : '/cases/new';
    case 'ecourts':
      return '/ecourts';
    case 'dilemma':
      return '/procedure';
    case 'converter':
      return '/statutes';
    case 'studio':
      return extra?.templateId ? `/forms/${templateIdToSlug(extra.templateId)}` : '/forms';
    case 'calculators':
      return '/calculators';
    case 'fees':
      return '/ledger';
    case 'settings':
      return '/profile';
    default:
      return '/cases';
  }
}

export function parsePathname(rawPath: string): ParsedAppRoute {
  const clean = (rawPath || '/').replace(/\/+$/, '') || '/';

  if (clean === '/') {
    return { pathname: '/', stage: 'landing', nav: 'diary', caseEditId: null, templateSlug: null };
  }
  if (clean === '/signin' || clean === '/login' || clean === '/register') {
    return { pathname: '/signin', stage: 'auth', nav: 'diary', caseEditId: null, templateSlug: null };
  }
  if (clean === '/unlock' || clean === '/pin') {
    return { pathname: '/unlock', stage: 'login', nav: 'diary', caseEditId: null, templateSlug: null };
  }
  if (clean === '/cases/new') {
    return { pathname: clean, stage: 'dashboard', nav: 'add_case', caseEditId: null, templateSlug: null };
  }

  const editMatch = clean.match(/^\/cases\/(\d+)\/edit$/);
  if (editMatch) {
    return {
      pathname: clean,
      stage: 'dashboard',
      nav: 'add_case',
      caseEditId: Number(editMatch[1]),
      templateSlug: null,
    };
  }

  if (clean === '/cases') {
    return { pathname: '/cases', stage: 'dashboard', nav: 'diary', caseEditId: null, templateSlug: null };
  }
  if (clean === '/ecourts' || clean === '/import') {
    return { pathname: '/ecourts', stage: 'dashboard', nav: 'ecourts', caseEditId: null, templateSlug: null };
  }
  if (clean === '/procedure' || clean === '/dilemma') {
    return { pathname: '/procedure', stage: 'dashboard', nav: 'dilemma', caseEditId: null, templateSlug: null };
  }
  if (clean === '/statutes' || clean === '/converter') {
    return { pathname: '/statutes', stage: 'dashboard', nav: 'converter', caseEditId: null, templateSlug: null };
  }
  if (clean === '/forms' || clean.startsWith('/forms/')) {
    const seg = clean.slice('/forms/'.length);
    const tpl = seg ? SLUG_TO_TEMPLATE[seg] ?? null : null;
    return { pathname: clean, stage: 'dashboard', nav: 'studio', caseEditId: null, templateSlug: tpl };
  }
  if (clean === '/calculators') {
    return { pathname: '/calculators', stage: 'dashboard', nav: 'calculators', caseEditId: null, templateSlug: null };
  }
  if (clean === '/ledger' || clean === '/fees') {
    return { pathname: '/ledger', stage: 'dashboard', nav: 'fees', caseEditId: null, templateSlug: null };
  }
  if (clean === '/profile' || clean === '/settings') {
    return { pathname: '/profile', stage: 'dashboard', nav: 'settings', caseEditId: null, templateSlug: null };
  }

  return { pathname: '/', stage: 'landing', nav: 'diary', caseEditId: null, templateSlug: null };
}

const ROUTE_TITLES: Record<string, string> = {
  '/': `${BRAND.nameEn} — ${BRAND.taglineEn}`,
  '/signin': `Sign In — ${BRAND.nameEn}`,
  '/unlock': `Security PIN — ${BRAND.nameEn}`,
  '/cases': `Case Register & Cause List — ${BRAND.nameEn}`,
  '/cases/new': `Register New Matter — ${BRAND.nameEn}`,
  '/ecourts': `eCourts India Migration — ${BRAND.nameEn}`,
  '/procedure': `Procedural Reference — ${BRAND.nameEn}`,
  '/statutes': `BNS & BNSS Statutory Concordance — ${BRAND.nameEn}`,
  '/forms': `Court Form Studio — ${BRAND.nameEn}`,
  '/calculators': `Statutory & Court Fee Calculators — ${BRAND.nameEn}`,
  '/ledger': `Client Fee & Expense Ledger — ${BRAND.nameEn}`,
  '/profile': `Advocate Profile & Backup — ${BRAND.nameEn}`,
};

export function useAppRouter() {
  const [route, setRoute] = useState<ParsedAppRoute>(() =>
    parsePathname(typeof window !== 'undefined' ? window.location.pathname : '/'),
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const baseKey = route.pathname.startsWith('/forms/')
      ? '/forms'
      : route.pathname.endsWith('/edit')
        ? '/cases'
        : route.pathname;
    document.title = ROUTE_TITLES[baseKey] || `${BRAND.nameEn} — ${BRAND.taglineEn}`;
  }, [route.pathname]);

  const navigate = useCallback((nextPath: string, opts?: { replace?: boolean }) => {
    if (typeof window === 'undefined') return;
    const normalized = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    if (window.location.pathname !== normalized) {
      if (opts?.replace) {
        window.history.replaceState({}, '', normalized);
      } else {
        window.history.pushState({}, '', normalized);
      }
    }
    setRoute(parsePathname(normalized));
  }, []);

  return { route, navigate };
}
