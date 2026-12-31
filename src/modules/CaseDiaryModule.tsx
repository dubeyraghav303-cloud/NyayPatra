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
  AlertTriangle,
  ListChecks,
  Upload,
  Download,
  Printer,
  ShieldCheck,
  Phone,
  ClipboardCheck,
  Clock,
  CalendarPlus,
} from 'lucide-react';
import { downloadIcsReminder } from '../utils/icsExport';
import type {
  AdvocateProfile,
  BoardStatus,
  CaseDocumentMeta,
  CaseErrand,
  CaseExhibit,
  CaseRecord,
  CaseStatus,
  ZimniEntry,
} from '../types/models';
import {
  deleteCase,
  searchCasesFts,
  seedDemoCases,
  updateCase,
} from '../db/db';
import {
  addErrand,
  deleteErrand,
  loadErrands,
  toggleErrandStatus,
} from '../db/errands';
import {
  deleteCaseDocument,
  formatBytes,
  getCaseDocumentBlobUrl,
  listCaseDocuments,
  saveCaseDocument,
} from '../db/docLocker';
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

type DiaryTab = 'today' | 'tomorrow' | 'upcoming' | 'overdue' | 'all';
type DetailTab = 'overview' | 'vault' | 'brief' | 'errands';

function escHtml(raw: string): string {
  return (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function addDaysQuick(baseIso: string, days: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(baseIso) ? baseIso : getTodayIso();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

interface CaseDiaryModuleProps {
  cases: CaseRecord[];
  profile: AdvocateProfile;
  onRefreshCases: (changedCase?: CaseRecord) => Promise<void>;
  onDeleteCaseCloud?: (caseId: number) => void;
  onOpenInFormStudio: (caseId: number, sourceEl?: HTMLElement | null) => void;
  onSendEvidenceToBsa?: (caseId: number, sha256: string, recordDesc: string) => void;
  onOpenAddCasePage: () => void;
  onOpenEditCasePage: (item: CaseRecord) => void;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

export const CaseDiaryModule: React.FC<CaseDiaryModuleProps> = ({
  cases,
  profile,
  onRefreshCases,
  onDeleteCaseCloud,
  onOpenInFormStudio,
  onSendEvidenceToBsa,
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
    overdue: null,
    all: null,
  });
  const [sliderStyle, setSliderStyle] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  // Detail Drawer (native <dialog>)
  const detailDialogRef = useRef<HTMLDialogElement>(null);
  const [selectedCase, setSelectedCase] = useState<CaseRecord | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [newNoteText, setNewNoteText] = useState('');

  // Structured Zimni form
  const [zimniDate, setZimniDate] = useState(getTodayIso());
  const [zimniStage, setZimniStage] = useState('');
  const [zimniSummary, setZimniSummary] = useState('');
  const [zimniNextAction, setZimniNextAction] = useState('');

  // Offline File Vault state
  const [caseDocs, setCaseDocs] = useState<CaseDocumentMeta[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<CaseDocumentMeta['doc_type']>('order_sheet');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const docFileInputRef = useRef<HTMLInputElement>(null);

  // Trial Brief & Exhibits state
  const [exhibitMark, setExhibitMark] = useState('Ex. P-1');
  const [exhibitDesc, setExhibitDesc] = useState('');
  const [exhibitParty, setExhibitParty] = useState<'petitioner' | 'respondent'>('petitioner');
  const [argumentNotesDraft, setArgumentNotesDraft] = useState('');

  // Errands / Munshi Tasks state
  const [errands, setErrands] = useState<CaseErrand[]>(() => loadErrands());
  const [errandTitle, setErrandTitle] = useState('');
  const [errandCategory, setErrandCategory] = useState<CaseErrand['category']>('talwana');
  const [errandDueDate, setErrandDueDate] = useState(getTodayIso());
  const [errandAssignee, setErrandAssignee] = useState('');
  const [errandCaseId, setErrandCaseId] = useState<string>('');
  const [errandFilter, setErrandFilter] = useState<'pending' | 'all'>('pending');

  // 5 PM Bulk Tarikh Rollover Mode (<dialog>)
  const rolloverDialogRef = useRef<HTMLDialogElement>(null);
  const [rolloverDrafts, setRolloverDrafts] = useState<
    Record<number, { nextDate: string; stage: string; orderSummary: string; status: CaseStatus; dirty: boolean }>
  >({});
  const [rolloverUpdatedIds, setRolloverUpdatedIds] = useState<number[]>([]);
  const [rolloverInlineMsg, setRolloverInlineMsg] = useState<string>('');

  // Styled delete confirmation dialog (replaces window.confirm)
  const deleteCaseDialogRef = useRef<HTMLDialogElement>(null);
  const [caseToDelete, setCaseToDelete] = useState<CaseRecord | null>(null);

  // High-Impact Features: Morning Court Board + Errands + Tomorrow Queue + Voice Notes
  const [viewMode, setViewMode] = useState<'list' | 'court_board' | 'errands'>('list');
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
      overdue: activeCases.filter((c) => c.next_hearing_date && c.next_hearing_date < todayIso).length,
      all: cases.length,
    };
  }, [cases, todayIso, tomorrowIso]);

  const overdueCases = useMemo(
    () => cases.filter((c) => c.status === 'active' && c.next_hearing_date && c.next_hearing_date < todayIso),
    [cases, todayIso],
  );

  const rolloverCandidates = useMemo(
    () =>
      cases.filter(
        (c) =>
          c.status === 'active' &&
          c.next_hearing_date &&
          c.next_hearing_date <= todayIso,
      ),
    [cases, todayIso],
  );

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
      case 'overdue':
        return filteredResults.filter(
          (c) => c.status === 'active' && c.next_hearing_date && c.next_hearing_date < todayIso,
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
    // Exclude disposed matters from live Morning Court Board
    for (const item of visibleCases) {
      if (item.status === 'disposed') continue;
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
    setDetailTab('overview');
    setQuickTarikhDate(item.next_hearing_date || todayIso);
    setNewNoteText('');
    setZimniDate(todayIso);
    setZimniStage(item.case_stage || '');
    setZimniSummary('');
    setZimniNextAction('');
    setArgumentNotesDraft(item.argument_notes || '');
    setErrandCaseId(String(item.id));
    void listCaseDocuments(item.id).then(setCaseDocs);
    detailDialogRef.current?.showModal();
  };

  const openRolloverModal = () => {
    const init: Record<number, { nextDate: string; stage: string; orderSummary: string; status: CaseStatus; dirty: boolean }> = {};
    for (const c of rolloverCandidates) {
      init[c.id] = {
        nextDate: '',
        stage: c.case_stage || '',
        orderSummary: '',
        status: c.status,
        dirty: false,
      };
    }
    setRolloverDrafts(init);
    setRolloverUpdatedIds([]);
    setRolloverInlineMsg('');
    rolloverDialogRef.current?.showModal();
  };

  const handleSaveRollover = async () => {
    const updatedIds: number[] = [];
    for (const c of rolloverCandidates) {
      const draft = rolloverDrafts[c.id];
      if (!draft) continue;
      if (
        !draft.nextDate &&
        !draft.orderSummary.trim() &&
        draft.stage === (c.case_stage || '') &&
        draft.status === c.status
      ) {
        continue;
      }

      const history: ZimniEntry[] = Array.isArray(c.zimni_history) ? [...c.zimni_history] : [];
      if (draft.orderSummary.trim() || draft.nextDate || draft.status !== c.status) {
        history.unshift({
          id: `zm_${Date.now()}_${c.id}`,
          date: c.next_hearing_date || todayIso,
          stage: draft.stage || c.case_stage || 'Hearing',
          order_summary:
            draft.orderSummary.trim() ||
            (draft.status !== c.status
              ? `Status updated to ${draft.status}`
              : `Adjourned to ${draft.nextDate}`),
          next_action: draft.nextDate ? `Next date: ${draft.nextDate}` : '',
          created_at: new Date().toISOString(),
        });
      }

      const updated = await updateCase({
        ...c,
        previous_hearing_date:
          draft.nextDate && draft.nextDate !== c.next_hearing_date
            ? c.next_hearing_date
            : c.previous_hearing_date,
        next_hearing_date: draft.nextDate || c.next_hearing_date,
        case_stage: draft.stage || c.case_stage,
        status: draft.status,
        board_status: 'done',
        zimni_history: history,
      });
      updatedIds.push(c.id);
      await onRefreshCases(updated);
    }

    if (updatedIds.length === 0) {
      setRolloverInlineMsg(
        lang === 'hi'
          ? 'कृपया कम से कम एक प्रकरण की तारीख, स्थिति या आदेश दर्ज करें।'
          : 'Enter a date, status change, or order summary for at least one case.',
      );
      return;
    }

    setRolloverUpdatedIds(updatedIds);
    setRolloverInlineMsg(
      lang === 'hi'
        ? `✓ ${updatedIds.length} प्रकरण अपडेट हुए और ज़िमनी दर्ज की गई।`
        : `✓ Updated ${updatedIds.length} case(s) and logged Zimni entries.`,
    );
  };

  const handleBoardFieldUpdate = async (
    item: CaseRecord,
    patch: { item_number?: string; board_status?: BoardStatus },
  ) => {
    const updated = await updateCase({ ...item, ...patch });
    await onRefreshCases(updated);
  };

  const handleCopyJuniorBrief = async (courtName: string, courtCases: CaseRecord[]) => {
    const lines = [
      `COURTROOM DOCKET — ${formatHearingDate(todayIso, lang)}`,
      `Court: ${courtName}`,
      '',
      ...courtCases.map(
        (c, i) =>
          `${c.item_number ? `#${c.item_number}` : `${i + 1}.`} ${c.case_number} | ${c.petitioner_en} vs ${c.respondent_en} | Stage: ${c.case_stage || '—'}${c.opposing_counsel_name ? ` | Opp: ${c.opposing_counsel_name}` : ''}${c.board_status ? ` [${c.board_status.toUpperCase()}]` : ''}`,
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      notify(lang === 'hi' ? 'कोर्ट रूम ब्रीफ कॉपी हो गया।' : 'Courtroom brief copied to clipboard.', 'success');
    } catch {
      notify('Could not access clipboard.', 'warning');
    }
  };

  const handleAddZimniEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !zimniSummary.trim()) return;
    const entry: ZimniEntry = {
      id: `zm_${Date.now()}`,
      date: zimniDate || todayIso,
      stage: zimniStage.trim() || selectedCase.case_stage || 'Hearing',
      order_summary: zimniSummary.trim(),
      next_action: zimniNextAction.trim(),
      created_at: new Date().toISOString(),
    };
    const nextHistory = [entry, ...(selectedCase.zimni_history ?? [])];
    const updated = await updateCase({ ...selectedCase, zimni_history: nextHistory });
    setSelectedCase(updated);
    setZimniSummary('');
    setZimniNextAction('');
    await onRefreshCases();
    notify(lang === 'hi' ? 'ज़िमनी आदेश जोड़ा गया।' : 'Zimni order entry logged.', 'success');
  };

  const handleUploadCaseDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCase) return;
    setUploadingDoc(true);
    try {
      const saved = await saveCaseDocument(selectedCase.id, file, docTitle || file.name, docType);
      setCaseDocs((prev) => [saved, ...prev]);
      setDocTitle('');
      notify(lang === 'hi' ? 'दस्तावेज़ ऑफ़लाइन वॉल्ट में सुरक्षित किया गया।' : 'Document saved offline with SHA-256 hash.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'warning');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleOpenStoredDoc = async (doc: CaseDocumentMeta) => {
    const url = await getCaseDocumentBlobUrl(doc.id);
    if (!url) {
      notify('Could not open stored file.', 'warning');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDeleteStoredDoc = async (id: string) => {
    await deleteCaseDocument(id);
    setCaseDocs((prev) => prev.filter((d) => d.id !== id));
    notify('Document removed from offline vault.', 'info');
  };

  const handleAddExhibit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !exhibitDesc.trim()) return;
    const ex: CaseExhibit = {
      id: `ex_${Date.now()}`,
      mark: exhibitMark.trim() || 'Ex. P-1',
      description: exhibitDesc.trim(),
      filed_date: todayIso,
      party: exhibitParty,
    };
    const nextExhibits = [...(selectedCase.exhibits ?? []), ex];
    const updated = await updateCase({ ...selectedCase, exhibits: nextExhibits });
    setSelectedCase(updated);
    setExhibitDesc('');
    await onRefreshCases();
    notify('Exhibit added to trial index.', 'success');
  };

  const handleDeleteExhibit = async (exhibitId: string) => {
    if (!selectedCase) return;
    const nextExhibits = (selectedCase.exhibits ?? []).filter((ex) => ex.id !== exhibitId);
    const updated = await updateCase({ ...selectedCase, exhibits: nextExhibits });
    setSelectedCase(updated);
    await onRefreshCases(updated);
    notify(lang === 'hi' ? 'प्रदर्श हटाया गया।' : 'Exhibit removed.', 'info');
  };

  const handleCopyMunshiSlip = async () => {
    const pending = errands.filter((er) => er.status === 'pending');
    if (pending.length === 0) {
      notify(lang === 'hi' ? 'कोई लंबित कार्य नहीं है।' : 'No pending errands to copy.', 'info');
      return;
    }
    const header =
      lang === 'hi'
        ? `दैनिक मुंशी कार्य सूची (${formatHearingDate(todayIso, 'hi')})`
        : `Daily Court Errands Slip (${formatHearingDate(todayIso, 'en')})`;
    const lines = pending.map(
      (er, idx) =>
        `${idx + 1}. [${er.category.toUpperCase()}] ${er.case_number} — ${er.title} (${er.assigned_to}, Due: ${er.due_date})`,
    );
    const text = [header, ...lines].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notify(lang === 'hi' ? 'मुंशी स्लिप कॉपी हो गई।' : 'Daily Munshi Slip copied to clipboard.', 'success');
    } catch {
      notify('Could not copy automatically.', 'warning');
    }
  };

  const handleSaveArgumentNotes = async () => {
    if (!selectedCase) return;
    const updated = await updateCase({ ...selectedCase, argument_notes: argumentNotesDraft });
    setSelectedCase(updated);
    await onRefreshCases();
    notify('Argument notes saved.', 'success');
  };

  const handleAddErrandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetCaseId = selectedCase ? selectedCase.id : Number(errandCaseId || cases[0]?.id);
    const targetCase = cases.find((c) => c.id === targetCaseId);
    if (!targetCase || !errandTitle.trim()) return;
    const next = addErrand({
      case_id: targetCase.id,
      case_number: targetCase.case_number,
      title: errandTitle.trim(),
      category: errandCategory,
      due_date: errandDueDate || todayIso,
      assigned_to: errandAssignee.trim() || (lang === 'hi' ? 'मुंशी / जूनियर' : 'Munshi / Junior'),
    });
    setErrands(next);
    setErrandTitle('');
    notify(lang === 'hi' ? 'न्यायालयीन कार्य जोड़ा गया।' : 'Court errand added.', 'success');
  };

  const handlePrintTrialBrief = (item: CaseRecord) => {
    // SECURITY: Strict HTML escaping + no inline scripts + cleared opener
    const win = window.open('', '_blank', 'width=820,height=920,noopener,noreferrer');
    if (!win) {
      notify('Popup blocked — allow popups to print 1-page courtroom brief.', 'warning');
      return;
    }
    const exRows = (item.exhibits ?? [])
      .map(
        (ex) =>
          `<tr><td style="border:1px solid #ccc;padding:6px;font-weight:bold;">${escHtml(ex.mark)}</td><td style="border:1px solid #ccc;padding:6px;">${escHtml(ex.description)}</td><td style="border:1px solid #ccc;padding:6px;">${escHtml(ex.party)}</td></tr>`,
      )
      .join('');
    const zmRows = (item.zimni_history ?? [])
      .slice(0, 8)
      .map(
        (z) =>
          `<li><strong>${escHtml(z.date)} (${escHtml(z.stage)}):</strong> ${escHtml(z.order_summary)}</li>`,
      )
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Brief - ${escHtml(item.case_number)}</title><style>body{font-family:Inter,Arial,sans-serif;padding:28px;color:#141413;line-height:1.5;}h1{margin:0 0 4px;font-size:20px;}h2{font-size:13px;border-bottom:1px solid #ddd;padding-bottom:4px;margin-top:18px;text-transform:uppercase;}table{width:100%;border-collapse:collapse;font-size:12px;}</style></head><body><h1>${escHtml(item.case_number)} — ${escHtml(item.petitioner_en)} vs. ${escHtml(item.respondent_en)}</h1><div style="font-size:12px;color:#555;">${escHtml(item.court_name_en)} | Section: ${escHtml(item.act_section)} | Next Date: ${escHtml(item.next_hearing_date)}</div>${item.opposing_counsel_name ? `<div style="font-size:12px;margin-top:4px;">Opposing Counsel: ${escHtml(item.opposing_counsel_name)} (${escHtml(item.opposing_counsel_phone || '')})</div>` : ''}<h2>Recent Zimni / Order History</h2><ul style="font-size:12px;padding-left:18px;">${zmRows || '<li>No Zimni entries yet.</li>'}</ul><h2>Exhibit Index</h2><table><tr><th style="border:1px solid #ccc;padding:6px;text-align:left;">Mark</th><th style="border:1px solid #ccc;padding:6px;text-align:left;">Description</th><th style="border:1px solid #ccc;padding:6px;text-align:left;">Party</th></tr>${exRows || '<tr><td colspan="3" style="border:1px solid #ccc;padding:6px;">No exhibits recorded.</td></tr>'}</table><h2>Argument Points / Key Contradictions</h2><pre style="white-space:pre-wrap;font-size:12px;background:#f7f7f5;padding:10px;border:1px solid #e4e4df;">${escHtml(item.argument_notes || item.notes || '—')}</pre></body></html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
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

  const handleDeleteCase = (item: CaseRecord) => {
    setCaseToDelete(item);
    setTimeout(() => deleteCaseDialogRef.current?.showModal(), 0);
  };

  const confirmDeleteCase = async () => {
    if (!caseToDelete) return;
    const id = caseToDelete.id;
    const num = caseToDelete.case_number;
    await deleteCase(id);
    onDeleteCaseCloud?.(id);
    deleteCaseDialogRef.current?.close();
    setCaseToDelete(null);
    closeDetailDialog();
    await onRefreshCases();
    notify(lang === 'hi' ? `प्रकरण ${num} हटाया गया।` : `Deleted ${num}`, 'info');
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
    ...(tabCounts.overdue > 0
      ? [{ id: 'overdue' as DiaryTab, label: lang === 'hi' ? 'बकाया तारीख' : 'Overdue', count: tabCounts.overdue, urgent: true }]
      : []),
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
            <button
              type="button"
              data-no-magnet="true"
              onClick={() => setViewMode('errands')}
              aria-pressed={viewMode === 'errands'}
              className={`inline-flex items-center gap-1 rounded-[3px] px-2.5 py-1 transition-colors ${
                viewMode === 'errands'
                  ? 'bg-white font-semibold text-[#141413] shadow-xs'
                  : 'text-[#6E6E68] hover:text-[#141413]'
              }`}
            >
              <ListChecks className="h-3 w-3" />
              <span>
                {lang === 'hi' ? 'मुंशी कार्य' : 'Errands'}
                {errands.filter((e) => e.status === 'pending').length > 0
                  ? ` (${errands.filter((e) => e.status === 'pending').length})`
                  : ''}
              </span>
            </button>
          </div>

          {rolloverCandidates.length > 0 && (
            <button
              type="button"
              onClick={openRolloverModal}
              className="hidden items-center gap-1.5 rounded-[3px] border border-[#141413] bg-white px-3 py-2 text-xs font-semibold text-[#141413] hover:bg-[#F7F7F5] sm:inline-flex"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-[#8C1D18]" />
              <span>
                {lang === 'hi'
                  ? `5 PM अपडेट (${rolloverCandidates.length})`
                  : `5 PM Rollover (${rolloverCandidates.length})`}
              </span>
            </button>
          )}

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

        <button
          type="button"
          onClick={() => setViewMode(viewMode === 'errands' ? 'list' : 'errands')}
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] border px-2.5 text-xs font-medium ${
            viewMode === 'errands'
              ? 'border-[#141413] bg-[#141413] text-white'
              : 'border-[#D1D1CA] bg-[#F7F7F5] text-[#141413]'
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          <span>{lang === 'hi' ? 'मुंशी कार्य' : 'Errands'}</span>
        </button>

        {rolloverCandidates.length > 0 && (
          <button
            type="button"
            onClick={openRolloverModal}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] border border-[#8C1D18] bg-[#FDF3F2] px-2.5 text-xs font-semibold text-[#8C1D18]"
          >
            <ClipboardCheck className="h-3 w-3" />
            <span>Rollover ({rolloverCandidates.length})</span>
          </button>
        )}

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

      {/* Permanent Overdue / Unupdated Hearing Watchdog Banner */}
      {overdueCases.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E6B8B5] bg-[#FDF3F2] px-4 py-3 text-xs text-[#8C1D18]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <div>
              <strong>
                {lang === 'hi'
                  ? `${overdueCases.length} सक्रिय प्रकरणों की पिछली तारीख बिना अपडेट निकल गई है!`
                  : `${overdueCases.length} active matter(s) have unupdated past hearing dates.`}
              </strong>
              <span className="ml-1.5 hidden text-[#5C1A16] sm:inline">
                {lang === 'hi'
                  ? 'डिफ़ॉल्ट खारिजी से बचने हेतु तुरंत अगली तारीख दर्ज करें।'
                  : 'Log orders & next dates promptly to prevent dismissal in default.'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setSearchQuery('');
                setActiveTab('overdue');
              }}
              className="rounded border border-[#E6B8B5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#8C1D18] hover:bg-[#FCE8E6]"
            >
              {lang === 'hi' ? 'देखें' : 'View Overdue'}
            </button>
            <button
              type="button"
              onClick={openRolloverModal}
              className="rounded bg-[#8C1D18] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#701612]"
            >
              {lang === 'hi' ? 'अभी अपडेट करें' : 'Resolve in Rollover'}
            </button>
          </div>
        </div>
      )}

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

      {/* Sliding Underline Tabs + FTS5 Search Bar (hidden when inside Errands view) */}
      {viewMode !== 'errands' && (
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
      )}

      {/* Cause-List Horizontal Row View OR Morning Court Board OR Errands Queue */}
      {viewMode === 'errands' ? (
        <div className="space-y-4">
          <form onSubmit={handleAddErrandSubmit} className="rounded-md border border-[#E4E4DF] bg-[#F7F7F5] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[#141413]">
                {lang === 'hi' ? 'नया न्यायालयीन कार्य (तलवाना / नकल / स्टाम्प)' : 'Add Court Errand (Talwana / Nakal / Stamp)'}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyMunshiSlip()}
                  className="inline-flex items-center gap-1 rounded border border-[#D1D1CA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#141413] hover:border-[#141413]"
                >
                  <Copy className="h-3 w-3" />
                  <span>{lang === 'hi' ? 'मुंशी स्लिप कॉपी' : 'Copy Munshi Slip'}</span>
                </button>
                <div className="inline-flex rounded border border-[#D1D1CA] bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setErrandFilter('pending')}
                  className={`rounded px-2 py-0.5 ${errandFilter === 'pending' ? 'bg-[#141413] text-white' : 'text-[#575752]'}`}
                >
                  {lang === 'hi' ? 'लंबित' : 'Pending'}
                </button>
                <button
                  type="button"
                  onClick={() => setErrandFilter('all')}
                  className={`rounded px-2 py-0.5 ${errandFilter === 'all' ? 'bg-[#141413] text-white' : 'text-[#575752]'}`}
                >
                  {lang === 'hi' ? 'सभी' : 'All'}
                </button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
              <select
                value={errandCaseId || (cases[0] ? String(cases[0].id) : '')}
                onChange={(e) => setErrandCaseId(e.target.value)}
                className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
              >
                {cases.map((c) => (
                  <option key={c.id} value={String(c.id)}>{c.case_number}</option>
                ))}
              </select>
              <select
                value={errandCategory}
                onChange={(e) => setErrandCategory(e.target.value as CaseErrand['category'])}
                className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="talwana">Talwana / Process Fee</option>
                <option value="nakal">Nakal Pickup</option>
                <option value="stamp">Stamp Paper</option>
                <option value="filing">Filing / Registry</option>
                <option value="other">Other</option>
              </select>
              <input
                type="text"
                value={errandTitle}
                onChange={(e) => setErrandTitle(e.target.value)}
                placeholder={lang === 'hi' ? 'कार्य विवरण (जैसे: गवाह समन तलवाना)' : 'e.g. Deposit Talwana for PW-2'}
                className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                required
              />
              <button
                type="submit"
                disabled={cases.length === 0}
                className="rounded bg-[#141413] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2A2A28] disabled:opacity-50"
              >
                + {lang === 'hi' ? 'जोड़ें' : 'Add Errand'}
              </button>
              <input
                type="date"
                value={errandDueDate}
                onChange={(e) => setErrandDueDate(e.target.value)}
                aria-label={lang === 'hi' ? 'देय दिनांक' : 'Errand due date'}
                className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict sm:col-span-2"
              />
              <input
                type="text"
                value={errandAssignee}
                onChange={(e) => setErrandAssignee(e.target.value)}
                placeholder={lang === 'hi' ? 'ज़िम्मेदार व्यक्ति (जैसे: मुंशी रामू / जूनियर)' : 'Assigned to (e.g. Munshi / Junior)'}
                className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
              />
            </div>
          </form>

          <div className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF] bg-white">
            {errands.filter((er) => (errandFilter === 'pending' ? er.status === 'pending' : true)).length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-[#6E6E68]">
                {lang === 'hi' ? 'कोई लंबित मुंशी कार्य नहीं है।' : 'No pending court errands.'}
              </div>
            ) : (
              errands
                .filter((er) => (errandFilter === 'pending' ? er.status === 'pending' : true))
                .map((er) => (
                  <div key={er.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[#F7F7F5]">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        data-compact="true"
                        onClick={() => setErrands(toggleErrandStatus(er.id))}
                        aria-label="Toggle errand status"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded hover:bg-[#F2F2EE]"
                      >
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            er.status === 'done'
                              ? 'border-[#166534] bg-[#166534] text-white'
                              : 'border-[#575752] bg-white'
                          }`}
                        >
                          {er.status === 'done' && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                      <div>
                        <div className={`text-xs font-medium ${er.status === 'done' ? 'line-through text-[#575752]' : 'text-[#141413]'}`}>
                          {er.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#575752]">
                          <span className="font-semibold uppercase text-[#8A6D3B]">{er.category}</span>
                          <span className="tabular-nums-strict">{er.case_number}</span>
                          <span>{er.assigned_to}</span>
                          <span className="tabular-nums-strict">{formatHearingDate(er.due_date, lang)}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setErrands(deleteErrand(er.id))}
                      aria-label="Delete errand"
                      className="rounded p-1 text-[#8A8A82] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
            )}
          </div>
        </div>
      ) : searching ? (
        <ChamberShimmer rows={4} />
      ) : visibleCases.length === 0 ? (
        renderEmptyState()
      ) : viewMode === 'court_board' ? (
        <div className="space-y-4">
          {groupedByCourt.map(([courtName, courtCases]) => (
            <div key={courtName} className="rounded-md border border-[#E4E4DF] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4DF] bg-[#F7F7F5] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-[#222220]" />
                  <h2 className={`text-xs font-semibold text-[#141413] ${lang === 'hi' ? 'lang-hi' : ''}`}>
                    {courtName}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyJuniorBrief(courtName, courtCases)}
                    className="inline-flex items-center gap-1 rounded border border-[#D1D1CA] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#141413] hover:border-[#141413]"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{lang === 'hi' ? 'कोर्ट ब्रीफ' : 'Courtroom Brief'}</span>
                  </button>
                  <span className="rounded-[3px] bg-white px-2 py-0.5 text-xs font-semibold text-[#575752] tabular-nums-strict border border-[#E4E4DF]">
                    {courtCases.length} {lang === 'hi' ? 'प्रकरण' : courtCases.length === 1 ? 'matter' : 'matters'}
                  </span>
                </div>
              </div>
              <div className="divide-y divide-[#E4E4DF]">
                {courtCases.map((item) => {
                  const status: BoardStatus = item.board_status || 'waiting';
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[#F7F7F5]"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <input
                          key={`${item.id}-${item.item_number ?? ''}`}
                          type="text"
                          defaultValue={item.item_number || ''}
                          onBlur={(e) => {
                            if (e.target.value.trim() !== (item.item_number || '')) {
                              void handleBoardFieldUpdate(item, { item_number: e.target.value.trim() });
                            }
                          }}
                          placeholder="#"
                          aria-label={`Item number for ${item.case_number}`}
                          className="h-9 w-12 shrink-0 rounded-[3px] border border-[#D1D1CA] bg-[#F7F7F5] text-center text-xs font-semibold text-[#141413] tabular-nums-strict focus:border-[#141413] focus:bg-white focus:outline-none"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[#141413] tabular-nums-strict">
                              {item.case_number}
                            </span>
                            <span className="text-xs text-[#6E6E68]">{item.case_stage || item.act_section}</span>
                            {item.opposing_counsel_name && (
                              <span className="text-xs font-medium text-[#8A6D3B]">
                                Opp: {item.opposing_counsel_name}
                                {item.opposing_counsel_phone && (
                                  <a
                                    href={`tel:${item.opposing_counsel_phone}`}
                                    className="ml-1.5 underline hover:text-[#141413]"
                                  >
                                    {lang === 'hi' ? 'कॉल' : 'Call'}
                                  </a>
                                )}
                              </span>
                            )}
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
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['waiting', 'pass_over', 'called', 'done'] as BoardStatus[]).map((st) => {
                          const active = status === st;
                          const labels: Record<BoardStatus, string> = {
                            waiting: lang === 'hi' ? 'प्रतीक्षा' : 'Wait',
                            pass_over: lang === 'hi' ? 'पास-ओवर' : 'Pass-Over',
                            called: lang === 'hi' ? 'पुकार' : 'Called',
                            done: lang === 'hi' ? 'पूर्ण' : 'Done',
                          };
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => void handleBoardFieldUpdate(item, { board_status: st })}
                              className={`rounded border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                                active
                                  ? st === 'done'
                                    ? 'border-[#166534] bg-[#166534] text-white'
                                    : st === 'called'
                                      ? 'border-[#8C1D18] bg-[#8C1D18] text-white'
                                      : st === 'pass_over'
                                        ? 'border-[#8A6D3B] bg-[#8A6D3B] text-white'
                                        : 'border-[#141413] bg-[#141413] text-white'
                                  : 'border-[#E4E4DF] bg-white text-[#575752] hover:border-[#8A8A82]'
                              }`}
                            >
                              {labels[st]}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={(e) => onOpenInFormStudio(item.id, e.currentTarget)}
                          className="ml-1 rounded border border-[#D1D1CA] bg-white px-2.5 py-0.5 text-[10.5px] font-medium text-[#222220] hover:border-[#141413]"
                        >
                          {lang === 'hi' ? 'फ़ॉर्म' : 'Draft'}
                        </button>
                      </div>
                    </div>
                  );
                })}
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

            <div className="flex items-center gap-1 overflow-x-auto border-b border-[#E4E4DF] bg-[#F7F7F5] px-4 py-1.5 text-xs">
              {([
                { id: 'overview' as DetailTab, label: lang === 'hi' ? 'ज़िमनी व नोट्स' : 'Zimni & Notes' },
                { id: 'vault' as DetailTab, label: lang === 'hi' ? `फ़ाइल वॉल्ट (${caseDocs.length})` : `File Vault (${caseDocs.length})` },
                { id: 'brief' as DetailTab, label: lang === 'hi' ? `एग्ज़िबिट / ब्रीफ` : 'Exhibits & Brief' },
                { id: 'errands' as DetailTab, label: lang === 'hi' ? 'मुंशी कार्य' : 'Errands' },
              ]).map((dt) => (
                <button
                  key={dt.id}
                  type="button"
                  onClick={() => setDetailTab(dt.id)}
                  className={`shrink-0 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    detailTab === dt.id
                      ? 'bg-white font-semibold text-[#141413] shadow-xs'
                      : 'text-[#6E6E68] hover:text-[#141413]'
                  }`}
                >
                  {dt.label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {detailTab === 'overview' && (
                <>
                  <div className="grid grid-cols-1 gap-3 border-y border-[#E4E4DF] bg-[#F7F7F5] p-4 sm:grid-cols-2">
                    <div>
                      <div className="text-xs font-medium text-[#6E6E68]">Court</div>
                      <div className="text-xs font-semibold text-[#141413]">{selectedCase.court_name_en}</div>
                      {selectedCase.court_name_hi && (
                        <div className="lang-hi text-xs text-[#575752]">{selectedCase.court_name_hi}</div>
                      )}
                      {selectedCase.opposing_counsel_name && (
                        <div className="mt-2 flex items-center gap-2 text-[11px] text-[#575752]">
                          <span><strong>Opp. Counsel:</strong> {selectedCase.opposing_counsel_name}</span>
                          {selectedCase.opposing_counsel_phone && (
                            <a
                              href={`tel:${selectedCase.opposing_counsel_phone}`}
                              className="inline-flex items-center gap-0.5 font-semibold text-[#141413] hover:underline"
                            >
                              <Phone className="h-3 w-3" /> Call
                            </a>
                          )}
                        </div>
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
                      <div className="text-xs font-semibold text-[#141413]">{t('diary.quickTarikhTitle')}</div>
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
                          tarikhSavedId === selectedCase.id ? 'bg-[#166534]' : 'bg-[#222220] hover:bg-[#141413]'
                        }`}
                      >
                        {tarikhSavedId === selectedCase.id ? '✓ Saved' : t('diary.saveTarikh')}
                      </button>
                    </div>
                  </div>

                  {/* Structured Zimni / Order-Sheet Timeline */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-[#575752]" />
                      <h3 className="text-xs font-semibold text-[#141413]">
                        {lang === 'hi' ? 'ज़िमनी / आदेश-पत्र इतिहास (Timeline)' : 'Zimni / Order-Sheet Timeline'}
                      </h3>
                    </div>

                    <form onSubmit={handleAddZimniEntry} className="grid grid-cols-1 gap-2 rounded border border-[#E4E4DF] bg-[#F7F7F5] p-3 sm:grid-cols-3">
                      <input
                        type="date"
                        value={zimniDate}
                        onChange={(e) => setZimniDate(e.target.value)}
                        className="rounded border border-[#D1D1CA] bg-white px-2 py-1 text-xs tabular-nums-strict"
                      />
                      <input
                        type="text"
                        value={zimniStage}
                        onChange={(e) => setZimniStage(e.target.value)}
                        placeholder={lang === 'hi' ? 'चरण (जैसे: साक्ष्य)' : 'Stage (e.g. Evidence)'}
                        className="rounded border border-[#D1D1CA] bg-white px-2 py-1 text-xs"
                      />
                      <input
                        type="text"
                        value={zimniNextAction}
                        onChange={(e) => setZimniNextAction(e.target.value)}
                        placeholder={lang === 'hi' ? 'अगला कार्य (जैसे: समन जारी)' : 'Next action'}
                        className="rounded border border-[#D1D1CA] bg-white px-2 py-1 text-xs"
                      />
                      <input
                        type="text"
                        value={zimniSummary}
                        onChange={(e) => setZimniSummary(e.target.value)}
                        placeholder={lang === 'hi' ? 'आज की कार्यवाही / आदेश का सार...' : '1-line order summary (what happened in court)...'}
                        className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                        required
                      />
                      <button type="submit" className="rounded bg-[#141413] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2A2A28]">
                        + {lang === 'hi' ? 'ज़िमनी जोड़ें' : 'Log Zimni'}
                      </button>
                    </form>

                    {(selectedCase.zimni_history ?? []).length > 0 && (
                      <div className="space-y-2 border-l-2 border-[#E4E4DF] pl-3.5">
                        {(selectedCase.zimni_history ?? []).map((zm) => (
                          <div key={zm.id} className="rounded border border-[#E4E4DF] bg-white p-2.5 text-xs">
                            <div className="flex items-center justify-between text-[11px] text-[#6E6E68]">
                              <strong className="text-[#141413] tabular-nums-strict">{formatHearingDate(zm.date, lang)}</strong>
                              <span>{zm.stage}</span>
                            </div>
                            <div className="mt-1 text-[#141413]">{zm.order_summary}</div>
                            {zm.next_action && <div className="mt-0.5 text-[11px] text-[#8A6D3B]">→ {zm.next_action}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 border-t border-[#E4E4DF] pt-4">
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
                </>
              )}

              {detailTab === 'vault' && (
                <div className="space-y-4">
                  <div className="rounded-md border border-[#E4E4DF] bg-[#F7F7F5] p-4 space-y-3">
                    <div className="text-xs font-semibold text-[#141413]">
                      {lang === 'hi'
                        ? 'ऑफ़लाइन केस दस्तावेज़ लॉकर (FIR / आदेश / रसीद)'
                        : 'Offline Case Document Locker (FIR / Orders / Receipts)'}
                    </div>
                    <p className="text-[11px] text-[#6E6E68]">
                      {lang === 'hi'
                        ? 'फ़ाइलें सीधे आपके डिवाइस (IndexedDB) में बिना इंटरनेट सहेजी जाती हैं और SHA-256 हैश स्वतः बनता है।'
                        : 'Files stay strictly on-device in IndexedDB (max 15 MB each) with automatic local SHA-256 hashing for Sec. 63(4) BSA.'}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <select
                        value={docType}
                        onChange={(e) => setDocType(e.target.value as CaseDocumentMeta['doc_type'])}
                        className="rounded border border-[#D1D1CA] bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="fir">FIR / Charge-sheet</option>
                        <option value="order_sheet">Order Sheet</option>
                        <option value="bail_order">Bail Order</option>
                        <option value="evidence">Electronic Evidence</option>
                        <option value="receipt">Postal / Court Receipt</option>
                        <option value="vakalatnama">Vakalatnama</option>
                        <option value="other">Other</option>
                      </select>
                      <input
                        type="text"
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        placeholder={lang === 'hi' ? 'दस्तावेज़ शीर्षक' : 'Title (e.g. Certified FIR)'}
                        className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={uploadingDoc}
                        onClick={() => docFileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 rounded bg-[#141413] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2A2A28]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{uploadingDoc ? 'Saving...' : lang === 'hi' ? 'फ़ाइल जोड़ें' : 'Attach File'}</span>
                      </button>
                      <input
                        ref={docFileInputRef}
                        type="file"
                        accept="image/*,.pdf,.doc,.docx,.mp3,.mp4,.txt"
                        onChange={handleUploadCaseDoc}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {caseDocs.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#6E6E68]">
                      {lang === 'hi' ? 'इस प्रकरण में अभी कोई दस्तावेज़ संलग्न नहीं है।' : 'No offline files attached to this case yet.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
                      {caseDocs.map((doc) => (
                        <div key={doc.id} className="space-y-1.5 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-semibold text-[#141413]">{doc.title}</span>
                              <span className="ml-2 rounded bg-[#F2F2EE] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[#575752]">
                                {doc.doc_type} | {formatBytes(doc.size_bytes)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {onSendEvidenceToBsa && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const cid = selectedCase.id;
                                    closeDetailDialog();
                                    onSendEvidenceToBsa(cid, doc.sha256, `${doc.title} (${doc.file_name}, ${formatBytes(doc.size_bytes)})`);
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-1 text-[10.5px] font-semibold text-[#166534]"
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  <span>63(4) BSA</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleOpenStoredDoc(doc)}
                                className="inline-flex items-center gap-1 rounded border border-[#D1D1CA] bg-white px-2 py-1 text-[10.5px] font-medium text-[#141413]"
                              >
                                <Download className="h-3 w-3" /> {lang === 'hi' ? 'खोलें' : 'Open'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteStoredDoc(doc.id)}
                                className="rounded p-1 text-[#8A8A82] hover:text-[#8C1D18]"
                                aria-label="Delete document"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="truncate font-mono text-[10px] text-[#6E6E68]">
                            SHA-256: {doc.sha256}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'brief' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[#141413]">
                      {lang === 'hi' ? 'प्रदर्श (Exhibits) सूची' : 'Trial Exhibit Index (Ex. P-1 / Ex. D-1)'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handlePrintTrialBrief(selectedCase)}
                      className="inline-flex items-center gap-1.5 rounded border border-[#141413] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141413] hover:bg-[#F7F7F5]"
                    >
                      <Printer className="h-3 w-3" />
                      <span>{lang === 'hi' ? '1-पेज ब्रीफ प्रिंट' : 'Print 1-Page Brief'}</span>
                    </button>
                  </div>

                  <form onSubmit={handleAddExhibit} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="text"
                      value={exhibitMark}
                      onChange={(e) => setExhibitMark(e.target.value)}
                      placeholder="Ex. P-1"
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs font-semibold"
                    />
                    <select
                      value={exhibitParty}
                      onChange={(e) => setExhibitParty(e.target.value as 'petitioner' | 'respondent')}
                      className="rounded border border-[#D1D1CA] bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="petitioner">Prosecution / Petitioner</option>
                      <option value="respondent">Defense / Respondent</option>
                    </select>
                    <input
                      type="text"
                      value={exhibitDesc}
                      onChange={(e) => setExhibitDesc(e.target.value)}
                      placeholder="e.g. Seizure Memo / Bank Return Memo"
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                      required
                    />
                    <button type="submit" className="rounded bg-[#141413] px-3 py-1.5 text-xs font-medium text-white">
                      + Add Exhibit
                    </button>
                  </form>

                  {(selectedCase.exhibits ?? []).length > 0 && (
                    <div className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF] text-xs">
                      {(selectedCase.exhibits ?? []).map((ex) => (
                        <div key={ex.id} className="flex items-center justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <strong className="text-[#141413]">{ex.mark}</strong> — {ex.description}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-[10.5px] uppercase text-[#575752]">{ex.party}</span>
                            <button
                              type="button"
                              onClick={() => void handleDeleteExhibit(ex.id)}
                              aria-label={`Delete exhibit ${ex.mark}`}
                              className="rounded p-1 text-[#575752] hover:bg-[#FEF2F2] hover:text-[#8C1D18]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2 border-t border-[#E4E4DF] pt-4">
                    <label htmlFor="arg-notes" className="text-xs font-semibold text-[#141413]">
                      {lang === 'hi' ? 'मुख्य तर्क व विरोधाभास (Argument Cheat-Sheet)' : 'Key Contradictions & Argument Points'}
                    </label>
                    <textarea
                      id="arg-notes"
                      rows={5}
                      value={argumentNotesDraft}
                      onChange={(e) => setArgumentNotesDraft(e.target.value)}
                      placeholder="e.g. PW-1 admitted in cross that seizure panchanama lacked independent witness signatures..."
                      className="w-full rounded border border-[#D1D1CA] bg-white p-3 text-xs leading-relaxed text-[#141413]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveArgumentNotes()}
                      className="rounded bg-[#222220] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#141413]"
                    >
                      {lang === 'hi' ? 'तर्क नोट्स सहेजें' : 'Save Argument Notes'}
                    </button>
                  </div>
                </div>
              )}

              {detailTab === 'errands' && (
                <div className="space-y-3">
                  <form onSubmit={handleAddErrandSubmit} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      value={errandCategory}
                      onChange={(e) => setErrandCategory(e.target.value as CaseErrand['category'])}
                      className="rounded border border-[#D1D1CA] bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="talwana">Talwana / Process Fee</option>
                      <option value="nakal">Nakal Pickup</option>
                      <option value="stamp">Stamp Paper</option>
                      <option value="filing">Filing</option>
                    </select>
                    <input
                      type="text"
                      value={errandTitle}
                      onChange={(e) => setErrandTitle(e.target.value)}
                      placeholder="Task description..."
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                      required
                    />
                    <button type="submit" className="rounded bg-[#141413] px-3 py-1.5 text-xs font-medium text-white">
                      + Add Errand
                    </button>
                  </form>
                  <div className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
                    {errands.filter((er) => er.case_id === selectedCase.id).map((er) => (
                      <div key={er.id} className="flex items-center justify-between py-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setErrands(toggleErrandStatus(er.id))}
                          className={`text-left ${er.status === 'done' ? 'line-through text-[#575752]' : 'text-[#141413]'}`}
                        >
                          <strong className="uppercase text-[#8A6D3B] mr-1.5">[{er.category}]</strong>
                          {er.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => setErrands(deleteErrand(er.id))}
                          className="text-[#8A8A82] hover:text-[#8C1D18]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {errands.filter((er) => er.case_id === selectedCase.id).length === 0 && (
                      <div className="py-6 text-center text-xs text-[#6E6E68]">No errands linked to this case.</div>
                    )}
                  </div>
                </div>
              )}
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

      {/* 5 PM Rapid Bulk Tarikh Rollover Modal */}
      <dialog
        ref={rolloverDialogRef}
        aria-labelledby="rollover-heading"
        onClick={(e) => {
          if (e.target === e.currentTarget) rolloverDialogRef.current?.close();
        }}
        className="m-auto w-[calc(100vw-1rem)] max-w-5xl rounded-md border border-[#E4E4DF] bg-white p-0 text-[#141413] shadow-[0_24px_48px_rgba(20,20,19,0.2)]"
      >
        <div className="flex max-h-[88dvh] flex-col">
          <div className="flex items-center justify-between border-b border-[#E4E4DF] px-5 py-3.5">
            <div>
              <h2 id="rollover-heading" className="text-sm font-semibold text-[#141413]">
                {lang === 'hi'
                  ? '5 PM त्वरित तारीख अपडेट (Bulk Rollover)'
                  : '5 PM Rapid Hearing Rollover & Zimni Log'}
              </h2>
              <p className="text-xs text-[#6E6E68]">
                {lang === 'hi'
                  ? 'आज एवं बकाया प्रकरणों की नई तारीख, चरण, स्थिति व 1-लाइन आदेश एक साथ सहेजें।'
                  : 'Batch-update next dates (+7d/+15d/+30d), stages, status (Active/Reserved/Disposed), and 1-line court orders.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => rolloverDialogRef.current?.close()}
              aria-label="Close rollover"
              className="flex h-9 w-9 items-center justify-center rounded-[3px] text-[#6E6E68] hover:bg-[#F2F2EE]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {rolloverInlineMsg && (
            <div className="border-b border-[#B8DEC6] bg-[#F1F9F4] px-5 py-2 text-xs font-semibold text-[#14532D]">
              {rolloverInlineMsg}
            </div>
          )}

          <div className="flex-1 divide-y divide-[#E4E4DF] overflow-y-auto px-5 py-2">
            {rolloverCandidates.map((c) => {
              const draft = rolloverDrafts[c.id] ?? { nextDate: '', stage: c.case_stage || '', orderSummary: '', status: c.status, dirty: false };
              const wasUpdated = rolloverUpdatedIds.includes(c.id);
              return (
                <div key={c.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#141413] tabular-nums-strict">{c.case_number}</span>
                      <span className="text-xs text-[#575752]">{c.petitioner_en} vs. {c.respondent_en}</span>
                      {c.next_hearing_date < todayIso && (
                        <span className="rounded-[3px] bg-[#FDF3F2] px-1.5 py-0.5 text-xs font-semibold text-[#8C1D18]">
                          {lang === 'hi' ? 'बकाया' : 'OVERDUE'}
                        </span>
                      )}
                      {wasUpdated && (
                        <span className="rounded-[3px] bg-[#F1F9F4] px-1.5 py-0.5 text-xs font-semibold text-[#14532D]">
                          ✓ {lang === 'hi' ? 'सहेजा गया' : 'Updated'}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {[7, 15, 30].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() =>
                            setRolloverDrafts((prev) => ({
                              ...prev,
                              [c.id]: { ...draft, nextDate: addDaysQuick(todayIso, days), dirty: true },
                            }))
                          }
                          className="rounded-[3px] border border-[#D1D1CA] bg-[#F7F7F5] px-2 py-1 text-xs font-medium text-[#141413] hover:border-[#141413]"
                        >
                          +{days}d
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const targetDate = draft.nextDate || c.next_hearing_date;
                          downloadIcsReminder({
                            uid: `case_${c.id}_${targetDate}`,
                            title: `${c.case_number} — ${c.petitioner_en} vs ${c.respondent_en}`,
                            dateIso: targetDate,
                            location: c.court_name_en,
                          });
                          setRolloverInlineMsg(
                            lang === 'hi'
                              ? `${c.case_number} हेतु कैलेंडर अलार्म (.ics) डाउनलोड हुआ (${targetDate}).`
                              : `Downloaded calendar alarm (.ics) for ${c.case_number} (${targetDate}).`,
                          );
                        }}
                        title="Add alarm to calendar"
                        className="rounded-[3px] border border-[#D1D1CA] bg-white p-1 text-[#575752] hover:border-[#141413]"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                      </button>
                      {wasUpdated && (
                        <button
                          type="button"
                          onClick={() => handleWhatsApp(c)}
                          title="Send WhatsApp update"
                          className="shrink-0 rounded-[3px] bg-[#14532D] px-2 py-1 text-xs font-medium text-white"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="date"
                      value={draft.nextDate}
                      onChange={(e) =>
                        setRolloverDrafts((prev) => ({
                          ...prev,
                          [c.id]: { ...draft, nextDate: e.target.value, dirty: true },
                        }))
                      }
                      aria-label={`Next date for ${c.case_number}`}
                      className="rounded-[3px] border border-[#D1D1CA] bg-white px-2 py-1.5 text-xs tabular-nums-strict sm:col-span-3"
                    />
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setRolloverDrafts((prev) => ({
                          ...prev,
                          [c.id]: { ...draft, status: e.target.value as CaseStatus, dirty: true },
                        }))
                      }
                      aria-label={`Status for ${c.case_number}`}
                      className="rounded-[3px] border border-[#D1D1CA] bg-white px-2 py-1.5 text-xs sm:col-span-2"
                    >
                      <option value="active">{lang === 'hi' ? 'सक्रिय' : 'Active'}</option>
                      <option value="reserved">{lang === 'hi' ? 'सुरक्षित' : 'Reserved'}</option>
                      <option value="sine_die">Sine Die</option>
                      <option value="disposed">{lang === 'hi' ? 'निराकृत' : 'Disposed'}</option>
                    </select>
                    <input
                      type="text"
                      value={draft.stage}
                      onChange={(e) =>
                        setRolloverDrafts((prev) => ({
                          ...prev,
                          [c.id]: { ...draft, stage: e.target.value, dirty: true },
                        }))
                      }
                      placeholder={lang === 'hi' ? 'चरण' : 'Next Stage'}
                      className="rounded-[3px] border border-[#D1D1CA] bg-white px-2 py-1.5 text-xs sm:col-span-3"
                    />
                    <input
                      type="text"
                      value={draft.orderSummary}
                      onChange={(e) =>
                        setRolloverDrafts((prev) => ({
                          ...prev,
                          [c.id]: { ...draft, orderSummary: e.target.value, dirty: true },
                        }))
                      }
                      placeholder={lang === 'hi' ? 'संक्षिप्त आदेश / ज़िमनी...' : '1-line order summary...'}
                      className="rounded-[3px] border border-[#D1D1CA] bg-white px-2 py-1.5 text-xs sm:col-span-4"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4DF] bg-[#F7F7F5] px-5 py-3">
            <span className="text-xs text-[#6E6E68]">
              {rolloverCandidates.length} {lang === 'hi' ? 'प्रकरण सूचीबद्ध' : 'matter(s) queued'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => rolloverDialogRef.current?.close()}
                className="h-9 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#575752]"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close'}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveRollover()}
                className="h-9 rounded-[3px] bg-[#141413] px-4 text-xs font-semibold text-white hover:bg-[#2A2A28]"
              >
                {lang === 'hi' ? 'सभी सहेजें व ज़िमनी दर्ज करें' : 'Save All & Log Zimni'}
              </button>
            </div>
          </div>
        </div>
      </dialog>

      {/* Styled Delete Case Confirmation Dialog */}
      <dialog
        ref={deleteCaseDialogRef}
        aria-labelledby="case-delete-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            deleteCaseDialogRef.current?.close();
            setCaseToDelete(null);
          }
        }}
        onCancel={() => setCaseToDelete(null)}
        className="m-auto w-[calc(100vw-1.5rem)] max-w-sm rounded-md border border-[#E4E4DF] bg-white p-5 text-[#141413] shadow-[0_24px_48px_rgba(20,20,19,0.2)]"
      >
        <h2 id="case-delete-title" className="text-sm font-semibold text-[#141413]">
          {lang === 'hi' ? 'प्रकरण स्थायी रूप से हटाएँ?' : 'Delete Matter Permanently?'}
        </h2>
        <p className="mt-1.5 text-xs text-[#575752]">
          {caseToDelete ? `${caseToDelete.case_number} — ${caseToDelete.petitioner_en} vs. ${caseToDelete.respondent_en}` : ''}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              deleteCaseDialogRef.current?.close();
              setCaseToDelete(null);
            }}
            className="h-9 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#575752]"
          >
            {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => void confirmDeleteCase()}
            className="h-9 rounded-[3px] bg-[#8C1D18] px-3 text-xs font-medium text-white hover:bg-[#701612]"
          >
            {lang === 'hi' ? 'हटाएँ' : 'Delete Matter'}
          </button>
        </div>
      </dialog>

    </div>
  );
};
