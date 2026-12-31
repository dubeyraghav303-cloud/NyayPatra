import React, { useEffect, useRef, useState } from 'react';
import {
  Printer,
  FileDown,
  FileText,
  Ruler,
  CheckSquare,
  Check,
  Camera,
  Upload,
  Trash2,
  Loader2,
  X,
  Database,
  Plus,
} from 'lucide-react';
import type {
  AdvocateProfile,
  CaseRecord,
  FormStudioBridgeState,
  FormTemplateId,
} from '../types/models';
import {
  COURT_FORM_TEMPLATES,
  getTemplateById,
  type CourtFormFieldValues,
} from '../templates/registry';
import {
  DEFAULT_FEHRIST_DATA,
  FehristVerifiedForm,
  type FehristExtraData,
} from '../templates/verified/FehristVerifiedForm';
import {
  DEFAULT_NAKAL_ARJI_DATA,
  NakalArjiVerifiedForm,
  type NakalArjiExtraData,
} from '../templates/verified/NakalArjiVerifiedForm';
import {
  AdjournmentVerifiedForm,
  BailApplicationVerifiedForm,
  DEFAULT_MP_EXTRA_FIELDS,
  HaziriMaafiVerifiedForm,
  Maintenance144VerifiedForm,
  Ni138NoticeVerifiedForm,
  RazinamaVerifiedForm,
  Section63BsaVerifiedForm,
  TalwanaMemoVerifiedForm,
  VakalatnamaVerifiedForm,
  type MpCourtExtraFields,
} from '../templates/verified/MpDistrictVerifiedForms';
import { exportCourtFormToDocx } from '../utils/docxExport';
import {
  ALL_DATABASE_FIELD_TOKENS,
  analyzeFormPhotoForNewType,
  finalizeNewFormType,
  loadSynthesizedForms,
  resolveSynthesizedBody,
  saveSynthesizedForms,
  type DraftSynthesizedForm,
  type SynthesizedCourtForm,
} from '../utils/formSynthesizer';
import { useI18n } from '../i18n/I18nContext';
import { BilingualInput } from '../components/BilingualInput';
import { formatHearingDate, getTodayIso } from '../utils/whatsapp';

type PaperSizeOption = 'legal' | 'a4';

