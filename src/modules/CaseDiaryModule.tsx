import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Calendar,
  MessageCircle,
  Copy,
  Check,
  FileText,
  Database,
  X,
  Trash2,
  Edit3,
  Building2,
  Mic,
  MicOff,
  Send,
} from 'lucide-react';
import type { AdvocateProfile, CaseRecord } from '../types/models';
import {
  deleteCase,
  searchCasesFts,
  seedDemoCases,
  updateCase,
} from '../db/db';
import { useI18n } from '../i18n/I18nContext';
import { BilingualInput } from '../components/BilingualInput';
import { ChamberShimmer, CountUpNumber } from '../components/MicroInteractions';
import {
  buildClientUpdateMessage,
  buildWhatsAppUrl,
  formatHearingDate,
  getTodayIso,
  getTomorrowIso,
} from '../utils/whatsapp';

type DiaryTab = 'today' | 'tomorrow' | 'upcoming' | 'all';

interface CaseDiaryModuleProps {
  cases: CaseRecord[];
  profile: AdvocateProfile;
  onRefreshCases: () => Promise<void>;
  onOpenInFormStudio: (caseId: number, sourceEl?: HTMLElement | null) => void;
  onOpenAddCasePage: () => void;
  onOpenEditCasePage: (item: CaseRecord) => void;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

export const CaseDiaryModule: React.FC<CaseDiaryModuleProps> = ({
  cases,
  profile,
  onRefreshCases,
  onOpenInFormStudio,
  onOpenAddCasePage,
  onOpenEditCasePage,
  notify,
}) => {
  const { lang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<DiaryTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [filteredResults, setFilteredResults] = useState<CaseRecord[]>(cases);

  // Action-button tick morph states (1.5s Forest Green tick)
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [tarikhSavedId, setTarikhSavedId] = useState<number | null>(null);

  // Quick 2-click Agli Tarikh state
  const [quickTarikhCaseId, setQuickTarikhCaseId] = useState<number | null>(null);
  const [quickTarikhDate, setQuickTarikhDate] = useState('');

  // Sliding tab indicator measurements
  const tabBarRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<Record<DiaryTab, HTMLButtonElement | null>>({
    today: null,
    tomorrow: null,
    upcoming: null,
    all: null,
  });
  const [sliderStyle, setSliderStyle] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  // Detail Drawer (native <dialog>)
  const detailDialogRef = useRef<HTMLDialogElement>(null);
  const [selectedCase, setSelectedCase] = useState<CaseRecord | null>(null);
  const [newNoteText, setNewNoteText] = useState('');

  // High-Impact Features: Morning Court Board + Tomorrow Batch WhatsApp Queue + Voice Notes
  const [viewMode, setViewMode] = useState<'list' | 'court_board'>('list');
  const [showTomorrowQueue, setShowTomorrowQueue] = useState(false);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  const todayIso = getTodayIso();
  const tomorrowIso = getTomorrowIso();

  // Execute FTS5 search whenever searchQuery or cases changes
  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!searchQuery.trim()) {
        if (active) {
          setFilteredResults(cases);
          setSearching(false);
        }
        return;
      }
      setSearching(true);
      const res = await searchCasesFts(searchQuery);
      if (active) {
        setFilteredResults(res);
        setSearching(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [searchQuery, cases]);

  const tabCounts = useMemo(() => {
    const activeCases = cases.filter((c) => c.status === 'active');
    return {
      today: activeCases.filter((c) => c.next_hearing_date === todayIso).length,
      tomorrow: activeCases.filter((c) => c.next_hearing_date === tomorrowIso).length,
      upcoming: activeCases.filter((c) => c.next_hearing_date > tomorrowIso).length,
      all: cases.length,
    };
  }, [cases, todayIso, tomorrowIso]);

  // Measure active tab for smooth sliding underline
  useLayoutEffect(() => {
    const activeEl = tabButtonRefs.current[activeTab];
    const barEl = tabBarRef.current;
    if (!activeEl || !barEl) return;
    setSliderStyle({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
    });
  }, [activeTab, lang, tabCounts]);

  const visibleCases = useMemo(() => {
    if (searchQuery.trim()) {
      return filteredResults;
    }
    switch (activeTab) {
      case 'today':
        return filteredResults.filter(
          (c) => c.status === 'active' && c.next_hearing_date === todayIso,
        );
      case 'tomorrow':
        return filteredResults.filter(
          (c) => c.status === 'active' && c.next_hearing_date === tomorrowIso,
        );
      case 'upcoming':
        return filteredResults.filter(
          (c) => c.status === 'active' && c.next_hearing_date > tomorrowIso,
        );
      default:
        return filteredResults;
    }
  }, [filteredResults, activeTab, searchQuery, todayIso, tomorrowIso]);

  const tomorrowCases = useMemo(
    () => cases.filter((c) => c.status === 'active' && c.next_hearing_date === tomorrowIso),
    [cases, tomorrowIso],
  );

  const groupedByCourt = useMemo(() => {
    const groups = new Map<string, CaseRecord[]>();
    for (const item of visibleCases) {
      const courtKey =
        lang === 'hi'
          ? item.court_name_hi || item.court_name_en || 'अन्य न्यायालय'
          : item.court_name_en || item.court_name_hi || 'Other Court';
      const existing = groups.get(courtKey) ?? [];
      existing.push(item);
      groups.set(courtKey, existing);
    }
    return Array.from(groups.entries());
  }, [visibleCases, lang]);

  const toggleVoiceDictation = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    if (isListeningVoice && speechRecRef.current) {
      speechRecRef.current.stop();
      setIsListeningVoice(false);
      return;
    }

    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      notify(
        lang === 'hi'
          ? 'इस ब्राउज़र में वॉइस डिक्टेशन समर्थित नहीं है — कृपया ऑफ़लाइन Hinglish टाइपिंग उपयोग करें।'
          : 'Voice dictation is not supported in this browser — use offline Hinglish typing instead.',
        'warning',
      );
      return;
    }

    const rec = new Recognition();
    rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const lastIdx = ev.results.length - 1;
      const transcript = ev.results[lastIdx]?.[0]?.transcript?.trim();
      if (transcript) {
        setNewNoteText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setIsListeningVoice(false);
    };
    rec.onend = () => {
      setIsListeningVoice(false);
    };

    speechRecRef.current = rec;
    setIsListeningVoice(true);
    rec.start();
  };

