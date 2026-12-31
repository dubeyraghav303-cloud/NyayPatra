import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  CalendarDays,
  GitBranch,
  ArrowLeftRight,
  FileText,
  Settings,
  Lock,
  WifiOff,
  Calculator,
  IndianRupee,
  Cloud,
  LogOut,
  Shield,
  X,
  FileSpreadsheet,
  Menu,
  Plus,
} from 'lucide-react';
import type {
  AdvocateProfile,
  CaseRecord,
  FormStudioBridgeState,
  FormTemplateId,
  NavSection,
} from './types/models';
import {
  getAdvocateProfile,
  getRuntimeMode,
  initDatabase,
  listCases,
  listStatutes,
  restoreChamberData,
  seedDemoCases,
} from './db/db';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { BRAND } from './config/brand';
import { BrandMark } from './components/BrandMark';
import { navToPath, templateIdToSlug, useAppRouter } from './router/useAppRouter';
import { installMagneticButtons } from './utils/magneticButtons';
import { LandingPage } from './components/LandingPage';
import { AuthLoginScreen } from './components/AuthLoginScreen';
import { PinLockScreen } from './components/PinLockScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SlidingLangToggle } from './components/SlidingLangToggle';
import {
  signOutChamber,
  subscribeChamberAuth,
  type ChamberAuthUser,
} from './firebase/auth';
import { isFirebaseConfigured } from './firebase/config';
import {
  deleteCaseFromFirestore,
  pullCloudChamberSnapshot,
  syncCaseToFirestore,
  syncProfileToFirestore,
} from './firebase/sync';
import {
  ChamberStageOverlay,
  LanguageTransitionOverlay,
  type StageTransitionKind,
} from './components/TransitionOverlays';
import {
  ChamberShimmer,
  computeFlyVector,
  FlyTokenOverlay,
  type FlyingTokenState,
} from './components/MicroInteractions';
import { ToastBanner, type ToastItem } from './components/ToastBanner';
import { CaseDiaryModule } from './modules/CaseDiaryModule';

const AddCasePage = lazy(() =>
  import('./modules/AddCasePage').then((m) => ({ default: m.AddCasePage })),
);
const DilemmaAssistantModule = lazy(() =>
  import('./modules/DilemmaAssistantModule').then((m) => ({ default: m.DilemmaAssistantModule })),
);
const StatuteConverterModule = lazy(() =>
  import('./modules/StatuteConverterModule').then((m) => ({ default: m.StatuteConverterModule })),
);
const SettingsModule = lazy(() =>
  import('./modules/SettingsModule').then((m) => ({ default: m.SettingsModule })),
);

const FormStudioModule = lazy(() =>
  import('./modules/FormStudioModule').then((m) => ({ default: m.FormStudioModule })),
);
const CalculatorsModule = lazy(() =>
  import('./modules/CalculatorsModule').then((m) => ({ default: m.CalculatorsModule })),
);
const FeeLedgerModule = lazy(() =>
  import('./modules/FeeLedgerModule').then((m) => ({ default: m.FeeLedgerModule })),
);
const EcourtsImportModule = lazy(() =>
  import('./modules/EcourtsImportModule').then((m) => ({ default: m.EcourtsImportModule })),
);

const UNLOCK_SESSION_KEY = 'nyaypatra_unlocked_v1';