interface FormStudioModuleProps {
  cases: CaseRecord[];
  profile: AdvocateProfile;
  bridgeState: FormStudioBridgeState | null;
  onClearBridge: () => void;
  onTemplateUrlChange?: (templateId: string) => void;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

function deriveFilingPlace(barCouncilNo: string): string {
  if (/^UP\b/i.test(barCouncilNo.trim())) return 'Lucknow (Uttar Pradesh)';
  return 'Indore (Madhya Pradesh)';
}

function isLikelyCriminalCase(c: CaseRecord | null): boolean {
  if (!c) return false;
  return /\b(?:BNS|BNSS|IPC|CrPC|RCT|ST|MCRC|FIR|Crime|NI Act|138|144|480|482|483)\b|थाना|अपराध|धारा/i.test(
    `${c.case_number} ${c.act_section} ${c.court_name_en}`,
  );
}

function buildFieldValues(
  profile: AdvocateProfile,
  selectedCase: CaseRecord | null,
): CourtFormFieldValues {
  return {
    courtNameEn: selectedCase?.court_name_en ?? '',
    courtNameHi: selectedCase?.court_name_hi ?? '',
    caseNumber: selectedCase?.case_number ?? '',
    actSection: selectedCase?.act_section ?? '',
    petitionerEn: selectedCase?.petitioner_en ?? '',
    petitionerHi: selectedCase?.petitioner_hi ?? '',
    respondentEn: selectedCase?.respondent_en ?? '',
    respondentHi: selectedCase?.respondent_hi ?? '',
    hearingDate: selectedCase?.next_hearing_date ?? getTodayIso(),
    advocateNameEn: profile.full_name_en,
    advocateNameHi: profile.full_name_hi,
    barCouncilNo: profile.bar_council_no,
    chamberAddressEn: profile.chamber_address_en,
    chamberAddressHi: profile.chamber_address_hi,
    advocatePhone: profile.phone,
    filingPlace: deriveFilingPlace(profile.bar_council_no),
  };
}

export const FormStudioModule: React.FC<FormStudioModuleProps> = ({
  cases,
  profile,
  bridgeState,
  onClearBridge,
  onTemplateUrlChange,
  notify,
}) => {
  const { lang, t } = useI18n();
  const isHi = lang === 'hi';

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    bridgeState?.templateId ?? 'vakalatnama',
  );
  const [customForms, setCustomForms] = useState<SynthesizedCourtForm[]>(() =>
    loadSynthesizedForms(),
  );
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    bridgeState?.caseId ? String(bridgeState.caseId) : cases[0] ? String(cases[0].id) : '',
  );
  const [previewLang, setPreviewLang] = useState<'hi' | 'en'>(lang);
  const [exportTicked, setExportTicked] = useState(false);

  // Page Setup Options
  const [paperSize, setPaperSize] = useState<PaperSizeOption>('legal');
  const [includeBindingMargin, setIncludeBindingMargin] = useState<boolean>(true);
  const [includeAdvocateFooter, setIncludeAdvocateFooter] = useState<boolean>(true);
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');

  // Per-form custom extra field values (e.g., FIR No., Police Station, Grounds)
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>({});

  // Verified Fehrist, Nakal Arji & MP District Court form-specific state
  const [fehristData, setFehristData] = useState<FehristExtraData>(DEFAULT_FEHRIST_DATA);
  const [nakalData, setNakalData] = useState<NakalArjiExtraData>(DEFAULT_NAKAL_ARJI_DATA);
  const [mpExtra, setMpExtra] = useState<MpCourtExtraFields>(() => ({
    ...DEFAULT_MP_EXTRA_FIELDS,
    filingPlace: /^UP\b/i.test(profile.bar_council_no.trim())
      ? 'लखनऊ (उत्तर प्रदेश)'
      : 'इंदौर (मध्य प्रदेश)',
    adjournmentLaw: isLikelyCriminalCase(
      cases.find((c) => c.id === bridgeState?.caseId) ?? cases[0] ?? null,
    )
      ? 'धारा 346 भारतीय नागरिक सुरक्षा संहिता, 2023 (BNSS)'
      : 'आदेश 17 नियम 1 सहपठित धारा 151 व्य.प्र.सं., 1908 (CPC)',
  }));
  const [exportingDocx, setExportingDocx] = useState(false);
  const [hashingFile, setHashingFile] = useState(false);
  const hashFileInputRef = useRef<HTMLInputElement>(null);

  // Photo -> New Form Type Modal State
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const newFormDialogRef = useRef<HTMLDialogElement>(null);
  const paperStageRef = useRef<HTMLDivElement>(null);
  const paperSheetRef = useRef<HTMLDivElement>(null);
  const [mobileSheetScale, setMobileSheetScale] = useState<number>(1);
  const [scaledWrapperHeight, setScaledWrapperHeight] = useState<number | null>(null);
  const [synthesizing, setSynthesizing] = useState(false);
  const [synthProgress, setSynthProgress] = useState(0);
  const [synthStage, setSynthStage] = useState('');
  const [scannedThumbUrl, setScannedThumbUrl] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<DraftSynthesizedForm | null>(null);
  const [newFormNameEn, setNewFormNameEn] = useState('');
  const [newFormNameHi, setNewFormNameHi] = useState('');
  const [newFormBody, setNewFormBody] = useState('');

  const selectedCase = cases.find((c) => String(c.id) === selectedCaseId) ?? null;

  const [fields, setFields] = useState<CourtFormFieldValues>(() =>
    buildFieldValues(profile, selectedCase),
  );

  useEffect(() => {
    if (!bridgeState) return;
    if (bridgeState.templateId) {
      setSelectedTemplateId(bridgeState.templateId);
    }
    if (bridgeState.caseId) {
      const targetId = String(bridgeState.caseId);
      setSelectedCaseId(targetId);
      const found = cases.find((c) => c.id === bridgeState.caseId) ?? null;
      setFields(buildFieldValues(profile, found));
      setMpExtra((prev) => ({
        ...prev,
        adjournmentLaw: isLikelyCriminalCase(found)
          ? 'धारा 346 भारतीय नागरिक सुरक्षा संहिता, 2023 (BNSS)'
          : 'आदेश 17 नियम 1 सहपठित धारा 151 व्य.प्र.सं., 1908 (CPC)',
      }));
    }
    if (
      bridgeState.prefillHash ||
      bridgeState.prefillRecordDescription ||
      bridgeState.prefillChequeDate ||
      bridgeState.prefillReturnMemoDate
    ) {
      setMpExtra((prev) => ({
        ...prev,
        sha256Hash: bridgeState.prefillHash ?? prev.sha256Hash,
        recordDescription: bridgeState.prefillRecordDescription ?? prev.recordDescription,
        chequeDate: bridgeState.prefillChequeDate ?? prev.chequeDate,
        returnMemoDate: bridgeState.prefillReturnMemoDate ?? prev.returnMemoDate,
      }));
    }
    if (typeof bridgeState.prefillUrgent === 'boolean') {
      setNakalData((prev) => ({
        ...prev,
        urgency: bridgeState.prefillUrgent ? 'अर्जेन्ट' : 'साधारण',
      }));
    }
  }, [bridgeState, cases, profile]);

  useEffect(() => {
    setPreviewLang(lang);
  }, [lang]);

  // Proportional Legal/A4 paper scaling on narrow mobile viewports (< 580px)
  useEffect(() => {
    const stageEl = paperStageRef.current;
    const sheetEl = paperSheetRef.current;
    if (!stageEl || !sheetEl || typeof ResizeObserver === 'undefined') return;

    const NATURAL_WIDTH = 580;
    const updateScale = () => {
      const style = window.getComputedStyle(stageEl);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const avail = stageEl.clientWidth - padX;
      if (avail > 0 && avail < NATURAL_WIDTH) {
        const s = Math.max(0.46, avail / NATURAL_WIDTH);
        setMobileSheetScale(s);
        setScaledWrapperHeight(Math.ceil(sheetEl.offsetHeight * s));
      } else {
        setMobileSheetScale(1);
        setScaledWrapperHeight(null);
      }
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(stageEl);
    ro.observe(sheetEl);
    return () => ro.disconnect();
  }, [selectedTemplateId, paperSize, includeBindingMargin, includeAdvocateFooter, previewLang]);

  useEffect(() => {
    return () => {
      if (scannedThumbUrl) URL.revokeObjectURL(scannedThumbUrl);
    };
  }, [scannedThumbUrl]);

  const activeCustomForm = customForms.find((f) => f.id === selectedTemplateId) ?? null;
  const activeBuiltInTemplate = activeCustomForm
    ? null
    : getTemplateById(selectedTemplateId as FormTemplateId);

  const activeTitleEn = activeCustomForm
    ? activeCustomForm.nameEn
    : activeBuiltInTemplate!.nameEn;
  const activeTitleHi = activeCustomForm
    ? activeCustomForm.nameHi
    : activeBuiltInTemplate!.nameHi;
  const activeShortCode = activeCustomForm
    ? activeCustomForm.shortCode
    : activeBuiltInTemplate!.shortCode;
  const activeCategory = activeCustomForm
    ? activeCustomForm.courtCategory
    : activeBuiltInTemplate!.courtCategory;

  const handleCaseSelectChange = (nextId: string) => {
    setSelectedCaseId(nextId);
    const found = cases.find((c) => String(c.id) === nextId) ?? null;
    setFields(buildFieldValues(profile, found));
    setMpExtra((prev) => ({
      ...prev,
      adjournmentLaw: isLikelyCriminalCase(found)
        ? 'धारा 346 भारतीय नागरिक सुरक्षा संहिता, 2023 (BNSS)'
        : 'आदेश 17 नियम 1 सहपठित धारा 151 व्य.प्र.सं., 1908 (CPC)',
      policeStation: found?.police_station || prev.policeStation,
      crimeNo: found?.fir_number || prev.crimeNo,
    }));
  };

  const closeNewFormModal = () => {
    newFormDialogRef.current?.close();
    setPendingDraft(null);
    setSynthesizing(false);
  };

  const handleFormPhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (scannedThumbUrl) URL.revokeObjectURL(scannedThumbUrl);
    setScannedThumbUrl(URL.createObjectURL(file));
    setPendingDraft(null);
    setNewFormNameEn('');
    setNewFormNameHi('');
    setNewFormBody('');
    setSynthesizing(true);
    setSynthProgress(8);
    setSynthStage(t('studio.synthesizing'));

    // Open the "Add New Form Type" modal immediately so the lawyer sees progress and names the form
    newFormDialogRef.current?.showModal();

    try {
      const draft = await analyzeFormPhotoForNewType(file, (pct, stage) => {
        setSynthProgress(pct);
        setSynthStage(stage);
      });

      setPendingDraft(draft);
      setNewFormNameEn(draft.suggestedNameEn);
      setNewFormNameHi(draft.suggestedNameHi);
      setNewFormBody(draft.bodyTemplate);
    } catch {
      notify('Could not process image. Please try a clearer photo.', 'warning');
      closeNewFormModal();
    } finally {
      setSynthesizing(false);
    }
  };

  const handleSaveNewFormType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDraft || !newFormNameEn.trim()) return;

    const saved = finalizeNewFormType(
      pendingDraft,
      newFormNameEn,
      newFormNameHi,
      newFormBody,
      customForms.length + 1,
    );

    const updatedList = [saved, ...customForms];
    setCustomForms(updatedList);
    saveSynthesizedForms(updatedList);
    setSelectedTemplateId(saved.id);

    // Ensure currently selected Case Diary record immediately populates all database fields
    const currentCase = cases.find((c) => String(c.id) === selectedCaseId) ?? cases[0] ?? null;
    if (currentCase && !selectedCaseId) {
      setSelectedCaseId(String(currentCase.id));
    }
    setFields(buildFieldValues(profile, currentCase));

    closeNewFormModal();
    notify(
      `Added new form type "${saved.nameEn}" (${saved.shortCode}) with ${saved.autoMappedTokens.length} auto-filled database fields.`,
      'success',
    );
  };

  const handleInsertDatabaseToken = (token: string) => {
    setNewFormBody((prev) => (prev ? `${prev} ${token}` : token));
  };

  const handleUpdateCustomBody = (nextBody: string) => {
    if (!activeCustomForm) return;
    const nextList = customForms.map((f) =>
      f.id === activeCustomForm.id ? { ...f, bodyTemplate: nextBody } : f,
    );
    setCustomForms(nextList);
    saveSynthesizedForms(nextList);
  };

  const handleDeleteCustomForm = (id: string) => {
    const nextList = customForms.filter((f) => f.id !== id);
    setCustomForms(nextList);
    saveSynthesizedForms(nextList);
    if (selectedTemplateId === id) {
      setSelectedTemplateId('vakalatnama');
    }
    notify('Removed custom form type.', 'info');
  };

  const onPrintPlaceholder = () => {
    const sizeLabel = paperSize === 'legal' ? 'Legal (8.5" × 14")' : 'A4 (8.27" × 11.69")';
    const marginLabel = includeBindingMargin ? '1.5" binding margin' : '0.75" standard margin';
    notify(`Printing "${activeTitleEn}" on ${sizeLabel} with ${marginLabel}.`, 'info');
    window.print();
  };

  const handleComputeLocalSha256 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.crypto?.subtle) {
      notify('Web Crypto SHA-256 is unavailable in this browser context.', 'warning');
      return;
    }
    setHashingFile(true);
    try {
      const buf = await file.arrayBuffer();
      const digest = await window.crypto.subtle.digest('SHA-256', buf);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
      setMpExtra((prev) => ({
        ...prev,
        sha256Hash: hex,
        recordDescription: prev.recordDescription || `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`,
      }));
      notify(`Computed local SHA-256 hash for "${file.name}".`, 'success');
    } catch {
      notify('Could not compute SHA-256 hash.', 'warning');
    } finally {
      setHashingFile(false);
    }
  };

  const handleExportDocx = async () => {
    setExportingDocx(true);
    try {
      const fileName = await exportCourtFormToDocx({
        templateId: activeCustomForm ? 'custom' : selectedTemplateId,
        titleEn: activeTitleEn,
        titleHi: activeTitleHi,
        paperSize,
        includeBindingMargin,
        includeAdvocateFooter,
        fields,
        fehristData,
        nakalData,
        mpExtra,
        customResolvedBody: activeCustomForm ? resolvedCustomBody : undefined,
      });
      setExportTicked(true);
      setTimeout(() => setExportTicked(false), 1800);
      notify(`Downloaded Word file: ${fileName}`, 'success');
    } catch {
      notify('Failed to generate .docx document.', 'warning');
    } finally {
      setExportingDocx(false);
    }
  };

  const resolvedCustomBody = activeCustomForm
    ? resolveSynthesizedBody(
        activeCustomForm.bodyTemplate,
        fields,
        previewLang,
        customFieldValues,
      )
    : '';

  const dynamicPrintCss = `
    @page {
      size: ${paperSize === 'legal' ? '8.5in 14in' : '210mm 297mm'};
      margin: 0;
    }
    @media print {
      html, body {
        width: ${paperSize === 'legal' ? '8.5in' : '210mm'} !important;
        min-height: ${paperSize === 'legal' ? '14in' : '297mm'} !important;
      }
      .print-legal-sheet {
        width: ${paperSize === 'legal' ? '8.5in' : '210mm'} !important;
        max-width: ${paperSize === 'legal' ? '8.5in' : '210mm'} !important;
        min-height: ${paperSize === 'legal' ? '14in' : '297mm'} !important;
        padding-left: ${includeBindingMargin ? '1.5in' : '0.75in'} !important;
        padding-right: 0.75in !important;
        padding-top: 1in !important;
        padding-bottom: 1in !important;
      }
    }
  `;

  return (
    <div className="space-y-5 pb-12 print:space-y-0 print:pb-0">
      <style>{dynamicPrintCss}</style>

      {/* Page Header */}
      <div className="no-print flex flex-wrap items-end justify-between gap-3 border-b border-[#E4E4DF] pb-4">
        <div>
          <h1 className="text-[19px] font-semibold tracking-[-0.02em] text-[#141413] sm:text-[22px]">
            {t('studio.title')}
          </h1>
          <p className="mt-0.5 hidden text-sm text-[#575752] sm:block">{t('studio.subtitle')}</p>
        </div>

        <div className="hidden items-center gap-2 text-xs text-[#6E6E68] sm:flex">
          <Ruler className="h-3.5 w-3.5 text-[#222220]" />
          <span className="font-medium text-[#222220] tabular-nums-strict">
            {paperSize === 'legal' ? 'Legal (8.5 × 14 in)' : 'A4 (210 × 297 mm)'}
          </span>
          <span className="text-[#D1D1CA]">|</span>
          <span>
            {includeBindingMargin
              ? isHi
                ? '1.5" बाइंडिंग मार्जिन'
                : '1.5" Binding Margin'
              : isHi
                ? 'मानक 0.75" मार्जिन'
                : 'Standard 0.75" Margin'}
          </span>
        </div>
      </div>

      {/* Mobile / Tablet 2-Pane Switcher (< xl) — Eliminates endless stacked scrolling */}
      <div
        key={mobilePane}
        role="tablist"
        aria-label="Form Studio view"
        className="no-print vd-squash-pop grid grid-cols-2 rounded-[3px] border border-[#D1D1CA] bg-[#F7F7F5] p-0.5 text-xs font-medium xl:hidden"
      >
        <button
          type="button"
          role="tab"
          data-no-magnet="true"
          aria-selected={mobilePane === 'edit'}
          onClick={() => setMobilePane('edit')}
          className={`h-9 rounded-[2px] transition-colors ${
            mobilePane === 'edit'
              ? 'bg-white font-semibold text-[#141413] shadow-xs'
              : 'text-[#6E6E68]'
          }`}
        >
          {isHi ? 'प्रपत्र भरें' : 'Configure Form'}
        </button>
        <button
          type="button"
          role="tab"
          data-no-magnet="true"
          aria-selected={mobilePane === 'preview'}
          onClick={() => setMobilePane('preview')}
          className={`h-9 rounded-[2px] transition-colors ${
            mobilePane === 'preview'
              ? 'bg-white font-semibold text-[#141413] shadow-xs'
              : 'text-[#6E6E68]'
          }`}
        >
          {isHi ? 'प्रीव्यू व .docx' : 'Paper Preview & Export'}
        </button>
      </div>

      {/* Bridge Banner when navigated from Dilemma Assistant */}
      {bridgeState?.sourceContext && (
        <div className="no-print flex items-center justify-between gap-3 border-y border-[#D1D1CA] bg-[#F7F7F5] px-4 py-2.5 text-xs text-[#222220]">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-[#222220]" />
            <span>
              <strong>{t('studio.bridgeBanner')}:</strong> {bridgeState.sourceContext} —{' '}
              <span className="font-semibold">
                {activeTitleEn} ({activeTitleHi})
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClearBridge}
            className="text-[#6E6E68] hover:text-[#141413] underline"
          >
            {isHi ? 'बंद करें' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* 40 / 60 Desk-Mat Split Screen (Tabbed on < xl for uncluttered mobile UX) */}
      <div className="print-reset-wrapper grid grid-cols-1 gap-6 xl:grid-cols-10">
        {/* LEFT PANEL (40%) */}
        <div
          className={`no-print space-y-6 xl:col-span-4 ${
            mobilePane === 'edit' ? 'block' : 'hidden xl:block'
          }`}
        >
          {/* Add New Form Type from Photo / Image */}
          <section className="vd-glass rounded-md p-4 space-y-3">
            <div>
              <h2 className="text-xs font-semibold text-[#141413]">
                {isHi
                  ? 'फ़ोटो से नया फ़ॉर्म प्रकार जोड़ें'
                  : 'Add New Form Type from Photo'}
              </h2>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#6E6E68]">
                {isHi
                  ? 'किसी भी भौतिक कोर्ट फ़ॉर्म की फ़ोटो अपलोड करें, उसका नाम दें — ऐप स्वतः डेटाबेस फ़ील्ड जोड़ देगा और प्रकरण चुनते ही सभी विवरण भर देगा।'
                  : 'Upload a picture of any court form, name the new form type, and NyayPatra will automatically insert database fields so selecting any case fills it instantly.'}
              </p>
              <p className="mt-1 rounded border border-[#E4E4DF] bg-[#F7F7F5] px-2 py-1 text-[10.5px] leading-snug text-[#575752]">
                {isHi
                  ? 'नोट: पहली बार OCR मॉडल डाउनलोड होने हेतु इंटरनेट आवश्यक है; बिना इंटरनेट के आप सीधे मैनुअल फ़ॉर्म बना सकते हैं।'
                  : 'Note: First-time OCR scanning downloads Hindi/English language data from CDN. Offline users can still create and save custom templates manually.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded bg-[#222220] px-3 text-xs font-medium text-white hover:bg-[#141413]"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{t('studio.takePhoto')}</span>
              </button>

              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#222220] hover:border-[#141413] hover:bg-[#F7F7F5]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t('studio.uploadImage')}</span>
              </button>

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFormPhotoSelected}
                className="hidden"
                aria-label={t('studio.takePhoto')}
              />
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                onChange={handleFormPhotoSelected}
                className="hidden"
                aria-label={t('studio.uploadImage')}
              />
            </div>
          </section>

          {/* Page Setup Toggles: Legal/A4, 1.5" Binding Margin, Optional Footer */}
          <section className="space-y-3 border-t border-[#E4E4DF] pt-4">
            <h2 className="text-xs font-semibold text-[#575752]">
              {isHi ? 'पृष्ठ एवं मुद्रण सेटिंग्स' : 'Page & Print Calibration'}
            </h2>

            <div className="grid grid-cols-1 gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#3A3A36]">
                  {t('studio.paperSizeLabel')}
                </span>
                <div
                  key={paperSize}
                  role="group"
                  aria-label="Paper size"
                  className="vd-squash-pop inline-flex rounded border border-[#D1D1CA] bg-[#F7F7F5] p-0.5 text-[11px] font-medium"
                >
                  <button
                    type="button"
                    data-no-magnet="true"
                    onClick={() => setPaperSize('legal')}
                    aria-pressed={paperSize === 'legal'}
                    className={`rounded-[3px] px-2.5 py-1 transition-colors ${
                      paperSize === 'legal'
                        ? 'bg-white font-semibold text-[#141413] shadow-xs'
                        : 'text-[#6E6E68] hover:text-[#141413]'
                    }`}
                  >
                    Legal (8.5×14&quot;)
                  </button>
                  <button
                    type="button"
                    data-no-magnet="true"
                    onClick={() => setPaperSize('a4')}
                    aria-pressed={paperSize === 'a4'}
                    className={`rounded-[3px] px-2.5 py-1 transition-colors ${
                      paperSize === 'a4'
                        ? 'bg-white font-semibold text-[#141413] shadow-xs'
                        : 'text-[#6E6E68] hover:text-[#141413]'
                    }`}
                  >
                    A4
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#3A3A36]">
                  {t('studio.bindingMarginLabel')}
                </span>
                <div
                  key={String(includeBindingMargin)}
                  role="group"
                  aria-label="Left binding margin"
                  className="vd-squash-pop inline-flex rounded border border-[#D1D1CA] bg-[#F7F7F5] p-0.5 text-[11px] font-medium"
                >
                  <button
                    type="button"
                    data-no-magnet="true"
                    onClick={() => setIncludeBindingMargin(true)}
                    aria-pressed={includeBindingMargin}
                    className={`rounded-[3px] px-2.5 py-1 transition-colors ${
                      includeBindingMargin
                        ? 'bg-white font-semibold text-[#141413] shadow-xs'
                        : 'text-[#6E6E68] hover:text-[#141413]'
                    }`}
                  >
                    {isHi ? '1.5" रखें' : '1.5" On'}
                  </button>
                  <button
                    type="button"
                    data-no-magnet="true"
                    onClick={() => setIncludeBindingMargin(false)}
                    aria-pressed={!includeBindingMargin}
                    className={`rounded-[3px] px-2.5 py-1 transition-colors ${
                      !includeBindingMargin
                        ? 'bg-white font-semibold text-[#141413] shadow-xs'
                        : 'text-[#6E6E68] hover:text-[#141413]'
                    }`}
                  >
                    {isHi ? 'मानक' : 'Standard'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#3A3A36]">
                  {t('studio.advocateFooterLabel')}
                </span>
                <div
                  key={String(includeAdvocateFooter)}
                  role="group"
                  aria-label="Advocate footer visibility"
                  className="vd-squash-pop inline-flex rounded border border-[#D1D1CA] bg-[#F7F7F5] p-0.5 text-[11px] font-medium"
                >
                  <button
                    type="button"
                    data-no-magnet="true"
                    onClick={() => setIncludeAdvocateFooter(true)}
                    aria-pressed={includeAdvocateFooter}
                    className={`rounded-[3px] px-2.5 py-1 transition-colors ${
                      includeAdvocateFooter
                        ? 'bg-white font-semibold text-[#141413] shadow-xs'
                        : 'text-[#6E6E68] hover:text-[#141413]'
                    }`}
                  >
                    {isHi ? 'शामिल करें' : 'Include'}
                  </button>
                  <button
                    type="button"
                    data-no-magnet="true"
                    onClick={() => setIncludeAdvocateFooter(false)}
                    aria-pressed={!includeAdvocateFooter}
                    className={`rounded-[3px] px-2.5 py-1 transition-colors ${
                      !includeAdvocateFooter
                        ? 'bg-white font-semibold text-[#141413] shadow-xs'
                        : 'text-[#6E6E68] hover:text-[#141413]'
                    }`}
                  >
                    {isHi ? 'हटाएँ' : 'Omit'}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Custom Chamber Form Types (Added via Photo Upload) */}
          {customForms.length > 0 && (
            <section className="space-y-2 border-t border-[#E4E4DF] pt-4">
              <h2 className="text-xs font-semibold text-[#575752]">
                {t('studio.customTemplates')}
              </h2>
              <div className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
                {customForms.map((cf) => {
                  const active = cf.id === selectedTemplateId;
                  return (
                    <div
                      key={cf.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                        active
                          ? 'bg-[#F7F7F5] shadow-[inset_2px_0_0_#141413]'
                          : 'bg-white hover:bg-[#F7F7F5]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedTemplateId(cf.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-xs font-semibold text-[#141413]">
                          {cf.nameEn}
                          {cf.nameHi && cf.nameHi !== cf.nameEn && (
                            <span className="lang-hi ml-1.5 font-normal text-[#6E6E68]">
                              {cf.nameHi}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-[#166534]">
                          {cf.autoMappedTokens.length}{' '}
                          {isHi ? 'डेटाबेस फ़ील्ड स्वतः जुड़े' : 'database fields auto-linked'}
                        </div>
                      </button>
                      <span className="shrink-0 rounded bg-[#222220] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums-strict">
                        {cf.shortCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomForm(cf.id)}
                        aria-label="Delete custom form type"
                        className="rounded p-1 text-[#8A8A82] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Built-in Form Types */}
          <section className="space-y-2 border-t border-[#E4E4DF] pt-4">
            <h2 className="text-xs font-semibold text-[#575752]">{t('studio.selectTemplate')}</h2>
            <div className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
              {COURT_FORM_TEMPLATES.map((tpl) => {
                const active = tpl.id === selectedTemplateId;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setSelectedTemplateId(tpl.id);
                      onTemplateUrlChange?.(tpl.id);
                    }}
                    className={`flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-[#F7F7F5] text-[#141413] shadow-[inset_2px_0_0_#141413]'
                        : 'bg-white text-[#141413] hover:bg-[#F7F7F5]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className={`flex flex-wrap items-center gap-1.5 text-xs leading-snug ${active ? 'font-semibold' : 'font-medium'}`}>
                        <span>{tpl.nameEn}</span>
                        {tpl.status === 'verified_court_format' && (
                          <span className="rounded border border-[#BBF7D0] bg-[#F0FDF4] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#166534]">
                            {isHi ? 'सत्यापित' : 'Verified'}
                          </span>
                        )}
                      </div>
                      <div className="lang-hi text-[11px] text-[#6E6E68]">{tpl.nameHi}</div>
                    </div>
                    <span
                      className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold tabular-nums-strict ${
                        active ? 'bg-[#222220] text-white' : 'bg-[#F2F2EE] text-[#575752]'
                      }`}
                    >
                      {tpl.shortCode}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Case Selector — Selecting any case immediately populates ALL database fields! */}
          <section className="space-y-4 border-t border-[#E4E4DF] pt-4">
            <div>
              <label
                htmlFor="studio-case-select"
                className="mb-1.5 block text-xs font-semibold text-[#141413]"
              >
                {t('studio.selectCase')}
              </label>
              <select
                id="studio-case-select"
                value={selectedCaseId}
                onChange={(e) => handleCaseSelectChange(e.target.value)}
                className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors"
              >
                <option value="">{t('studio.noCaseSelected')}</option>
                {cases.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.case_number} — {c.petitioner_en} vs. {c.respondent_en}
                  </option>
                ))}
              </select>
            </div>

            {/* Verified Fehrist Form Controls */}
            {!activeCustomForm && selectedTemplateId === 'fehrist' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-[#141413]">
                    {isHi ? 'फेहरिस्त दस्तावेज़ तालिका' : 'Fehrist Document Entries'}
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      setFehristData((prev) => ({
                        ...prev,
                        rows: [
                          ...prev.rows,
                          {
                            id: Date.now(),
                            description: '',
                            docDate: '',
                            originalOrCopy: 'असल',
                            remarks: '',
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded border border-[#D1D1CA] bg-white px-2 py-1 text-[11px] font-medium text-[#222220] hover:border-[#141413]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{isHi ? 'पंक्ति जोड़ें' : 'Add Row'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <BilingualInput
                    label={isHi ? 'दावा रुपये (यदि दीवानी)' : 'Claim Amount (दावा रुपये)'}
                    value={fehristData.claimAmount}
                    onChange={(v) => setFehristData({ ...fehristData, claimAmount: v })}
                    defaultMode="hi"
                  />
                  <BilingualInput
                    label={isHi ? 'स्थान' : 'Place (स्थान)'}
                    value={fehristData.filingPlace}
                    onChange={(v) => setFehristData({ ...fehristData, filingPlace: v })}
                    defaultMode="hi"
                  />
                </div>

                <BilingualInput
                  label={isHi ? 'प्रस्तुति विवरण (इसमें मैं ... पुराने के लिए)' : 'Submission Clause (इसमें मैं ...)'}
                  value={fehristData.purposeClause}
                  onChange={(v) => setFehristData({ ...fehristData, purposeClause: v })}
                  defaultMode="hi"
                />

                <div className="space-y-2">
                  {fehristData.rows.map((row, idx) => (
                    <div
                      key={row.id}
                      className="space-y-2 rounded border border-[#E4E4DF] bg-[#F7F7F5] p-2.5"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#575752]">
                        <span>अ.क्र. {idx + 1}</span>
                        {fehristData.rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setFehristData((prev) => ({
                                ...prev,
                                rows: prev.rows.filter((r) => r.id !== row.id),
                              }))
                            }
                            className="text-[#991B1B] hover:underline"
                          >
                            {isHi ? 'हटाएँ' : 'Remove'}
                          </button>
                        )}
                      </div>
                      <BilingualInput
                        label={isHi ? 'दस्तावेज का वर्णन' : 'Document Description'}
                        value={row.description}
                        onChange={(v) =>
                          setFehristData((prev) => ({
                            ...prev,
                            rows: prev.rows.map((r) =>
                              r.id === row.id ? { ...r, description: v } : r,
                            ),
                          }))
                        }
                        defaultMode="hi"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={row.docDate}
                          onChange={(e) =>
                            setFehristData((prev) => ({
                              ...prev,
                              rows: prev.rows.map((r) =>
                                r.id === row.id ? { ...r, docDate: e.target.value } : r,
                              ),
                            }))
                          }
                          placeholder="मिति / तारीख"
                          className="rounded border border-[#D1D1CA] bg-white px-2 py-1 text-xs"
                        />
                        <select
                          value={row.originalOrCopy}
                          onChange={(e) =>
                            setFehristData((prev) => ({
                              ...prev,
                              rows: prev.rows.map((r) =>
                                r.id === row.id ? { ...r, originalOrCopy: e.target.value } : r,
                              ),
                            }))
                          }
                          className="rounded border border-[#D1D1CA] bg-white px-2 py-1 text-xs"
                        >
                          <option value="असल">असल (Original)</option>
                          <option value="नकल">नकल (Copy)</option>
                          <option value="प्रमाणित नकल">प्रमाणित नकल</option>
                        </select>
                        <input
                          type="text"
                          value={row.remarks}
                          onChange={(e) =>
                            setFehristData((prev) => ({
                              ...prev,
                              rows: prev.rows.map((r) =>
                                r.id === row.id ? { ...r, remarks: e.target.value } : r,
                              ),
                            }))
                          }
                          placeholder="टिप्पणी"
                          className="rounded border border-[#D1D1CA] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Verified Nakal Arji Form Controls */}
            {!activeCustomForm && selectedTemplateId === 'nakal_arji' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'नकल अर्जी विवरण (प्रतिलिपि विभाग)' : 'Nakal Arji Copying Details'}
                </h2>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <BilingualInput
                    label={isHi ? 'तहसील / जिला' : 'Tehsil / District (तहसील / जिला)'}
                    value={nakalData.tehsilDistrict}
                    onChange={(v) => setNakalData({ ...nakalData, tehsilDistrict: v })}
                    defaultMode="hi"
                  />
                  <BilingualInput
                    label={isHi ? 'न्यायाधीश का नाम' : 'Presiding Judge (न्यायाधीश का नाम)'}
                    value={nakalData.judgeName}
                    onChange={(v) => setNakalData({ ...nakalData, judgeName: v })}
                    defaultMode="hi"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="nakal-urgency" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'अर्जेन्ट / साधारण' : 'Urgency (अर्जेन्ट / साधारण)'}
                    </label>
                    <select
                      id="nakal-urgency"
                      value={nakalData.urgency}
                      onChange={(e) =>
                        setNakalData({
                          ...nakalData,
                          urgency: e.target.value === 'साधारण' ? 'साधारण' : 'अर्जेन्ट',
                        })
                      }
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="अर्जेन्ट">{isHi ? 'अर्जेन्ट (₹4 / पृष्ठ)' : 'Urgent (₹4 / page)'}</option>
                      <option value="साधारण">{isHi ? 'साधारण (₹2 / पृष्ठ)' : 'Ordinary (₹2 / page)'}</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="nakal-pages" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'कुल पृष्ठ संख्या' : 'Estimated Pages (पृष्ठ)'}
                    </label>
                    <input
                      id="nakal-pages"
                      type="number"
                      min={1}
                      max={500}
                      value={nakalData.totalPages}
                      onChange={(e) =>
                        setNakalData({
                          ...nakalData,
                          totalPages: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="nakal-nature" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'प्रकरण प्रकृति' : 'Case Nature (प्रकृति)'}
                    </label>
                    <select
                      id="nakal-nature"
                      value={nakalData.caseNature}
                      onChange={(e) =>
                        setNakalData({
                          ...nakalData,
                          caseNature:
                            e.target.value === 'सिविल (Civil)'
                              ? 'सिविल (Civil)'
                              : 'क्रिमिनल (Criminal)',
                        })
                      }
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="क्रिमिनल (Criminal)">{isHi ? 'क्रिमिनल (Criminal)' : 'Criminal (क्रिमिनल)'}</option>
                      <option value="सिविल (Civil)">{isHi ? 'सिविल (Civil)' : 'Civil (सिविल)'}</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="nakal-side" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'आवेदक पक्ष' : 'Applicant Side (पक्ष)'}
                    </label>
                    <select
                      id="nakal-side"
                      value={nakalData.applicantSide}
                      onChange={(e) =>
                        setNakalData({
                          ...nakalData,
                          applicantSide:
                            e.target.value === 'प्रतिवादी / अनावेदक'
                              ? 'प्रतिवादी / अनावेदक'
                              : 'वादी / आवेदन',
                        })
                      }
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="वादी / आवेदन">{isHi ? 'वादी / आवेदक' : 'Plaintiff / Applicant'}</option>
                      <option value="प्रतिवादी / अनावेदक">{isHi ? 'प्रतिवादी / अनावेदक' : 'Defendant / Respondent'}</option>
                    </select>
                  </div>
                </div>

                <BilingualInput
                  label={isHi ? 'प्रयोजन (Purpose)' : 'Purpose of Certified Copy'}
                  value={nakalData.purpose}
                  onChange={(v) => setNakalData({ ...nakalData, purpose: v })}
                  defaultMode="hi"
                />

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#3A3A36]">
                    {isHi ? 'वांछित प्रलेखों की सूची (1 से 5)' : 'Required Documents List (1 to 5)'}
                  </div>
                  {nakalData.wantedDocs.map((doc, idx) => (
                    <input
                      key={idx}
                      type="text"
                      value={doc}
                      onChange={(e) => {
                        const next = [...nakalData.wantedDocs] as NakalArjiExtraData['wantedDocs'];
                        next[idx] = e.target.value;
                        setNakalData({ ...nakalData, wantedDocs: next });
                      }}
                      placeholder={
                        isHi
                          ? `${idx + 1}. वांछित प्रलेख का विवरण (तिथि सहित)`
                          : `${idx + 1}. Document description with order/filing date`
                      }
                      className="lang-hi w-full rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs text-[#141413]"
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Verified Vakalatnama Controls */}
            {!activeCustomForm && selectedTemplateId === 'vakalatnama' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'वकालतनामा विवरण (म.प्र. जिला न्यायालय)' : 'Vakalatnama Details (MP District Court)'}
                </h2>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="vk-side" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'पक्षकार की हैसियत' : 'Representing Side'}
                    </label>
                    <select
                      id="vk-side"
                      value={mpExtra.clientSide}
                      onChange={(e) =>
                        setMpExtra({
                          ...mpExtra,
                          clientSide:
                            e.target.value === 'वादी / परिवादी / आवेदक'
                              ? 'वादी / परिवादी / आवेदक'
                              : 'प्रतिवादी / अभियुक्त / अनावेदक',
                        })
                      }
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="वादी / परिवादी / आवेदक">वादी / परिवादी / आवेदक</option>
                      <option value="प्रतिवादी / अभियुक्त / अनावेदक">प्रतिवादी / अभियुक्त / अनावेदक</option>
                    </select>
                  </div>
                  <BilingualInput
                    label={isHi ? 'निष्पादन स्थान' : 'Filing Place'}
                    value={mpExtra.filingPlace}
                    onChange={(v) => setMpExtra({ ...mpExtra, filingPlace: v })}
                    defaultMode="hi"
                  />
                </div>
              </div>
            )}

            {/* Verified Haziri Maafi Controls */}
            {!activeCustomForm && selectedTemplateId === 'haziri_maafi' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'हाजिरी माफी विवरण (धारा 355 BNSS / 317 CrPC)' : 'Haziri Maafi Details (Sec. 355 BNSS)'}
                </h2>
                <BilingualInput
                  label={isHi ? 'अनुपस्थिति का कारण' : 'Reason for Personal Absence'}
                  value={mpExtra.absenceReason}
                  onChange={(v) => setMpExtra({ ...mpExtra, absenceReason: v })}
                  defaultMode="hi"
                  multiline
                  rows={2}
                />
                <BilingualInput
                  label={isHi ? 'स्थान' : 'Filing Place'}
                  value={mpExtra.filingPlace}
                  onChange={(v) => setMpExtra({ ...mpExtra, filingPlace: v })}
                  defaultMode="hi"
                />
              </div>
            )}

            {/* Verified Adjournment Application Controls */}
            {!activeCustomForm && selectedTemplateId === 'adjournment' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'स्थगन आवेदन विवरण' : 'Adjournment Application Details'}
                </h2>
                <div className="flex flex-col gap-1">
                  <label htmlFor="adj-law" className="text-xs font-medium text-[#3A3A36]">
                    {isHi ? 'विधिक प्रावधान' : 'Applicable Provision'}
                  </label>
                  <select
                    id="adj-law"
                    value={mpExtra.adjournmentLaw}
                    onChange={(e) =>
                      setMpExtra({
                        ...mpExtra,
                        adjournmentLaw:
                          e.target.value.includes('346')
                            ? 'धारा 346 भारतीय नागरिक सुरक्षा संहिता, 2023 (BNSS)'
                            : 'आदेश 17 नियम 1 सहपठित धारा 151 व्य.प्र.सं., 1908 (CPC)',
                      })
                    }
                    className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="आदेश 17 नियम 1 सहपठित धारा 151 व्य.प्र.सं., 1908 (CPC)">
                      दीवानी: आदेश 17 नियम 1 व धारा 151 CPC
                    </option>
                    <option value="धारा 346 भारतीय नागरिक सुरक्षा संहिता, 2023 (BNSS)">
                      आपराधिक: धारा 346 BNSS, 2023
                    </option>
                  </select>
                </div>
                <BilingualInput
                  label={isHi ? 'स्थगन का कारण' : 'Grounds for Adjournment'}
                  value={mpExtra.adjournmentReason}
                  onChange={(v) => setMpExtra({ ...mpExtra, adjournmentReason: v })}
                  defaultMode="hi"
                  multiline
                  rows={2}
                />
              </div>
            )}

            {/* Verified Bail Application Controls */}
            {!activeCustomForm && selectedTemplateId === 'bail_application' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'जमानत आवेदन विवरण (BNSS 480 / 482 / 483)' : 'Bail Application Details (BNSS)'}
                </h2>
                <div className="flex flex-col gap-1">
                  <label htmlFor="bail-sec" className="text-xs font-medium text-[#3A3A36]">
                    {isHi ? 'जमानत धारा' : 'Bail Provision'}
                  </label>
                  <select
                    id="bail-sec"
                    value={mpExtra.bailSection}
                    onChange={(e) =>
                      setMpExtra({
                        ...mpExtra,
                        bailSection: e.target.value as MpCourtExtraFields['bailSection'],
                      })
                    }
                    className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="480 (मजिस्ट्रेट न्यायालय)">धारा 480 BNSS (मजिस्ट्रेट न्यायालय / पूर्व 437 CrPC)</option>
                    <option value="483 (सत्र न्यायालय)">धारा 483 BNSS (सत्र न्यायालय / पूर्व 439 CrPC)</option>
                    <option value="482 (अग्रिम जमानत)">धारा 482 BNSS (अग्रिम जमानत / पूर्व 438 CrPC)</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <BilingualInput
                    label={isHi ? 'थाना (Police Station)' : 'Police Station'}
                    value={mpExtra.policeStation}
                    onChange={(v) => setMpExtra({ ...mpExtra, policeStation: v })}
                    defaultMode="hi"
                  />
                  <BilingualInput
                    label={isHi ? 'अपराध क्रमांक (Crime / FIR No.)' : 'Crime / FIR No.'}
                    value={mpExtra.crimeNo}
                    onChange={(v) => setMpExtra({ ...mpExtra, crimeNo: v })}
                    placeholder="e.g. 214/2026"
                    defaultMode="en"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="bail-arrest" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'गिरफ्तारी दिनांक' : 'Date of Arrest'}
                    </label>
                    <input
                      id="bail-arrest"
                      type="date"
                      value={mpExtra.arrestDate}
                      onChange={(e) => setMpExtra({ ...mpExtra, arrestDate: e.target.value })}
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict"
                    />
                  </div>
                  <BilingualInput
                    label={isHi ? 'जेल का नाम' : 'Jail / Custody'}
                    value={mpExtra.jailName}
                    onChange={(v) => setMpExtra({ ...mpExtra, jailName: v })}
                    defaultMode="hi"
                  />
                </div>
              </div>
            )}

            {/* Verified Section 63(4)(c) BSA Electronic Evidence Certificate Controls */}
            {!activeCustomForm && selectedTemplateId === 'sec_63_bsa' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'धारा 63(4)(c) BSA अनुसूची प्रमाण-पत्र विवरण' : 'Sec. 63(4)(c) BSA Schedule Certificate'}
                </h2>
                <BilingualInput
                  label={isHi ? 'इलेक्ट्रॉनिक उपकरण (मोबाइल / कंप्यूटर / IMEI)' : 'Device Details (Make, Model, IMEI)'}
                  value={mpExtra.deviceDescription}
                  onChange={(v) => setMpExtra({ ...mpExtra, deviceDescription: v })}
                  defaultMode="en"
                />
                <BilingualInput
                  label={isHi ? 'इलेक्ट्रॉनिक अभिलेख का विवरण' : 'Electronic Record Description'}
                  value={mpExtra.recordDescription}
                  onChange={(v) => setMpExtra({ ...mpExtra, recordDescription: v })}
                  defaultMode="hi"
                />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="bsa-hash" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'SHA-256 हैश वैल्यू (अनिवार्य — BSA 2023)' : 'SHA-256 Hash Value (BSA 2023)'}
                    </label>
                    <button
                      type="button"
                      disabled={hashingFile}
                      onClick={() => hashFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded border border-[#222220] bg-white px-2 py-0.5 text-[11px] font-medium text-[#222220] hover:bg-[#222220] hover:text-white"
                    >
                      {hashingFile ? 'Hashing...' : isHi ? 'फ़ाइल से SHA-256 निकालें' : 'Compute from File'}
                    </button>
                    <input
                      ref={hashFileInputRef}
                      type="file"
                      onChange={handleComputeLocalSha256}
                      className="hidden"
                      aria-label="Compute SHA-256 hash from local evidence file"
                    />
                  </div>
                  <input
                    id="bsa-hash"
                    type="text"
                    value={mpExtra.sha256Hash}
                    onChange={(e) => setMpExtra({ ...mpExtra, sha256Hash: e.target.value })}
                    placeholder="Select evidence file above or paste 64-char SHA-256 digest"
                    className="w-full rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-[11px] text-[#141413] tabular-nums-strict"
                  />
                </div>
                <BilingualInput
                  label={isHi ? 'शपथकर्ता / प्रमाणकर्ता का नाम (Part A)' : 'Deponent Name (Part A)'}
                  value={mpExtra.deponentName}
                  onChange={(v) => setMpExtra({ ...mpExtra, deponentName: v })}
                  defaultMode={previewLang}
                />
                <BilingualInput
                  label={isHi ? 'विशेषज्ञ / तकनीकी अधिकारी (Part B — वैकल्पिक)' : 'Expert / Technical Witness (Part B — optional)'}
                  value={mpExtra.expertName}
                  onChange={(v) => setMpExtra({ ...mpExtra, expertName: v })}
                  defaultMode={previewLang}
                />
              </div>
            )}

            {!activeCustomForm && selectedTemplateId === 'ni_138_notice' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'धारा 138 NI Act चेक विवरण' : 'Sec. 138 NI Act Cheque Details'}
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={mpExtra.chequeNo}
                    onChange={(e) => setMpExtra({ ...mpExtra, chequeNo: e.target.value })}
                    placeholder={isHi ? 'चेक क्रमांक' : 'Cheque No.'}
                    className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict"
                  />
                  <input
                    type="text"
                    value={mpExtra.chequeAmount}
                    onChange={(e) => setMpExtra({ ...mpExtra, chequeAmount: e.target.value })}
                    placeholder={isHi ? 'राशि (₹)' : 'Amount (₹)'}
                    className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict"
                  />
                  <input
                    type="date"
                    value={mpExtra.chequeDate}
                    onChange={(e) => setMpExtra({ ...mpExtra, chequeDate: e.target.value })}
                    aria-label="Cheque date"
                    className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict"
                  />
                  <input
                    type="date"
                    value={mpExtra.returnMemoDate}
                    onChange={(e) => setMpExtra({ ...mpExtra, returnMemoDate: e.target.value })}
                    aria-label="Return memo date"
                    className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict"
                  />
                </div>
                <BilingualInput
                  label={isHi ? 'बैंक का नाम' : 'Drawee Bank Name'}
                  value={mpExtra.chequeBank}
                  onChange={(v) => setMpExtra({ ...mpExtra, chequeBank: v })}
                  defaultMode="hi"
                />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <BilingualInput
                    label={isHi ? 'अनादरण कारण' : 'Dishonour Reason'}
                    value={mpExtra.dishonourReason}
                    onChange={(v) => setMpExtra({ ...mpExtra, dishonourReason: v })}
                    defaultMode="hi"
                  />
                  <div className="flex flex-col gap-1">
                    <label htmlFor="ni-dispatch" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'प्रेषण माध्यम' : 'Dispatch Mode'}
                    </label>
                    <select
                      id="ni-dispatch"
                      value={mpExtra.dispatchMode}
                      onChange={(e) =>
                        setMpExtra({
                          ...mpExtra,
                          dispatchMode: e.target.value as MpCourtExtraFields['dispatchMode'],
                        })
                      }
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="पंजीकृत डाक ए.डी. (Regd. AD)">{isHi ? 'पंजीकृत डाक ए.डी. (Regd. AD)' : 'Regd. AD Post'}</option>
                      <option value="स्पीड पोस्ट (Speed Post)">{isHi ? 'स्पीड पोस्ट (Speed Post)' : 'Speed Post'}</option>
                    </select>
                  </div>
                </div>
                <BilingualInput
                  label={isHi ? 'विरोधी पक्ष / नोटिस प्राप्तकर्ता का पता' : 'Noticee Full Address'}
                  value={mpExtra.noticeeAddress}
                  onChange={(v) => setMpExtra({ ...mpExtra, noticeeAddress: v })}
                  defaultMode="hi"
                />
              </div>
            )}

            {!activeCustomForm && selectedTemplateId === 'maintenance_144' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'धारा 144 BNSS भरण-पोषण विवरण' : 'Sec. 144 BNSS Maintenance Details'}
                </h2>
                <BilingualInput
                  label={isHi ? 'मासिक मांग राशि (₹)' : 'Monthly Maintenance Claimed (₹)'}
                  value={mpExtra.monthlyMaintenance}
                  onChange={(v) => setMpExtra({ ...mpExtra, monthlyMaintenance: v })}
                  defaultMode="en"
                />
                <BilingualInput
                  label={isHi ? 'आश्रितों का विवरण' : 'Dependents Detail'}
                  value={mpExtra.dependentsDetail}
                  onChange={(v) => setMpExtra({ ...mpExtra, dependentsDetail: v })}
                  defaultMode="hi"
                />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="mnt-marriage" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'विवाह दिनांक' : 'Marriage Date'}
                    </label>
                    <input
                      id="mnt-marriage"
                      type="date"
                      value={mpExtra.marriageDate}
                      onChange={(e) => setMpExtra({ ...mpExtra, marriageDate: e.target.value })}
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="mnt-sep" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'पृथक् रहने की दिनांक' : 'Separation Date'}
                    </label>
                    <input
                      id="mnt-sep"
                      type="date"
                      value={mpExtra.separationDate}
                      onChange={(e) => setMpExtra({ ...mpExtra, separationDate: e.target.value })}
                      className="rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict"
                    />
                  </div>
                </div>
                <BilingualInput
                  label={isHi ? 'प्रतिवादी की अनुमानित मासिक आय (₹)' : 'Respondent Estimated Monthly Income (₹)'}
                  value={mpExtra.respondentIncome}
                  onChange={(v) => setMpExtra({ ...mpExtra, respondentIncome: v })}
                  defaultMode="en"
                />
              </div>
            )}

            {!activeCustomForm && selectedTemplateId === 'razinama' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'राजीनामा की शर्तें' : 'Compromise Terms'}
                </h2>
                <BilingualInput
                  label={isHi ? 'समझौता विवरण' : 'Terms of Compromise'}
                  value={mpExtra.compromiseTerms}
                  onChange={(v) => setMpExtra({ ...mpExtra, compromiseTerms: v })}
                  defaultMode="hi"
                  multiline
                  rows={3}
                />
              </div>
            )}

            {!activeCustomForm && selectedTemplateId === 'talwana_memo' && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#141413]">
                  {isHi ? 'तलवाना / प्रोसेस फीस विवरण' : 'Talwana / Process Fee Details'}
                </h2>
                <BilingualInput
                  label={isHi ? 'प्राप्तकर्ता / गवाह विवरण' : 'Recipients / Witnesses'}
                  value={mpExtra.talwanaRecipients}
                  onChange={(v) => setMpExtra({ ...mpExtra, talwanaRecipients: v })}
                  defaultMode="hi"
                />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={mpExtra.processFeeAmount}
                    onChange={(e) => setMpExtra({ ...mpExtra, processFeeAmount: e.target.value })}
                    placeholder={isHi ? 'प्रोसेस फीस राशि (₹)' : 'Process fee stamp (₹)'}
                    className="w-full rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs tabular-nums-strict"
                  />
                  <select
                    value={mpExtra.serviceMode}
                    onChange={(e) =>
                      setMpExtra({
                        ...mpExtra,
                        serviceMode: e.target.value as MpCourtExtraFields['serviceMode'],
                      })
                    }
                    aria-label={isHi ? 'तामीली माध्यम' : 'Service mode'}
                    className="w-full rounded border border-[#D1D1CA] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="साधारण समन">{isHi ? 'साधारण समन' : 'Ordinary Summons'}</option>
                    <option value="पंजीकृत डाक ए.डी.">{isHi ? 'पंजीकृत डाक ए.डी.' : 'Regd. AD Post'}</option>
                    <option value="दस्ती तामीली">{isHi ? 'दस्ती तामीली' : 'Dasti Service'}</option>
                  </select>
                </div>
              </div>
            )}

            {/* Extra Form-Specific Fields (for custom scanned forms) */}
            {activeCustomForm && activeCustomForm.extraFields.length > 0 && (
              <div className="space-y-3 border-t border-[#E4E4DF] pt-4">
                <h2 className="text-xs font-semibold text-[#575752]">
                  {isHi ? 'फ़ॉर्म-विशिष्ट अतिरिक्त फ़ील्ड' : 'Form-Specific Fields'}
                </h2>
                {activeCustomForm.extraFields.map((ef) => (
                  <BilingualInput
                    key={ef.key}
                    label={ef.label}
                    value={customFieldValues[ef.key] ?? ef.defaultValue}
                    onChange={(v) =>
                      setCustomFieldValues((prev) => ({ ...prev, [ef.key]: v }))
                    }
                    defaultMode={previewLang}
                  />
                ))}
              </div>
            )}

            {/* Editable Template Body (when viewing a custom form type) */}
            {activeCustomForm && (
              <div className="space-y-2 border-t border-[#E4E4DF] pt-4">
                <BilingualInput
                  label={
                    isHi
                      ? 'प्रारूप मुख्य पाठ (डेटाबेस फ़ील्ड स्वतः भरे जाते हैं)'
                      : 'Synthesized Form Body (auto-filled from selected case)'
                  }
                  value={activeCustomForm.bodyTemplate}
                  onChange={handleUpdateCustomBody}
                  defaultMode={previewLang}
                  multiline
                  rows={5}
                />
              </div>
            )}

            <div className="space-y-3.5 border-t border-[#E4E4DF] pt-4">
              <h2 className="text-xs font-semibold text-[#575752]">{t('studio.overrideFields')}</h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="fs-case-no" className="text-xs font-medium text-[#3A3A36]">
                    Case No. / प्रकरण क्र.
                  </label>
                  <input
                    id="fs-case-no"
                    type="text"
                    value={fields.caseNumber}
                    onChange={(e) => setFields({ ...fields, caseNumber: e.target.value })}
                    className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="fs-date" className="text-xs font-medium text-[#3A3A36]">
                    Date / दिनांक
                  </label>
                  <input
                    id="fs-date"
                    type="date"
                    value={fields.hearingDate}
                    onChange={(e) => setFields({ ...fields, hearingDate: e.target.value })}
                    className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors"
                  />
                </div>
              </div>

              <BilingualInput
                label="Court Name (English)"
                value={fields.courtNameEn}
                onChange={(v) => setFields({ ...fields, courtNameEn: v })}
                defaultMode="en"
              />
              <BilingualInput
                label="न्यायालय का नाम (हिन्दी)"
                value={fields.courtNameHi}
                onChange={(v) => setFields({ ...fields, courtNameHi: v })}
                defaultMode="hi"
              />

              <BilingualInput
                label="Petitioner (English)"
                value={fields.petitionerEn}
                onChange={(v) => setFields({ ...fields, petitionerEn: v })}
                defaultMode="en"
              />
              <BilingualInput
                label="वादी / परिवादी (हिन्दी)"
                value={fields.petitionerHi}
                onChange={(v) => setFields({ ...fields, petitionerHi: v })}
                defaultMode="hi"
              />

              <BilingualInput
                label="Respondent (English)"
                value={fields.respondentEn}
                onChange={(v) => setFields({ ...fields, respondentEn: v })}
                defaultMode="en"
              />
              <BilingualInput
                label="प्रतिवादी / अभियुक्त (हिन्दी)"
                value={fields.respondentHi}
                onChange={(v) => setFields({ ...fields, respondentHi: v })}
                defaultMode="hi"
              />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="fs-act" className="text-xs font-medium text-[#3A3A36]">
                  Act / Sections (धाराएँ)
                </label>
                <input
                  id="fs-act"
                  type="text"
                  value={fields.actSection}
                  onChange={(e) => setFields({ ...fields, actSection: e.target.value })}
                  className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors"
                />
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT PANEL (60%): Sticky Frosted Glass Action Bar + Desk-Mat + Legal/A4 Paper Preview */}
        <div
          className={`print-reset-wrapper xl:col-span-6 xl:sticky xl:top-16 xl:self-start ${
            mobilePane === 'preview' ? 'block' : 'hidden xl:block'
          }`}
        >
          <div className="no-print vd-glass mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#141413]">{activeTitleEn}</span>
              <span className="rounded bg-[#F2F2EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#575752] tabular-nums-strict">
                {activeShortCode}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeCustomForm || selectedTemplateId === 'sec_63_bsa' ? (
                <div
                  key={previewLang}
                  className="vd-squash-pop inline-flex rounded border border-[#D1D1CA] bg-[#F7F7F5] p-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    data-no-magnet="true"
                    onClick={() => setPreviewLang('hi')}
                    className={`rounded-[3px] px-2 py-0.5 font-medium transition-colors ${
                      previewLang === 'hi'
                        ? 'bg-white text-[#141413] shadow-xs'
                        : 'text-[#6E6E68] hover:text-[#141413]'
                    }`}
                  >
                    हिन्दी
                  </button>
                  <button
                    type="button"
                    data-no-magnet="true"
                    onClick={() => setPreviewLang('en')}
                    className={`rounded-[3px] px-2 py-0.5 font-medium transition-colors ${
                      previewLang === 'en'
                        ? 'bg-white text-[#141413] shadow-xs'
                        : 'text-[#6E6E68] hover:text-[#141413]'
                    }`}
                  >
                    EN
                  </button>
                </div>
              ) : (
                <span className="rounded border border-[#E4E4DF] bg-[#F7F7F5] px-2 py-0.5 text-[10.5px] font-medium text-[#575752]">
                  {isHi ? 'म.प्र. कोर्ट हिंदी प्रारूप' : 'MP Court Hindi Format'}
                </span>
              )}

              <button
                type="button"
                onClick={onPrintPlaceholder}
                className="inline-flex h-8 items-center gap-1.5 rounded border border-[#D1D1CA] bg-white px-2.5 text-xs font-medium text-[#141413] hover:border-[#141413] hover:bg-[#F7F7F5] transition-colors"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>
                  {paperSize === 'legal'
                    ? isHi
                      ? 'प्रिंट (Legal)'
                      : 'Print (Legal)'
                    : isHi
                      ? 'प्रिंट (A4)'
                      : 'Print (A4)'}
                </span>
              </button>
              <button
                type="button"
                disabled={exportingDocx}
                onClick={handleExportDocx}
                className={`inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium text-white transition-colors disabled:opacity-60 ${
                  exportTicked ? 'bg-[#166534]' : 'bg-[#222220] hover:bg-[#141413]'
                }`}
              >
                {exportingDocx ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{isHi ? 'बन रहा है...' : 'Generating...'}</span>
                  </>
                ) : exportTicked ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>{isHi ? 'डाउनलोड हुआ' : 'Downloaded'}</span>
                  </>
                ) : (
                  <>
                    <FileDown className="h-3.5 w-3.5" />
                    <span>{t('studio.exportDocxBtn')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div
            ref={paperStageRef}
            className="vd-paper-stage print-reset-wrapper overflow-hidden rounded-md border border-[#D1D1CA] bg-[#F2F2EE] p-2.5 sm:p-6 md:p-9"
          >
            <div
              className="print-reset-wrapper mx-auto"
              style={
                mobileSheetScale < 1 && scaledWrapperHeight
                  ? { height: `${scaledWrapperHeight}px`, width: `${Math.floor(580 * mobileSheetScale)}px` }
                  : undefined
              }
            >
              <div
                ref={paperSheetRef}
                style={
                  mobileSheetScale < 1
                    ? {
                        width: '580px',
                        transform: `scale(${mobileSheetScale})`,
                        transformOrigin: 'top left',
                      }
                    : undefined
                }
                className={`print-legal-sheet relative mx-auto flex w-full max-w-[680px] flex-col rounded-[1px] border border-[#D1D1CA] bg-white shadow-[0_1px_2px_rgba(20,20,19,0.06),0_14px_34px_-10px_rgba(20,20,19,0.14)] transition-colors duration-200 ${
                  paperSize === 'legal' ? 'min-h-[960px]' : 'min-h-[820px]'
                }`}
              >
              {includeBindingMargin && (
                <div
                  aria-hidden="true"
                  className="no-print pointer-events-none absolute inset-y-0 left-0 flex w-[17.65%] items-start justify-center border-r border-[#991B1B]/35 bg-white pt-4 shadow-[inset_-3px_0_0_#FFFFFF,inset_-4px_0_0_rgba(153,27,27,0.20)]"
                >
                  <span className="select-none text-[9px] font-medium uppercase tracking-[0.14em] text-[#991B1B]/60 tabular-nums-strict">
                    1.5&quot; BINDING
                  </span>
                </div>
              )}

              <div
                className={`print-legal-content relative flex flex-1 flex-col justify-between py-[5%] pr-[6%] text-[#141413] transition-[padding] duration-200 ${
                  includeBindingMargin ? 'pl-[20%]' : 'pl-[7%]'
                }`}
              >
                {!activeCustomForm && selectedTemplateId === 'fehrist' ? (
                  <FehristVerifiedForm
                    fields={fields}
                    extra={fehristData}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'nakal_arji' ? (
                  <NakalArjiVerifiedForm
                    fields={fields}
                    extra={nakalData}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'vakalatnama' ? (
                  <VakalatnamaVerifiedForm
                    fields={fields}
                    extra={mpExtra}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'haziri_maafi' ? (
                  <HaziriMaafiVerifiedForm
                    fields={fields}
                    extra={mpExtra}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'adjournment' ? (
                  <AdjournmentVerifiedForm
                    fields={fields}
                    extra={mpExtra}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'bail_application' ? (
                  <BailApplicationVerifiedForm
                    fields={fields}
                    extra={mpExtra}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'sec_63_bsa' ? (
                  <Section63BsaVerifiedForm
                    fields={fields}
                    extra={mpExtra}
                    includeAdvocateFooter={includeAdvocateFooter}
                    previewLang={previewLang}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'ni_138_notice' ? (
                  <Ni138NoticeVerifiedForm
                    fields={fields}
                    extra={mpExtra}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'maintenance_144' ? (
                  <Maintenance144VerifiedForm
                    fields={fields}
                    extra={mpExtra}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'razinama' ? (
                  <RazinamaVerifiedForm
                    fields={fields}
                    extra={mpExtra}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : !activeCustomForm && selectedTemplateId === 'talwana_memo' ? (
                  <TalwanaMemoVerifiedForm
                    fields={fields}
                    extra={mpExtra}
                    includeAdvocateFooter={includeAdvocateFooter}
                  />
                ) : (
                  <>
                    <div className={`space-y-4 ${previewLang === 'hi' ? 'lang-hi' : ''}`}>
                      <div className="border-b border-[#141413] pb-3 text-center">
                        <div className="text-[11px] font-semibold tracking-wider text-[#575752]">
                          {previewLang === 'hi'
                            ? 'समक्ष माननीय न्यायालय'
                            : 'IN THE HONOURABLE COURT OF'}
                        </div>
                        <div className="mt-1 text-base font-bold text-[#141413]">
                          {previewLang === 'hi'
                            ? fields.courtNameHi || fields.courtNameEn || 'न्यायालय का नाम'
                            : fields.courtNameEn || fields.courtNameHi || 'NAME OF THE COURT'}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-medium text-[#3A3A36]">
                          <span>
                            {previewLang === 'hi' ? 'प्रकरण क्र.: ' : 'Case No.: '}
                            <strong className="font-sans font-semibold tabular-nums-strict">
                              {fields.caseNumber || '___ / 2026'}
                            </strong>
                          </span>
                          {fields.actSection && (
                            <span>
                              {previewLang === 'hi' ? 'धारा: ' : 'U/s: '}
                              <strong className="font-sans font-semibold tabular-nums-strict">
                                {fields.actSection}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold">
                            {previewLang === 'hi'
                              ? fields.petitionerHi || fields.petitionerEn || 'वादी / परिवादी का नाम'
                              : fields.petitionerEn || fields.petitionerHi || 'Petitioner / Complainant'}
                          </span>
                          <span className="shrink-0 text-[#575752]">
                            ... {previewLang === 'hi' ? 'वादी / परिवादी' : 'Petitioner'}
                          </span>
                        </div>
                        <div className="text-center text-[11px] font-semibold tracking-widest text-[#6E6E68]">
                          {previewLang === 'hi' ? 'बनाम' : 'VERSUS'}
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold">
                            {previewLang === 'hi'
                              ? fields.respondentHi || fields.respondentEn || 'प्रतिवादी / अभियुक्त का नाम'
                              : fields.respondentEn || fields.respondentHi || 'Respondent / Accused'}
                          </span>
                          <span className="shrink-0 text-[#575752]">
                            ... {previewLang === 'hi' ? 'प्रतिवादी / अभियुक्त' : 'Respondent'}
                          </span>
                        </div>
                      </div>

                      <div className="border-y-2 border-double border-[#141413] bg-white py-2 text-center tracking-[0.14em]">
                        <div className="text-sm font-bold text-[#141413]">
                          {previewLang === 'hi' ? activeTitleHi : activeTitleEn.toUpperCase()}
                        </div>
                        <div className="mt-0.5 text-[11px] tracking-normal text-[#575752]">
                          {activeCategory}
                        </div>
                      </div>

                      {activeCustomForm ? (
                        <div className="whitespace-pre-wrap pt-1 text-xs leading-[1.75] text-[#141413]">
                          {resolvedCustomBody}
                        </div>
                      ) : (
                        <div className="border border-[#E4E4DF] bg-white px-5 py-5 text-left">
                          <div className="flex items-center justify-between gap-2 border-b border-[#F2F2EE] pb-2">
                            <span className="text-[11px] font-semibold tracking-wide text-[#141413]">
                              Template Body Slot — Ready for Verified Format
                            </span>
                            <span className="font-sans text-[10px] font-medium text-[#6E6E68] tabular-nums-strict">
                              {activeShortCode}
                            </span>
                          </div>
                          <p className="mt-2.5 text-xs leading-relaxed text-[#575752]">
                            {previewLang === 'hi'
                              ? activeBuiltInTemplate!.bodySlotNoteHi
                              : activeBuiltInTemplate!.bodySlotNoteEn}
                          </p>
                        </div>
                      )}
                    </div>

                    {includeAdvocateFooter && (
                      <div className="mt-6 flex items-end justify-between gap-4 border-t border-[#D1D1CA] pt-3 text-xs">
                        <div>
                          <div className="text-[11px] text-[#6E6E68] tabular-nums-strict">
                            {previewLang === 'hi' ? 'दिनांक' : 'Date'}:{' '}
                            <strong className="text-[#141413]">
                              {formatHearingDate(fields.hearingDate, previewLang)}
                            </strong>
                          </div>
                        </div>

                        <div className={`text-right ${previewLang === 'hi' ? 'lang-hi' : ''}`}>
                          <div className="font-semibold text-[#141413]">
                            {previewLang === 'hi'
                              ? fields.advocateNameHi || fields.advocateNameEn
                              : fields.advocateNameEn || fields.advocateNameHi}
                          </div>
                          <div className="text-[11px] text-[#575752] tabular-nums-strict">
                            {previewLang === 'hi' ? 'पंजीयन क्र.: ' : 'Bar Enrollment: '}
                            {fields.barCouncilNo}
                          </div>
                          <div className="max-w-[260px] text-[10px] text-[#6E6E68]">
                            {previewLang === 'hi'
                              ? fields.chamberAddressHi || fields.chamberAddressEn
                              : fields.chamberAddressEn || fields.chamberAddressHi}
                          </div>
                          <div className="text-[10px] text-[#6E6E68] tabular-nums-strict">
                            {fields.advocatePhone}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
            </div>
          </div>

          {activeBuiltInTemplate && (
            <div className="no-print mt-3 flex items-start gap-2.5 rounded-md border border-[#E4E4DF] bg-white px-3.5 py-2.5 text-xs text-[#575752]">
              <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#166534]" />
              <span className={previewLang === 'hi' ? 'lang-hi' : ''}>
                {previewLang === 'hi'
                  ? activeBuiltInTemplate.requiredAttachmentsHintHi
                  : activeBuiltInTemplate.requiredAttachmentsHintEn}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Native <dialog>: Ask Form Name + Auto-Inserted Database Fields Wizard */}
      <dialog
        ref={newFormDialogRef}
        aria-labelledby="new-form-type-heading"
        onCancel={closeNewFormModal}
        className="m-auto w-[calc(100vw-1.25rem)] max-w-2xl rounded-lg border border-[#E4E4DF] bg-white p-0 text-[#141413] shadow-[0_24px_48px_rgba(20,20,19,0.16)]"
      >
        <form onSubmit={handleSaveNewFormType} className="flex max-h-[88dvh] flex-col">
          <div className="flex items-start justify-between border-b border-[#E4E4DF] px-6 py-4">
            <div>
              <h2 id="new-form-type-heading" className="text-base font-semibold text-[#141413]">
                {isHi ? 'नया कोर्ट फ़ॉर्म प्रकार जोड़ें' : 'Add as New Court Form Type'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6E6E68]">
                {isHi
                  ? 'इस फ़ॉर्म का नाम दर्ज करें — सभी केस डायरी एवं अधिवक्ता फ़ील्ड स्वतः जुड़ गए हैं।'
                  : 'Name this form type — Case Diary and Advocate Profile database fields are automatically inserted.'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeNewFormModal}
              aria-label="Close modal"
              className="rounded p-1.5 text-[#6E6E68] hover:bg-[#F2F2EE]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {/* Scanned Photo Preview + Local OCR Progress */}
            <div className="flex items-center gap-4 rounded-md border border-[#E4E4DF] bg-[#F7F7F5] p-3.5">
              {scannedThumbUrl && (
                <img
                  src={scannedThumbUrl}
                  alt="Uploaded court form scan"
                  className="h-16 w-12 shrink-0 rounded-[3px] border border-[#D1D1CA] object-cover"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                {synthesizing ? (
                  <>
                    <div className="flex items-center justify-between text-xs font-medium text-[#141413]">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#222220]" />
                        {synthStage}
                      </span>
                      <span className="tabular-nums-strict">{synthProgress}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E4E4DF]">
                      <div
                        className="h-full bg-[#222220] transition-[width] duration-200"
                        style={{ width: `${synthProgress}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-2 text-xs font-medium text-[#166534]">
                    <Check className="h-4 w-4 shrink-0" />
                    <span>
                      {isHi
                        ? 'फ़ॉर्म का विश्लेषण पूर्ण — डेटाबेस फ़ील्ड स्वतः मैप हो चुके हैं।'
                        : 'Form analyzed locally — database fields automatically inserted and ready to auto-fill.'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {!synthesizing && pendingDraft && (
              <>
                {/* Step 1: Ask the lawyer for the Form Name */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="new-form-name-en" className="text-xs font-semibold text-[#141413]">
                      {isHi ? 'फ़ॉर्म का नाम (English)' : 'What is the Form Name? (English)'}{' '}
                      <span className="text-[#991B1B]">*</span>
                    </label>
                    <input
                      id="new-form-name-en"
                      type="text"
                      required
                      autoFocus
                      value={newFormNameEn}
                      onChange={(e) => setNewFormNameEn(e.target.value)}
                      placeholder="e.g. Bail Application, Surety Bond, Compromise Deed"
                      className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10"
                    />
                  </div>

                  <BilingualInput
                    label={isHi ? 'फ़ॉर्म का नाम (हिन्दी)' : 'Form Name (Hindi — Optional)'}
                    value={newFormNameHi}
                    onChange={setNewFormNameHi}
                    placeholder="jamanat prarthana patra"
                    defaultMode="hi"
                  />
                </div>

                {/* Step 2: Show Auto-Inserted Database Fields */}
                <div className="space-y-2 rounded-md border border-[#E4E4DF] bg-[#F7F7F5] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141413]">
                    <Database className="h-3.5 w-3.5 text-[#166534]" />
                    <span>
                      {isHi
                        ? 'स्वतः जोड़े गए डेटाबेस फ़ील्ड (प्रकरण चुनते ही भरेंगे)'
                        : 'Auto-Linked Database Fields (populate automatically on case selection)'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_DATABASE_FIELD_TOKENS.map((meta) => {
                      const included = newFormBody.includes(meta.token);
                      return (
                        <button
                          key={meta.token}
                          type="button"
                          onClick={() => handleInsertDatabaseToken(meta.token)}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                            included
                              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                              : 'border-[#D1D1CA] bg-white text-[#575752] hover:border-[#222220] hover:text-[#141413]'
                          }`}
                          title={`Click to insert ${meta.token}`}
                        >
                          {included ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Plus className="h-3 w-3" />
                          )}
                          <span>{isHi ? meta.labelHi : meta.labelEn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 3: Synthesized Body Preview (Editable) */}
                <BilingualInput
                  label={
                    isHi
                      ? 'संश्लेषित फ़ॉर्म संरचना (आवश्यकतानुसार संपादित करें)'
                      : 'Synthesized Form Body (auto-mapped fields ready)'
                  }
                  value={newFormBody}
                  onChange={setNewFormBody}
                  defaultMode={previewLang}
                  multiline
                  rows={7}
                />
              </>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E4E4DF] bg-[#F7F7F5] px-6 py-3.5">
            <button
              type="button"
              onClick={closeNewFormModal}
              className="h-9 rounded border border-[#D1D1CA] bg-white px-4 text-xs font-medium text-[#575752] hover:text-[#141413]"
            >
              {t('diary.cancel')}
            </button>
            <button
              type="submit"
              disabled={synthesizing || !pendingDraft || !newFormNameEn.trim()}
              className="h-9 rounded bg-[#222220] px-4 text-xs font-medium text-white hover:bg-[#141413] disabled:opacity-50"
            >
              {isHi ? 'नया फ़ॉर्म प्रकार सहेजें' : 'Add as New Form Type'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
};