  const openDetailDialog = (item: CaseRecord) => {
    setSelectedCase(item);
    setQuickTarikhDate(item.next_hearing_date || todayIso);
    setNewNoteText('');
    detailDialogRef.current?.showModal();
  };

  const closeDetailDialog = () => {
    detailDialogRef.current?.close();
    setSelectedCase(null);
  };

  const openNewCaseModal = () => {
    onOpenAddCasePage();
  };

  const openEditCaseModal = (item: CaseRecord) => {
    detailDialogRef.current?.close();
    setSelectedCase(null);
    onOpenEditCasePage(item);
  };

  const handleQuickTarikhSave = async (item: CaseRecord) => {
    if (!quickTarikhDate) return;
    const updated = await updateCase({
      ...item,
      previous_hearing_date:
        item.next_hearing_date && item.next_hearing_date !== quickTarikhDate
          ? item.next_hearing_date
          : item.previous_hearing_date,
      next_hearing_date: quickTarikhDate,
    });
    setQuickTarikhCaseId(null);
    setTarikhSavedId(item.id);
    setTimeout(() => setTarikhSavedId((prev) => (prev === item.id ? null : prev)), 1500);
    if (selectedCase?.id === item.id) {
      setSelectedCase(updated);
    }
    await onRefreshCases();
    notify(
      `Agli Tarikh updated to ${formatHearingDate(quickTarikhDate, lang)} for ${item.case_number}`,
      'success',
    );
  };