const NyayPatraShell: React.FC = () => {
  const { lang, transitioningTo, t } = useI18n();
  const { route, navigate } = useAppRouter();

  const [ready, setReady] = useState(false);
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && sessionStorage.getItem(UNLOCK_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [stageTransition, setStageTransition] = useState<StageTransitionKind>(null);
  const [editingCase, setEditingCase] = useState<CaseRecord | null>(null);
  const [navHandoff, setNavHandoff] = useState(false);
  const syncedUidRef = useRef<string | null>(null);

  const [profile, setProfile] = useState<AdvocateProfile | null>(null);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [authUser, setAuthUser] = useState<ChamberAuthUser | null>(null);
  const [statuteCount, setStatuteCount] = useState<number>(44);
  const [bridgeState, setBridgeState] = useState<FormStudioBridgeState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [flyingToken, setFlyingToken] = useState<FlyingTokenState | null>(null);
  const privacyDialogRef = useRef<HTMLDialogElement>(null);
  const mobileMenuDialogRef = useRef<HTMLDialogElement>(null);

  const stage = route.stage;
  const activeNav = route.nav;

  // Gliding Sidebar Active Pill measurements
  const navContainerRef = useRef<HTMLDivElement>(null);
  const navItemRefs = useRef<Partial<Record<NavSection, HTMLAnchorElement | null>>>({});
  const [pillRect, setPillRect] = useState<{ top: number; height: number } | null>(null);

  const handoffTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return installMagneticButtons();
  }, []);

  const notify = useCallback(
    (message: string, tone: 'info' | 'success' | 'warning' = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const triggerFly = useCallback(
    (sourceEl: HTMLElement | null, target: NavSection, label: string) => {
      const vector = computeFlyVector(sourceEl, target, label);
      if (!vector) return;
      setFlyingToken(vector);
      setTimeout(() => {
        setFlyingToken((curr) => (curr?.id === vector.id ? null : curr));
      }, 620);
    },
    [],
  );

  const refreshCases = useCallback(
    async (changedCase?: CaseRecord) => {
      const all = await listCases();
      setCases(all);
      // Single-document Firestore write (eliminates N-doc write storms)
      if (changedCase && authUser && !authUser.uid.startsWith('local_')) {
        void syncCaseToFirestore(authUser.uid, changedCase);
      }
    },
    [authUser],
  );

  useEffect(() => {
    return subscribeChamberAuth((user) => {
      setAuthUser(user);
    });
  }, []);

  // Merge cloud snapshot once per authenticated Firebase user
  useEffect(() => {
    if (!ready || !authUser || authUser.uid.startsWith('local_')) return;
    if (syncedUidRef.current === authUser.uid) return;
    syncedUidRef.current = authUser.uid;
    let cancelled = false;
    const pullAndMerge = async () => {
      const snapshot = await pullCloudChamberSnapshot(authUser.uid);
      if (!snapshot || cancelled) return;
      const currentProfile = await getAdvocateProfile();
      const mergedProfile: AdvocateProfile = {
        ...currentProfile,
        ...(snapshot.profile ?? {}),
        id: 1,
        pin_hash: currentProfile.pin_hash || '',
      };
      const hasAnyData =
        Boolean(snapshot.profile) ||
        snapshot.cases.length > 0 ||
        snapshot.fees.length > 0 ||
        snapshot.errands.length > 0;
      if (!hasAnyData) return;
      const result = await restoreChamberData(
        {
          advocate_profile: mergedProfile,
          cases: snapshot.cases,
          fee_entries: snapshot.fees,
          errands: snapshot.errands,
        },
        'merge',
      );
      if (!cancelled) {
        setProfile(result.profile);
        setCases(await listCases());
        if (result.added > 0) {
          notify(
            lang === 'hi'
              ? `क्लाउड से ${result.added} प्रकरण सिंक किए गए।`
              : `Synced ${result.added} matters from cloud backup.`,
            'info',
          );
        }
      }
    };
    void pullAndMerge();
    return () => {
      cancelled = true;
    };
  }, [authUser, lang, notify, ready]);

  // Enforce PIN unlock guard on direct dashboard route URLs (/cases, /ledger, /forms, /profile, ...)
  useEffect(() => {
    if (!ready) return;
    if (stage === 'dashboard' && !unlocked) {
      navigate('/unlock', { replace: true });
    }
  }, [navigate, ready, stage, unlocked]);

  // Sync deep-linked /cases/:id/edit URL to editingCase state
  useEffect(() => {
    if (route.caseEditId && cases.length > 0) {
      const found = cases.find((c) => c.id === route.caseEditId) ?? null;
      if (found) setEditingCase(found);
    } else if (route.pathname === '/cases/new') {
      setEditingCase(null);
    }
  }, [route.caseEditId, route.pathname, cases]);

  // Sync deep-linked /forms/:templateSlug URL to Form Studio
  useEffect(() => {
    if (route.templateSlug) {
      setBridgeState((prev) => ({
        ...prev,
        templateId: route.templateSlug!,
      }));
    }
  }, [route.templateSlug]);

  const switchNavWithHandoff = useCallback(
    (next: NavSection, extra?: { caseId?: number; templateId?: string }) => {
      const nextPath = navToPath(next, extra);
      if (next === activeNav && nextPath === route.pathname) return;
      if (handoffTimerRef.current) window.clearTimeout(handoffTimerRef.current);
      navigate(nextPath);
      setNavHandoff(true);
      handoffTimerRef.current = window.setTimeout(() => {
        setNavHandoff(false);
      }, 170);
    },
    [activeNav, navigate, route.pathname],
  );

  const openWorkspaceWithAnimation = useCallback(() => {
    setStageTransition('to-pin');
    window.setTimeout(() => {
      navigate(authUser ? '/unlock' : '/signin');
    }, 180);
    window.setTimeout(() => {
      setStageTransition(null);
    }, 500);
  }, [authUser, navigate]);

  const openPinWithAnimation = useCallback(() => {
    setStageTransition('to-pin');
    try {
      sessionStorage.removeItem(UNLOCK_SESSION_KEY);
    } catch {
      // ignore storage errors
    }
    setUnlocked(false);
    window.setTimeout(() => {
      navigate('/unlock');
    }, 180);
    window.setTimeout(() => {
      setStageTransition(null);
    }, 500);
  }, [navigate]);

  const handleSignOut = useCallback(async () => {
    await signOutChamber();
    try {
      sessionStorage.removeItem(UNLOCK_SESSION_KEY);
    } catch {
      // ignore storage errors
    }
    syncedUidRef.current = null;
    setUnlocked(false);
    setAuthUser(null);
    navigate('/signin');
    notify('Signed out of account.', 'info');
  }, [navigate, notify]);

  const handleUnlock = useCallback(
    async (enterDemo = false, destinationPath = '/cases') => {
      setStageTransition('unlock');
      try {
        sessionStorage.setItem(UNLOCK_SESSION_KEY, '1');
      } catch {
        // ignore storage errors
      }
      setUnlocked(true);
      if (enterDemo && cases.length === 0) {
        const { inserted } = await seedDemoCases();
        await refreshCases();
        if (inserted > 0) {
          notify(`Loaded ${inserted} MP/UP district court sample matters.`, 'success');
        }
      }
      window.setTimeout(() => {
        navigate(destinationPath);
        setNavHandoff(true);
        handoffTimerRef.current = window.setTimeout(() => {
          setNavHandoff(false);
        }, 200);
      }, 180);
      window.setTimeout(() => {
        setStageTransition(null);
      }, 500);
    },
    [cases.length, navigate, notify, refreshCases],
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeNav, stage]);

  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      await initDatabase();
      const [prof, allCases, statutes] = await Promise.all([
        getAdvocateProfile(),
        listCases(),
        listStatutes(),
      ]);
      if (mounted) {
        setProfile(prof);
        setCases(allCases);
        setStatuteCount(statutes.length);
        setReady(true);
      }
    };
    void bootstrap();
    return () => {
      mounted = false;
      if (handoffTimerRef.current) window.clearTimeout(handoffTimerRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    if (stage !== 'dashboard') return;
    const container = navContainerRef.current;
    const pillKey: NavSection = activeNav === 'add_case' ? 'diary' : activeNav;
    const activeEl = navItemRefs.current[pillKey];
    if (!container || !activeEl) {
      setPillRect(null);
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const itemRect = activeEl.getBoundingClientRect();
    setPillRect({
      top: itemRect.top - containerRect.top,
      height: itemRect.height,
    });
  }, [activeNav, stage, lang, cases.length]);

  const handleBridgeFromDilemma = (
    templateId: FormTemplateId,
    sourceLabel: string,
    sourceEl?: HTMLElement | null,
  ) => {
    triggerFly(sourceEl ?? null, 'studio', templateId.replace('_', ' '));
    setBridgeState({
      templateId,
      caseId: cases[0]?.id,
      sourceContext: sourceLabel,
    });
    setTimeout(() => {
      switchNavWithHandoff('studio', { templateId });
    }, 180);
  };

  const handleOpenCaseInStudio = (caseId: number, sourceEl?: HTMLElement | null) => {
    const targetCase = cases.find((c) => c.id === caseId);
    triggerFly(sourceEl ?? null, 'studio', targetCase?.case_number || 'Form Studio');
    setBridgeState({
      caseId,
      templateId: 'vakalatnama',
    });
    setTimeout(() => {
      switchNavWithHandoff('studio', { templateId: 'vakalatnama' });
    }, 180);
  };

  if (!ready || !profile) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-12">
        <div className="mb-6 flex items-center gap-3">
          <div className="h-8 w-8 rounded-[3px] vd-shimmer" />
          <div className="h-5 w-48 rounded-[3px] vd-shimmer" />
        </div>
        <ChamberShimmer rows={6} />
      </div>
    );
  }

  const overlays = (
    <>
      <LanguageTransitionOverlay targetLang={transitioningTo} />
      <ChamberStageOverlay kind={stageTransition} lang={lang} />
      <ToastBanner toasts={toasts} onDismiss={dismissToast} />
    </>
  );

  // URL: /
  if (stage === 'landing') {
    return (
      <>
        <LandingPage
          onOpenWorkspace={openWorkspaceWithAnimation}
          onEnterDemo={() => void handleUnlock(true, '/cases')}
          onNavigatePath={(path) => void handleUnlock(true, path)}
          statuteCount={statuteCount}
          caseCount={cases.length}
        />
        {overlays}
      </>
    );
  }

  // URL: /signin
  if (stage === 'auth') {
    return (
      <>
        <AuthLoginScreen
          onAuthenticated={(user) => {
            setAuthUser(user);
            openPinWithAnimation();
          }}
          onEnterDemo={() => void handleUnlock(true, '/cases')}
          onBackToLanding={() => navigate('/')}
          notify={notify}
        />
        {overlays}
      </>
    );
  }

  // URL: /unlock (also covers locked direct routes before redirect settles)
  if (stage === 'login' || (stage === 'dashboard' && !unlocked)) {
    return (
      <>
        <PinLockScreen
          profile={profile}
          onUnlock={(demo) => void handleUnlock(Boolean(demo), '/cases')}
          onBackToLanding={() => navigate(authUser ? '/' : '/signin')}
        />
        {overlays}
      </>
    );
  }

  // URLs: /cases, /cases/new, /cases/:id/edit, /ecourts, /procedure, /statutes, /forms, /forms/:id, /calculators, /ledger, /profile
  const primaryNavItems: Array<{
    id: NavSection;
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'diary', href: '/cases', label: t('nav.diary'), icon: CalendarDays },
    { id: 'ecourts', href: '/ecourts', label: t('nav.ecourts'), icon: FileSpreadsheet },
    { id: 'dilemma', href: '/procedure', label: t('nav.dilemma'), icon: GitBranch },
    { id: 'converter', href: '/statutes', label: t('nav.converter'), icon: ArrowLeftRight },
    { id: 'studio', href: '/forms', label: t('nav.studio'), icon: FileText },
    { id: 'calculators', href: '/calculators', label: t('nav.calculators'), icon: Calculator },
    { id: 'fees', href: '/ledger', label: t('nav.fees'), icon: IndianRupee },
  ];

  const allNavItems = [
    ...primaryNavItems,
    { id: 'settings' as NavSection, href: '/profile', label: t('nav.settings'), icon: Settings },
  ];

  const activeNavMeta =
    activeNav === 'add_case'
      ? {
          id: 'add_case' as NavSection,
          href: route.pathname,
          label: editingCase ? t('diary.editCase') : t('nav.addCase'),
          icon: CalendarDays,
        }
      : allNavItems.find((item) => item.id === activeNav) ?? primaryNavItems[0];

  const modeLabel =
    getRuntimeMode() === 'sqlite-tauri' ? t('app.sqliteMode') : t('app.browserMode');

  const todayFormattedDate = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="flex min-h-[100dvh] bg-white text-[#141413]">
      {/* Left Architectural Navigation Rail */}
      <aside className="no-print vd-glass-subtle sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-[#E4E4DF] md:flex">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
          className="flex h-14 items-center gap-2.5 border-b border-[#E4E4DF] px-4 text-left hover:bg-white/80 transition-colors"
        >
          <BrandMark className="h-7 w-7" />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold leading-tight tracking-[-0.02em] text-[#141413]">
              {BRAND.nameEn}
            </div>
            <div className="truncate text-[11px] leading-tight text-[#6E6E68]">
              {t('app.tagline')}
            </div>
          </div>
        </a>

        <div ref={navContainerRef} className="relative flex flex-1 flex-col">
          {pillRect && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2.5 z-0 rounded-[3px] border border-[#E4E4DF] bg-white shadow-[0_1px_3px_rgba(20,20,19,0.05)] transition-[transform,height] duration-280 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{
                transform: `translateY(${pillRect.top}px)`,
                height: `${pillRect.height}px`,
              }}
            />
          )}

          <nav aria-label="Primary" className="relative z-10 flex-1 space-y-0.5 px-2.5 py-3">
            {primaryNavItems.map((item) => {
              const Icon = item.icon;
              const active =
                activeNav === item.id || (item.id === 'diary' && activeNav === 'add_case');
              return (
                <a
                  key={item.id}
                  href={item.href}
                  ref={(el) => {
                    navItemRefs.current[item.id] = el;
                  }}
                  data-nav-target={item.id}
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    switchNavWithHandoff(item.id);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-[3px] px-3 py-2 text-left text-[13px] transition-colors ${
                    active
                      ? 'font-semibold text-[#141413]'
                      : 'font-medium text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#141413]' : 'text-[#6E6E68]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'diary' && (
                    <span className="font-sans text-[11px] font-medium text-[#6E6E68] tabular-nums-strict">
                      {cases.length}
                    </span>
                  )}
                </a>
              );
            })}
          </nav>

          <div className="relative z-10 border-t border-[#E4E4DF] px-2.5 py-2">
            <a
              href="/profile"
              ref={(el) => {
                navItemRefs.current.settings = el;
              }}
              data-nav-target="settings"
              aria-current={activeNav === 'settings' ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                switchNavWithHandoff('settings');
              }}
              className={`flex w-full items-center gap-2.5 rounded-[3px] px-3 py-2 text-left text-[13px] transition-colors ${
                activeNav === 'settings'
                  ? 'font-semibold text-[#141413]'
                  : 'font-medium text-[#575752] hover:text-[#141413]'
              }`}
            >
              <Settings
                className={`h-4 w-4 shrink-0 ${
                  activeNav === 'settings' ? 'text-[#141413]' : 'text-[#6E6E68]'
                }`}
              />
              <span className="truncate">{t('nav.settings')}</span>
            </a>
          </div>
        </div>

        {/* Advocate Identity & Security Footer */}
        <div className="border-t border-[#E4E4DF] px-4 py-3.5 space-y-2.5">
          <div className="border-b border-[#E4E4DF] pb-2.5">
            <div
              className={`truncate text-xs font-semibold text-[#141413] ${
                lang === 'hi' ? 'lang-hi' : ''
              }`}
            >
              {lang === 'hi' ? profile.full_name_hi || profile.full_name_en : profile.full_name_en}
            </div>
            <div className="mt-0.5 truncate font-sans text-[11px] tracking-[-0.01em] text-[#6E6E68] tabular-nums-strict">
              {profile.bar_council_no}
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#6E6E68]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#3A3A36]">
              {isFirebaseConfigured() && authUser && !authUser.uid.startsWith('local_') ? (
                <>
                  <Cloud className="h-3 w-3 text-[#14532D]" />
                  <span>{lang === 'hi' ? 'क्लाउड सिंक' : 'Cloud Sync'}</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-[#14532D]" />
                  <span>{modeLabel}</span>
                </>
              )}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={openPinWithAnimation}
                className="inline-flex items-center gap-1 rounded-[2px] px-1.5 py-1 text-[11px] font-medium text-[#575752] hover:bg-[#FDF3F2] hover:text-[#8C1D18]"
                title={t('app.lockChamber')}
              >
                <Lock className="h-3 w-3" />
                <span>{lang === 'hi' ? 'लॉक' : 'Lock'}</span>
              </button>
              {authUser && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center rounded-[2px] p-1 text-[#6E6E68] hover:bg-[#FDF3F2] hover:text-[#8C1D18]"
                  title={lang === 'hi' ? 'साइन आउट' : 'Sign Out'}
                  aria-label="Sign out"
                >
                  <LogOut className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => privacyDialogRef.current?.showModal()}
            className="flex w-full items-center gap-1.5 pt-1 text-[10.5px] text-[#6E6E68] hover:text-[#141413]"
          >
            <Shield className="h-3 w-3" />
            <span>
              {lang === 'hi' ? 'गोपनीयता एवं विधिक अस्वीकरण' : 'Privacy & Legal Disclaimer'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print vd-glass sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-x-0 border-t-0 px-4 sm:px-6 md:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="flex items-center gap-2 md:hidden"
            >
              <BrandMark className="h-7 w-7" />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold leading-none text-[#141413]">
                  {BRAND.nameEn}
                </div>
                <div className="mt-0.5 truncate text-[10.5px] leading-none text-[#6E6E68]">
                  {activeNavMeta.label}
                </div>
              </div>
            </a>

            <div className="hidden items-center gap-3 md:flex">
              <span className="text-xs font-semibold text-[#141413]">{activeNavMeta.label}</span>
              <span aria-hidden="true" className="h-3.5 w-px bg-[#E4E4DF]" />
              <span className="font-sans text-xs font-medium text-[#575752] tabular-nums-strict">
                {todayFormattedDate}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <SlidingLangToggle />
          </div>
        </header>

        {/* Active Route Viewport (pb-24 on mobile clears fixed bottom tab bar) */}
        <main className="flex-1 bg-white px-4 py-5 pb-24 sm:px-6 md:px-8 md:py-8">
          <div className="mx-auto w-full max-w-[1240px]">
            {navHandoff ? (
              <div className="space-y-4">
                <div className="h-6 w-56 rounded-[2px] vd-shimmer" />
                <div className="h-3.5 w-80 rounded-[2px] vd-shimmer" />
                <div className="pt-2">
                  <ChamberShimmer rows={5} />
                </div>
              </div>
            ) : (
              <div key={activeNav} className="vd-page-reveal">
                {activeNav === 'diary' && (
                  <CaseDiaryModule
                    cases={cases}
                    profile={profile}
                    onRefreshCases={refreshCases}
                    onDeleteCaseCloud={(id) => {
                      if (authUser && !authUser.uid.startsWith('local_')) {
                        void deleteCaseFromFirestore(authUser.uid, id);
                      }
                    }}
                    onOpenInFormStudio={handleOpenCaseInStudio}
                    onSendEvidenceToBsa={(caseId, sha256, fileDesc) => {
                      setBridgeState({
                        templateId: 'sec_63_bsa',
                        caseId,
                        sourceContext: 'Offline Case File Vault',
                        prefillHash: sha256,
                        prefillRecordDescription: fileDesc,
                      });
                      switchNavWithHandoff('studio', { templateId: 'sec_63_bsa' });
                    }}
                    onOpenAddCasePage={() => {
                      setEditingCase(null);
                      switchNavWithHandoff('add_case');
                    }}
                    onOpenEditCasePage={(item) => {
                      setEditingCase(item);
                      switchNavWithHandoff('add_case', { caseId: item.id });
                    }}
                    notify={notify}
                  />
                )}

                {activeNav === 'add_case' && (
                  <Suspense fallback={<ChamberShimmer rows={4} />}>
                    <AddCasePage
                      editingCase={editingCase}
                      onCancel={() => {
                        setEditingCase(null);
                        switchNavWithHandoff('diary');
                      }}
                      onSaved={async (saved) => {
                        await refreshCases(saved);
                        setEditingCase(null);
                        switchNavWithHandoff('diary');
                      }}
                      onTriggerFly={triggerFly}
                      notify={notify}
                    />
                  </Suspense>
                )}

                {activeNav === 'ecourts' && (
                  <Suspense fallback={<ChamberShimmer rows={4} />}>
                    <EcourtsImportModule
                      existingCases={cases}
                      onImported={refreshCases}
                      onNavigateToCases={() => switchNavWithHandoff('diary')}
                      notify={notify}
                    />
                  </Suspense>
                )}

                {activeNav === 'dilemma' && (
                  <Suspense fallback={<ChamberShimmer rows={4} />}>
                    <DilemmaAssistantModule onBridgeToFormStudio={handleBridgeFromDilemma} />
                  </Suspense>
                )}

                {activeNav === 'converter' && (
                  <Suspense fallback={<ChamberShimmer rows={4} />}>
                    <StatuteConverterModule
                      onOpenFormTemplate={(templateId) => {
                        setBridgeState({
                          templateId,
                          caseId: cases[0]?.id,
                          sourceContext: 'BNS / BNSS / BSA Concordance',
                        });
                        switchNavWithHandoff('studio', { templateId });
                      }}
                    />
                  </Suspense>
                )}

                {activeNav === 'studio' && (
                  <Suspense fallback={<ChamberShimmer rows={5} />}>
                    <FormStudioModule
                      cases={cases}
                      profile={profile}
                      bridgeState={bridgeState}
                      onClearBridge={() => setBridgeState(null)}
                      onTemplateUrlChange={(tplId) =>
                        navigate(`/forms/${templateIdToSlug(tplId)}`, { replace: true })
                      }
                      notify={notify}
                    />
                  </Suspense>
                )}

                {activeNav === 'calculators' && (
                  <Suspense fallback={<ChamberShimmer rows={4} />}>
                    <CalculatorsModule
                      onOpenFormTemplate={(payload) => {
                        setBridgeState({
                          templateId: payload.templateId,
                          caseId: cases[0]?.id,
                          sourceContext: 'Sec. 138 NI Act Calculator',
                          prefillChequeDate: payload.chequeDate,
                          prefillReturnMemoDate: payload.returnMemoDate,
                        });
                        switchNavWithHandoff('studio', { templateId: payload.templateId });
                      }}
                    />
                  </Suspense>
                )}

                {activeNav === 'fees' && (
                  <Suspense fallback={<ChamberShimmer rows={4} />}>
                    <FeeLedgerModule
                      cases={cases}
                      profile={profile}
                      authUid={authUser?.uid}
                      notify={notify}
                    />
                  </Suspense>
                )}

                {activeNav === 'settings' && (
                  <Suspense fallback={<ChamberShimmer rows={4} />}>
                    <SettingsModule
                      profile={profile}
                      casesCount={cases.length}
                      onProfileUpdated={(updated) => {
                        setProfile(updated);
                        if (authUser && !authUser.uid.startsWith('local_')) {
                          void syncProfileToFirestore(authUser.uid, updated);
                        }
                      }}
                      onCasesSeeded={refreshCases}
                      notify={notify}
                    />
                  </Suspense>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (< md) — Safe-Area Padded */}
      <nav
        aria-label="Mobile primary navigation"
        className="no-print vd-glass vd-safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-x-0 border-b-0 pt-1.5 md:hidden"
      >
        {[
          { id: 'diary' as NavSection, href: '/cases', shortEn: 'Cases', shortHi: 'केस', icon: CalendarDays },
          { id: 'add_case' as NavSection, href: '/cases/new', shortEn: '+ Add', shortHi: 'नया', icon: Plus },
          { id: 'fees' as NavSection, href: '/ledger', shortEn: 'Ledger', shortHi: 'लेजर', icon: IndianRupee },
          { id: 'studio' as NavSection, href: '/forms', shortEn: 'Forms', shortHi: 'प्रपत्र', icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeNav === tab.id;
          return (
            <a
              key={tab.id}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                if (tab.id === 'add_case') setEditingCase(null);
                switchNavWithHandoff(tab.id);
              }}
              className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 px-1 text-[10.5px] transition-colors ${
                active ? 'font-semibold text-[#141413]' : 'font-medium text-[#575752]'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-[#141413]' : 'text-[#575752]'}`} />
              <span className="truncate">{lang === 'hi' ? tab.shortHi : tab.shortEn}</span>
            </a>
          );
        })}

        <button
          type="button"
          data-no-magnet="true"
          onClick={() => mobileMenuDialogRef.current?.showModal()}
          className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 px-1 text-[10.5px] ${
            ['ecourts', 'dilemma', 'converter', 'calculators', 'settings'].includes(activeNav)
              ? 'font-semibold text-[#141413]'
              : 'font-medium text-[#575752]'
          }`}
        >
          <Menu className="h-4 w-4" />
          <span>{lang === 'hi' ? 'अधिक' : 'More'}</span>
        </button>
      </nav>

      {/* Mobile Full-Menu Drawer (<dialog>) */}
      <dialog
        ref={mobileMenuDialogRef}
        aria-labelledby="mobile-nav-title"
        className="m-auto w-[calc(100vw-1.25rem)] max-w-sm border border-[#E4E4DF] bg-white p-0 text-[#141413] shadow-[0_24px_48px_rgba(20,20,19,0.2)]"
      >
        <div className="flex items-center justify-between border-b border-[#E4E4DF] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-6 w-6" />
            <div>
              <h2 id="mobile-nav-title" className="text-sm font-semibold text-[#141413]">
                {BRAND.nameEn}
              </h2>
              <p className="text-[11px] text-[#6E6E68]">{t('app.tagline')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => mobileMenuDialogRef.current?.close()}
            aria-label="Close menu"
            className="rounded-[2px] p-1.5 text-[#6E6E68] hover:bg-[#F2F2EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[72dvh] overflow-y-auto divide-y divide-[#E4E4DF]">
          <nav aria-label="All workspace sections" className="p-2 space-y-0.5">
            {allNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    mobileMenuDialogRef.current?.close();
                    switchNavWithHandoff(item.id);
                  }}
                  className={`flex min-h-[44px] items-center justify-between rounded-[3px] px-3 py-2.5 text-xs ${
                    active
                      ? 'bg-[#F7F7F5] font-semibold text-[#141413]'
                      : 'font-medium text-[#3A3A36] hover:bg-[#F7F7F5]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-[#141413]" />
                    <span>{item.label}</span>
                  </span>
                </a>
              );
            })}
          </nav>

          <div className="p-4 space-y-3 bg-[#F7F7F5]">
            <div>
              <div className="text-xs font-semibold text-[#141413]">
                {lang === 'hi' ? profile.full_name_hi || profile.full_name_en : profile.full_name_en}
              </div>
              <div className="text-[11px] text-[#6E6E68] tabular-nums-strict">
                {profile.bar_council_no}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  mobileMenuDialogRef.current?.close();
                  openPinWithAnimation();
                }}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[2px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#141413]"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{t('app.lockChamber')}</span>
              </button>

              {authUser && (
                <button
                  type="button"
                  onClick={() => {
                    mobileMenuDialogRef.current?.close();
                    void handleSignOut();
                  }}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[2px] border border-[#E6B8B5] bg-[#FDF3F2] px-3 text-xs font-medium text-[#8C1D18]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{lang === 'hi' ? 'साइन आउट' : 'Sign Out'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                mobileMenuDialogRef.current?.close();
                privacyDialogRef.current?.showModal();
              }}
              className="flex w-full items-center justify-center gap-1.5 pt-1 text-[11px] text-[#6E6E68] hover:text-[#141413]"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>
                {lang === 'hi' ? 'गोपनीयता एवं विधिक अस्वीकरण' : 'Privacy & Legal Disclaimer'}
              </span>
            </button>
          </div>
        </div>
      </dialog>

      {/* Privacy Policy & Procedural Disclaimer Modal */}
      <dialog
        ref={privacyDialogRef}
        aria-labelledby="privacy-modal-title"
        className="m-auto w-[calc(100vw-1.25rem)] max-w-lg border border-[#E4E4DF] bg-white p-0 text-[#141413] shadow-[0_24px_48px_rgba(20,20,19,0.16)]"
      >
        <div className="flex items-center justify-between border-b border-[#E4E4DF] px-5 py-3.5">
          <h2 id="privacy-modal-title" className="text-sm font-semibold text-[#141413]">
            {lang === 'hi'
              ? 'डेटा गोपनीयता (DPDP 2023) एवं विधिक अस्वीकरण'
              : 'Data Privacy (DPDP 2023) & Legal Disclaimer'}
          </h2>
          <button
            type="button"
            onClick={() => privacyDialogRef.current?.close()}
            aria-label="Close privacy dialog"
            className="rounded-[2px] p-1 text-[#6E6E68] hover:bg-[#F2F2EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className={`space-y-3 px-5 py-4 text-xs leading-relaxed text-[#3A3A36] ${lang === 'hi' ? 'lang-hi' : ''}`}>
          {lang === 'hi' ? (
            <>
              <p>
                <strong>1. शून्य बाह्य AI:</strong> {BRAND.nameEn} मुवक्किलों के नाम, प्रकरण तथ्य या न्यायालयीन दस्तावेज़ किसी भी बाह्य LLM या क्लाउड AI सेवा पर नहीं भेजता। सभी धारा मिलान, हिन्दी लिप्यंतरण, SHA-256 हैशिंग, eCourts पार्सिंग और Word (.docx) निर्माण पूरी तरह आपके उपकरण पर होते हैं।
              </p>
              <p>
                <strong>2. मुवक्किल गोपनीयता एवं क्लाउड सिंक:</strong> स्थानीय मोड में सारा डेटा केवल आपके उपकरण पर रहता है। Firebase क्लाउड सिंक सक्रिय होने पर प्रत्येक अधिवक्ता के प्रकरण, प्रोफ़ाइल और फीस लेजर उनके सत्यापित UID के अंतर्गत Firestore सुरक्षा नियमों द्वारा पृथक रहते हैं।
              </p>
              <p>
                <strong>3. केवल प्रक्रियात्मक संदर्भ:</strong> सभी म.प्र. जिला न्यायालय प्रारूप, BNS/BNSS/BSA मिलान और परिसीमा/कोर्ट फीस कैलकुलेटर अधिवक्ताओं की सहायता हेतु हैं। अंतिम दाखिली से पूर्व स्थानीय जिला न्यायालय नियमों, उच्च न्यायालय अधिसूचनाओं एवं मूल अधिनियमों से सत्यापन अवश्य करें।
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>1. Zero External AI:</strong> {BRAND.nameEn} does not transmit client names, case facts, or court filings to external LLM or cloud AI services. All statutory concordances, phonetic transliteration, SHA-256 hashing, eCourts parsing, and Word (.docx) generation run strictly on your device.
              </p>
              <p>
                <strong>2. Client Confidentiality &amp; Cloud Sync:</strong> In local mode, records remain strictly on your device. When Firebase Cloud Sync is enabled, each advocate&apos;s cases, profile, and fee ledger are isolated under their authenticated UID via Firestore Security Rules.
              </p>
              <p>
                <strong>3. Procedural Reference Only:</strong> All Madhya Pradesh district court formats, BNS/BNSS/BSA mappings, and limitation/court-fee calculators are desk aids for enrolled advocates. Always verify final filings against local District Court rules, High Court notifications, and official bare acts.
              </p>
            </>
          )}
        </div>
        <div className="flex justify-end border-t border-[#E4E4DF] bg-[#F7F7F5] px-5 py-3">
          <button
            type="button"
            onClick={() => privacyDialogRef.current?.close()}
            className="rounded-[2px] bg-[#141413] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#2A2A28]"
          >
            {lang === 'hi' ? 'समझ गया' : 'Understood'}
          </button>
        </div>
      </dialog>

      <FlyTokenOverlay token={flyingToken} />
      {overlays}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <NyayPatraShell />
      </I18nProvider>
    </ErrorBoundary>
  );
};

export default App;