  const handleAppendNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !newNoteText.trim()) return;
    const stamp = formatHearingDate(getTodayIso(), lang);
    const entry = `[${stamp}] ${newNoteText.trim()}`;
    const combined = selectedCase.notes ? `${entry}\n${selectedCase.notes}` : entry;
    const updated = await updateCase({ ...selectedCase, notes: combined });
    setSelectedCase(updated);
    setNewNoteText('');
    await onRefreshCases();
    notify('Order-sheet note appended.', 'success');
  };

  const handleDeleteCase = async (item: CaseRecord) => {
    if (!window.confirm(t('diary.confirmDelete'))) return;
    await deleteCase(item.id);
    closeDetailDialog();
    await onRefreshCases();
    notify(`Deleted ${item.case_number}`, 'info');
  };

  const handleWhatsApp = (item: CaseRecord) => {
    const msg = buildClientUpdateMessage(item, profile, lang);
    const url = buildWhatsAppUrl(item.client_phone, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyMessage = async (item: CaseRecord) => {
    const msg = buildClientUpdateMessage(item, profile, lang);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(item.id);
      notify('Client hearing update copied to clipboard.', 'success');
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
    } catch {
      notify('Could not access clipboard.', 'warning');
    }
  };

  const handleSeedDemo = async () => {
    const { inserted } = await seedDemoCases();
    await onRefreshCases();
    notify(
      inserted > 0
        ? `Loaded ${inserted} MP/UP district court demo cases.`
        : 'Demo cases are already loaded.',
      'success',
    );
  };

  const tabs: Array<{ id: DiaryTab; label: string; count: number; urgent?: boolean }> = [
    { id: 'today', label: t('diary.tabs.today'), count: tabCounts.today, urgent: tabCounts.today > 0 },
    { id: 'tomorrow', label: t('diary.tabs.tomorrow'), count: tabCounts.tomorrow },
    { id: 'upcoming', label: t('diary.tabs.upcoming'), count: tabCounts.upcoming },
    { id: 'all', label: t('diary.tabs.all'), count: tabCounts.all },
  ];

  const renderEmptyState = () => {
    if (cases.length === 0) {
      return (
        <div className="border-y border-[#E4E4DF] bg-[#F7F7F5] px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#141413]">{t('diary.emptyTitle')}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#6E6E68]">
            {t('diary.emptySubtitle')}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={handleSeedDemo}
              className="inline-flex items-center gap-1.5 rounded border border-[#D1D1CA] bg-white px-3.5 py-2 text-xs font-medium text-[#222220] hover:border-[#222220]"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{t('diary.seedDemo')}</span>
            </button>
            <button
              type="button"
              onClick={openNewCaseModal}
              className="inline-flex items-center gap-1.5 rounded bg-[#222220] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#141413]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('diary.newCase')}</span>
            </button>
          </div>
        </div>
      );
    }

    const emptyCopy =
      activeTab === 'today'
        ? lang === 'hi'
          ? 'आज के लिए कोई सुनवाई नियत नहीं है — आगामी तिथियाँ देखें।'
          : 'No hearings scheduled for today — view upcoming hearings.'
        : activeTab === 'tomorrow'
          ? lang === 'hi'
            ? 'कल के लिए कोई सुनवाई नियत नहीं है — समस्त प्रकरण देखें।'
            : 'No hearings scheduled for tomorrow — view all registered matters.'
          : lang === 'hi'
            ? 'इस खोज या श्रेणी में कोई प्रकरण नहीं मिला।'
            : 'No matching cases found in this schedule view.';

    const targetTab: DiaryTab = activeTab === 'today' ? 'upcoming' : 'all';
    const targetLabel =
      targetTab === 'upcoming'
        ? lang === 'hi'
          ? 'आगामी तिथियाँ देखें'
          : 'View Upcoming Hearings'
        : lang === 'hi'
          ? 'समस्त प्रकरण देखें'
          : 'View All Cases';

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[#E4E4DF] bg-[#F7F7F5] px-5 py-6">
        <p className="text-sm text-[#575752]">{emptyCopy}</p>
        <button
          type="button"
          onClick={() => {
            setSearchQuery('');
            setActiveTab(targetTab);
          }}
          className="rounded border border-[#222220] bg-white px-3.5 py-1.5 text-xs font-medium text-[#222220] hover:bg-[#222220] hover:text-white"
        >
          {targetLabel}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Row — Clean single row on mobile, full utility bar on desktop */}
      <div className="flex items-center justify-between gap-3 sm:items-end">
        <div className="min-w-0">
          <h1 className="truncate text-[19px] font-semibold tracking-[-0.02em] text-[#141413] sm:text-[22px]">
            {t('diary.title')}
          </h1>
          <p className="mt-0.5 hidden text-sm text-[#575752] sm:block">{t('diary.subtitle')}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div
            key={viewMode}
            role="group"
            aria-label="Diary view mode"
            className="vd-squash-pop hidden rounded border border-[#D1D1CA] bg-[#F7F7F5] p-0.5 text-xs font-medium sm:inline-flex"
          >
            <button
              type="button"
              data-no-magnet="true"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`rounded-[3px] px-2.5 py-1 transition-colors ${
                viewMode === 'list'
                  ? 'bg-white font-semibold text-[#141413] shadow-xs'
                  : 'text-[#6E6E68] hover:text-[#141413]'
              }`}
            >
              {lang === 'hi' ? 'सूची' : 'Cause List'}
            </button>
            <button
              type="button"
              data-no-magnet="true"
              onClick={() => setViewMode('court_board')}
              aria-pressed={viewMode === 'court_board'}
              className={`inline-flex items-center gap-1 rounded-[3px] px-2.5 py-1 transition-colors ${
                viewMode === 'court_board'
                  ? 'bg-white font-semibold text-[#141413] shadow-xs'
                  : 'text-[#6E6E68] hover:text-[#141413]'
              }`}
            >
              <Building2 className="h-3 w-3" />
              <span>{lang === 'hi' ? 'कोर्ट बोर्ड' : 'Court Board'}</span>
            </button>
          </div>

          {tomorrowCases.length > 0 && (
            <button
              type="button"
              onClick={() => setShowTomorrowQueue((prev) => !prev)}
              className="hidden items-center gap-1.5 rounded border border-[#D1D1CA] bg-white px-3 py-2 text-xs font-medium text-[#222220] hover:border-[#222220] sm:inline-flex"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {lang === 'hi'
                  ? `कल के पक्षकार (${tomorrowCases.length})`
                  : `Notify Tomorrow (${tomorrowCases.length})`}
              </span>
            </button>
          )}

          {cases.length < 6 && (
            <button
              type="button"
              onClick={handleSeedDemo}
              className="hidden items-center gap-1.5 rounded border border-[#D1D1CA] bg-white px-3 py-2 text-xs font-medium text-[#222220] hover:border-[#222220] md:inline-flex"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{t('diary.seedDemo')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={openNewCaseModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-[3px] bg-[#141413] px-3 text-xs font-medium text-white hover:bg-[#2A2A28] sm:px-3.5"
          >
            <Plus className="h-4 w-4" />
            <span>{lang === 'hi' ? 'जोड़ें' : 'Add'}</span>
            <span className="hidden sm:inline">{lang === 'hi' ? 'प्रकरण' : 'Matter'}</span>
          </button>
        </div>
      </div>

      {/* Compact Mobile Secondary Controls Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:hidden">
        <button
          type="button"
          onClick={() => setViewMode(viewMode === 'list' ? 'court_board' : 'list')}
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] border px-2.5 text-xs font-medium ${
            viewMode === 'court_board'
              ? 'border-[#141413] bg-[#141413] text-white'
              : 'border-[#D1D1CA] bg-[#F7F7F5] text-[#141413]'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>{viewMode === 'court_board' ? (lang === 'hi' ? 'सूची दृश्य' : 'Cause List') : (lang === 'hi' ? 'कोर्ट बोर्ड' : 'Court Board')}</span>
        </button>

        {tomorrowCases.length > 0 && (
          <button
            type="button"
            onClick={() => setShowTomorrowQueue((prev) => !prev)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] border border-[#D1D1CA] bg-white px-2.5 text-xs font-medium text-[#141413]"
          >
            <Send className="h-3 w-3" />
            <span>
              {lang === 'hi'
                ? `कल के पक्षकार (${tomorrowCases.length})`
                : `Tomorrow (${tomorrowCases.length})`}
            </span>
          </button>
        )}
      </div>

      {/* Tomorrow Batch WhatsApp Client Queue */}
      {showTomorrowQueue && tomorrowCases.length > 0 && (
        <div className="vd-glass rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#E4E4DF] pb-2">
            <div>
              <h2 className="text-xs font-semibold text-[#141413]">
                {lang === 'hi'
                  ? 'कल की पेशी — पक्षकार व्हाट्सएप कतार'
                  : "Tomorrow's Hearings — Batch Client WhatsApp Queue"}
              </h2>
              <p className="text-[11px] text-[#6E6E68]">
                {lang === 'hi'
                  ? 'एक क्लिक में प्रत्येक पक्षकार को कल की पेशी की पूर्व-सूचना भेजें।'
                  : 'Send polite pre-formatted hearing reminders to each client scheduled for tomorrow.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTomorrowQueue(false)}
              className="rounded p-1 text-[#6E6E68] hover:bg-[#F2F2EE]"
              aria-label="Close tomorrow queue"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#E4E4DF]">
            {tomorrowCases.map((tc) => (
              <div key={tc.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-[#141413] tabular-nums-strict">
                    {tc.case_number}
                  </span>
                  <span className="mx-2 text-[#D1D1CA]">|</span>
                  <span className="text-[#3A3A36]">
                    {lang === 'hi' ? tc.petitioner_hi || tc.petitioner_en : tc.petitioner_en}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleWhatsApp(tc)}
                    className="inline-flex h-7 items-center gap-1 rounded bg-[#222220] px-2.5 text-[11px] font-medium text-white hover:bg-[#141413]"
                  >
                    <MessageCircle className="h-3 w-3" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(tc)}
                    className="inline-flex h-7 items-center gap-1 rounded border border-[#D1D1CA] bg-white px-2 text-[11px] text-[#3A3A36]"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedId === tc.id ? '✓' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sliding Underline Tabs + FTS5 Search Bar */}
      <div className="flex flex-col gap-3 border-b border-[#E4E4DF] lg:flex-row lg:items-end lg:justify-between">
        <div
          ref={tabBarRef}
          role="tablist"
          aria-label="Hearing schedule filters"
          className="relative flex items-center gap-4 overflow-x-auto whitespace-nowrap sm:gap-5"
        >
          {!searchQuery.trim() && sliderStyle.width > 0 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 h-[2px] bg-[#222220] transition-all duration-200 ease-out"
              style={{
                transform: `translateX(${sliderStyle.left}px)`,
                width: `${sliderStyle.width}px`,
              }}
            />
          )}

          {tabs.map((tab) => {
            const isActive = activeTab === tab.id && !searchQuery.trim();
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabButtonRefs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setSearchQuery('');
                  setActiveTab(tab.id);
                }}
                className={`inline-flex items-center gap-1.5 pb-2.5 text-[13px] transition-colors ${
                  isActive
                    ? 'font-semibold text-[#141413]'
                    : 'font-medium text-[#6E6E68] hover:text-[#141413]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-sans text-[11px] tabular-nums-strict ${
                    tab.urgent
                      ? 'rounded bg-[#FEF2F2] px-1.5 py-0.5 font-semibold text-[#991B1B]'
                      : isActive
                        ? 'font-semibold text-[#141413]'
                        : 'font-medium text-[#6E6E68]'
                  }`}
                >
                  <CountUpNumber value={tab.count} />
                </span>
              </button>
            );
          })}
        </div>

        <search className="group relative mb-2 w-full lg:w-72 lg:focus-within:w-[420px] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E68] transition-colors group-focus-within:text-[#141413]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'hi'
                ? 'प्रकरण संख्या, पक्षकार या धारा खोजें...'
                : 'Search case no., party, or section...'
            }
            aria-label={t('diary.searchPlaceholder')}
            className="h-9 w-full rounded-md border border-[#E4E4DF] bg-[#F7F7F5] pl-8 pr-8 text-xs text-[#141413] placeholder:text-[#8A8A82] transition-colors focus:border-[#222220] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#222220] [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={lang === 'hi' ? 'खोज साफ़ करें' : 'Clear search'}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#6E6E68] hover:bg-[#E4E4DF]/70 hover:text-[#141413]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </search>
      </div>

      {/* Cause-List Horizontal Row View OR Morning Court Board View */}
      {searching ? (
        <ChamberShimmer rows={4} />
      ) : visibleCases.length === 0 ? (
        renderEmptyState()
      ) : viewMode === 'court_board' ? (
        <div className="space-y-4">
          {groupedByCourt.map(([courtName, courtCases]) => (
            <div key={courtName} className="rounded-md border border-[#E4E4DF] bg-white">
              <div className="flex items-center justify-between border-b border-[#E4E4DF] bg-[#F7F7F5] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-[#222220]" />
                  <h2 className={`text-xs font-semibold text-[#141413] ${lang === 'hi' ? 'lang-hi' : ''}`}>
                    {courtName}
                  </h2>
                </div>
                <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-[#575752] tabular-nums-strict border border-[#E4E4DF]">
                  {courtCases.length} {lang === 'hi' ? 'प्रकरण' : 'matters'}
                </span>
              </div>
              <div className="divide-y divide-[#E4E4DF]">
                {courtCases.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[#F7F7F5]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#141413] tabular-nums-strict">
                          {item.case_number}
                        </span>
                        <span className="text-[11px] text-[#6E6E68]">{item.act_section}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openDetailDialog(item)}
                        className="mt-0.5 text-left text-xs font-medium text-[#3A3A36] hover:underline"
                      >
                        {lang === 'hi' ? item.petitioner_hi || item.petitioner_en : item.petitioner_en}{' '}
                        {lang === 'hi' ? 'बनाम' : 'vs.'}{' '}
                        {lang === 'hi' ? item.respondent_hi || item.respondent_en : item.respondent_en}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-medium text-[#575752] tabular-nums-strict">
                        {formatHearingDate(item.next_hearing_date, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => onOpenInFormStudio(item.id, e.currentTarget)}
                        className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#222220] hover:border-[#141413]"
                      >
                        {lang === 'hi' ? 'फ़ॉर्म' : 'Draft'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="border-y border-[#E4E4DF] bg-white">
          {/* Desktop Column Headers */}
          <div className="hidden grid-cols-12 items-center gap-4 border-b border-[#E4E4DF] bg-[#F7F7F5] px-4 py-2.5 text-[11px] font-semibold text-[#575752] lg:grid">
            <div className="col-span-2">{t('diary.fields.caseNumber')}</div>
            <div className="col-span-4">
              {lang === 'hi' ? 'पक्षकार एवं न्यायालय' : 'Parties and Court'}
            </div>
            <div className="col-span-2">{t('diary.stage')}</div>
            <div className="col-span-2">
              {lang === 'hi' ? 'अगली तारीख' : 'Agli Tarikh'}
            </div>
            <div className="col-span-2 text-right">
              {lang === 'hi' ? 'त्वरित कार्य' : 'Actions'}
            </div>
          </div>

          <div className="divide-y divide-[#E4E4DF]">
            {visibleCases.map((item) => {
              const isToday = item.status === 'active' && item.next_hearing_date === todayIso;
              const isTomorrow = item.status === 'active' && item.next_hearing_date === tomorrowIso;
              const isQuickEditing = quickTarikhCaseId === item.id;
              const isCopied = copiedId === item.id;
              const isTarikhSaved = tarikhSavedId === item.id;

              const courtTitle =
                lang === 'hi'
                  ? item.court_name_hi || item.court_name_en
                  : item.court_name_en || item.court_name_hi;
              const petitioner =
                lang === 'hi'
                  ? item.petitioner_hi || item.petitioner_en
                  : item.petitioner_en || item.petitioner_hi;
              const respondent =
                lang === 'hi'
                  ? item.respondent_hi || item.respondent_en
                  : item.respondent_en || item.respondent_hi;

              return (
                <div
                  key={item.id}
                  className="grid grid-cols-1 gap-3 px-4 py-4 transition-colors hover:bg-[#F7F7F5] lg:grid-cols-12 lg:items-center lg:gap-4"
                >
                  {/* Band 1 (col-span-2): Case No. + Inline Schedule Status */}
                  <div className="space-y-1.5 lg:col-span-2">
                    <div className="font-sans text-[13px] font-semibold text-[#141413] tabular-nums-strict">
                      {item.case_number}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isToday && (
                        <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#991B1B]">
                          {t('diary.urgentToday')}
                        </span>
                      )}
                      {isTomorrow && (
                        <span className="rounded border border-[#D1D1CA] bg-[#F7F7F5] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#222220]">
                          {t('diary.tomorrowBadge')}
                        </span>
                      )}
                      {item.status === 'disposed' && (
                        <span className="rounded bg-[#F2F2EE] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#6E6E68]">
                          {t('diary.disposed')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Band 2 (col-span-4): Party Title + Full Court Name + Act/Section */}
                  <div className="min-w-0 space-y-0.5 lg:col-span-4">
                    <button
                      type="button"
                      onClick={() => openDetailDialog(item)}
                      className={`text-left text-[14px] font-semibold leading-snug text-[#141413] hover:underline ${
                        lang === 'hi' ? 'lang-hi' : ''
                      }`}
                    >
                      {petitioner}{' '}
                      <span className="font-normal text-[#6E6E68]">
                        {lang === 'hi' ? 'बनाम' : 'vs.'}
                      </span>{' '}
                      {respondent}
                    </button>
                    <div className={`text-[12.5px] leading-snug text-[#575752] ${lang === 'hi' ? 'lang-hi' : ''}`}>
                      {courtTitle}
                    </div>
                    <div className="font-sans text-[11.5px] text-[#6E6E68] tabular-nums-strict">
                      {item.act_section}
                    </div>
                  </div>

                  {/* Band 3 (col-span-2): Stage + Previous Date */}
                  <div className="lg:col-span-2">
                    <div className="text-[13px] font-medium text-[#141413]">
                      {item.case_stage || '—'}
                    </div>
                    {item.previous_hearing_date && (
                      <div className="mt-0.5 font-sans text-[11px] text-[#6E6E68] tabular-nums-strict">
                        {t('diary.prevDate')}: {formatHearingDate(item.previous_hearing_date, lang)}
                      </div>
                    )}
                  </div>

                  {/* Band 4 (col-span-2): Dedicated Agli Tarikh Interactive Date Button */}
                  <div className="flex flex-col items-start gap-1.5 lg:col-span-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isQuickEditing) {
                          setQuickTarikhCaseId(null);
                        } else {
                          setQuickTarikhCaseId(item.id);
                          setQuickTarikhDate(item.next_hearing_date || todayIso);
                        }
                      }}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 font-sans text-[12px] font-semibold tabular-nums-strict transition-colors ${
                        isTarikhSaved
                          ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                          : isToday
                            ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] hover:border-[#991B1B]'
                            : 'border-[#E4E4DF] bg-white text-[#141413] hover:border-[#222220]'
                      }`}
                    >
                      {isTarikhSaved ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{lang === 'hi' ? 'अपडेट हुआ' : 'Updated'}</span>
                        </>
                      ) : (
                        <>
                          <Calendar className="h-3.5 w-3.5 shrink-0 opacity-75" />
                          <span>{formatHearingDate(item.next_hearing_date, lang)}</span>
                        </>
                      )}
                    </button>

                    {isQuickEditing && (
                      <div className="flex items-center gap-1.5 rounded-md border border-[#D1D1CA] bg-[#F7F7F5] p-1.5">
                        <input
                          type="date"
                          value={quickTarikhDate}
                          onChange={(e) => setQuickTarikhDate(e.target.value)}
                          aria-label={t('diary.quickTarikhTitle')}
                          className="rounded border border-[#E4E4DF] bg-white px-2 py-1 font-sans text-xs text-[#141413] tabular-nums-strict"
                        />
                        <button
                          type="button"
                          onClick={() => handleQuickTarikhSave(item)}
                          className="rounded bg-[#222220] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#141413]"
                        >
                          {t('diary.saveTarikh')}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Band 5 (col-span-2): Single Compact Right-Aligned Segmented Action Bar */}
                  <div className="flex items-center justify-start lg:col-span-2 lg:justify-end">
                    <div className="inline-flex items-center divide-x divide-[#E4E4DF] overflow-hidden rounded-md border border-[#E4E4DF] bg-white">
                      <button
                        type="button"
                        onClick={() => handleWhatsApp(item)}
                        title={t('diary.whatsappUpdate')}
                        aria-label={t('diary.whatsappUpdate')}
                        className="inline-flex h-8 items-center justify-center px-2.5 text-[#3A3A36] transition-colors hover:bg-[#F7F7F5] hover:text-[#141413]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyMessage(item)}
                        title={isCopied ? t('diary.copied') : t('diary.copyMessage')}
                        aria-label={isCopied ? t('diary.copied') : t('diary.copyMessage')}
                        className={`inline-flex h-8 items-center justify-center px-2.5 transition-colors ${
                          isCopied
                            ? 'bg-[#F0FDF4] text-[#166534]'
                            : 'text-[#575752] hover:bg-[#F7F7F5] hover:text-[#141413]'
                        }`}
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => onOpenInFormStudio(item.id, e.currentTarget)}
                        title={t('diary.openInStudio')}
                        aria-label={t('diary.openInStudio')}
                        className="inline-flex h-8 items-center justify-center gap-1 px-2.5 text-xs font-medium text-[#3A3A36] transition-colors hover:bg-[#F7F7F5] hover:text-[#141413]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span className="hidden xl:inline">
                          {lang === 'hi' ? 'प्रपत्र' : 'Draft'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Case Detail Drawer (<dialog> modal) */}
      <dialog
        ref={detailDialogRef}
        aria-labelledby="case-detail-heading"
        onCancel={() => setSelectedCase(null)}
        className="m-auto w-[calc(100vw-1.25rem)] max-w-2xl rounded-lg border border-[#E4E4DF] bg-white p-0 text-[#141413] shadow-[0_24px_48px_rgba(20,20,19,0.14)]"
      >
        {selectedCase && (
          <div className="flex max-h-[88dvh] flex-col">
            <div className="flex items-start justify-between border-b border-[#E4E4DF] px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#F2F2EE] px-2 py-0.5 font-sans text-xs font-semibold text-[#222220] tabular-nums-strict">
                    {selectedCase.case_number}
                  </span>
                  <span className="text-xs text-[#6E6E68]">{selectedCase.act_section}</span>
                </div>
                <h2 id="case-detail-heading" className="mt-1 text-base font-semibold text-[#141413]">
                  {selectedCase.petitioner_en} vs. {selectedCase.respondent_en}
                </h2>
                {(selectedCase.petitioner_hi || selectedCase.respondent_hi) && (
                  <p className="lang-hi text-xs text-[#575752]">
                    {selectedCase.petitioner_hi} बनाम {selectedCase.respondent_hi}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeDetailDialog}
                aria-label="Close case details"
                className="rounded p-1.5 text-[#6E6E68] hover:bg-[#F2F2EE] hover:text-[#141413]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <div className="grid grid-cols-1 gap-3 border-y border-[#E4E4DF] bg-[#F7F7F5] p-4 sm:grid-cols-2">
                <div>
                  <div className="text-xs font-medium text-[#6E6E68]">Court</div>
                  <div className="text-xs font-semibold text-[#141413]">{selectedCase.court_name_en}</div>
                  {selectedCase.court_name_hi && (
                    <div className="lang-hi text-xs text-[#575752]">{selectedCase.court_name_hi}</div>
                  )}
                </div>
                <div>
                  <div className="text-xs font-medium text-[#6E6E68]">{t('diary.stage')}</div>
                  <div className="text-xs font-semibold text-[#141413]">{selectedCase.case_stage || '—'}</div>
                  <div className="mt-1 text-[11px] text-[#6E6E68] tabular-nums-strict">
                    {t('diary.prevDate')}: {formatHearingDate(selectedCase.previous_hearing_date, lang)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4DF] pb-4">
                <div>
                  <div className="text-xs font-semibold text-[#141413]">
                    {t('diary.quickTarikhTitle')}
                  </div>
                  <div className="text-xs text-[#6E6E68] tabular-nums-strict">
                    Current: {formatHearingDate(selectedCase.next_hearing_date, lang)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={quickTarikhDate}
                    onChange={(e) => setQuickTarikhDate(e.target.value)}
                    aria-label={t('diary.quickTarikhTitle')}
                    className="rounded border border-[#E4E4DF] px-2.5 py-1.5 text-xs text-[#141413] tabular-nums-strict"
                  />
                  <button
                    type="button"
                    onClick={() => handleQuickTarikhSave(selectedCase)}
                    className={`rounded px-3 py-1.5 text-xs font-medium text-white ${
                      tarikhSavedId === selectedCase.id
                        ? 'bg-[#166534]'
                        : 'bg-[#222220] hover:bg-[#141413]'
                    }`}
                  >
                    {tarikhSavedId === selectedCase.id ? '✓ Saved' : t('diary.saveTarikh')}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[#575752]">{t('diary.notesLabel')}</h3>
                <div className="whitespace-pre-wrap rounded border border-[#E4E4DF] bg-[#F7F7F5] p-3.5 text-xs leading-relaxed text-[#141413]">
                  {selectedCase.notes || 'No order-sheet notes recorded yet.'}
                </div>

                <form onSubmit={handleAppendNote} className="space-y-2">
                  <BilingualInput
                    value={newNoteText}
                    onChange={setNewNoteText}
                    placeholder={t('diary.addNotePlaceholder')}
                    defaultMode={lang}
                    multiline
                    rows={2}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={toggleVoiceDictation}
                      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        isListeningVoice
                          ? 'border-[#991B1B] bg-[#FEF2F2] text-[#991B1B]'
                          : 'border-[#D1D1CA] bg-white text-[#3A3A36] hover:border-[#222220]'
                      }`}
                    >
                      {isListeningVoice ? (
                        <>
                          <MicOff className="h-3.5 w-3.5" />
                          <span>{lang === 'hi' ? 'सुन रहा है...' : 'Stop Dictation'}</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5" />
                          <span>{lang === 'hi' ? 'आवाज़ से लिखें (हिन्दी/EN)' : 'Voice Note (HI/EN)'}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="submit"
                      className="rounded border border-[#222220] bg-white px-3 py-1.5 text-xs font-medium text-[#222220] hover:bg-[#222220] hover:text-white"
                    >
                      {t('diary.addNoteBtn')}
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4DF] bg-[#F7F7F5] px-6 py-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditCaseModal(selectedCase)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#D1D1CA] bg-white px-3 py-1.5 text-xs font-medium text-[#222220] hover:border-[#222220]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{t('diary.editCase')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCase(selectedCase)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('diary.deleteCase')}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  const id = selectedCase.id;
                  const btn = e.currentTarget;
                  closeDetailDialog();
                  onOpenInFormStudio(id, btn);
                }}
                className="inline-flex items-center gap-1.5 rounded bg-[#222220] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#141413]"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{t('diary.openInStudio')}</span>
              </button>
            </div>
          </div>
        )}
      </dialog>

    </div>
  );
};
