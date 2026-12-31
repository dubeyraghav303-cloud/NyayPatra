import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, Save, ChevronDown, ChevronUp, Zap } from 'lucide-react';
import type { CaseRecord, CaseStatus, ConflictMatch, NavSection, NewCaseInput } from '../types/models';
import { createCase, findConflictMatches, updateCase } from '../db/db';
import { useI18n } from '../i18n/I18nContext';
import { BilingualInput } from '../components/BilingualInput';
import { getTodayIso } from '../utils/whatsapp';

interface AddCasePageProps {
  editingCase: CaseRecord | null;
  onCancel: () => void;
  onSaved: (saved?: CaseRecord) => Promise<void>;
  onTriggerFly: (sourceEl: HTMLElement | null, target: NavSection, label: string) => void;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

export const AddCasePage: React.FC<AddCasePageProps> = ({
  editingCase,
  onCancel,
  onSaved,
  onTriggerFly,
  notify,
}) => {
  const { lang, t } = useI18n();
  const isHi = lang === 'hi';
  const saveBtnRef = useRef<HTMLButtonElement>(null);

  // Corridor Quick-Register mode (4 core fields) for standing outside courtrooms on mobile
  const [quickMode, setQuickMode] = useState<boolean>(!editingCase);
  const [showMoreDetails, setShowMoreDetails] = useState<boolean>(Boolean(editingCase));

  const [formState, setFormState] = useState<NewCaseInput>(() =>
    editingCase
      ? {
          case_number: editingCase.case_number,
          court_name_en: editingCase.court_name_en,
          court_name_hi: editingCase.court_name_hi,
          petitioner_en: editingCase.petitioner_en,
          petitioner_hi: editingCase.petitioner_hi,
          respondent_en: editingCase.respondent_en,
          respondent_hi: editingCase.respondent_hi,
          act_section: editingCase.act_section,
          case_stage: editingCase.case_stage,
          next_hearing_date: editingCase.next_hearing_date,
          previous_hearing_date: editingCase.previous_hearing_date,
          client_phone: editingCase.client_phone,
          notes: editingCase.notes,
          status: editingCase.status,
          item_number: editingCase.item_number ?? '',
          opposing_counsel_name: editingCase.opposing_counsel_name ?? '',
          opposing_counsel_phone: editingCase.opposing_counsel_phone ?? '',
          representing_side: editingCase.representing_side ?? 'petitioner',
          cnr_number: editingCase.cnr_number ?? '',
          assigned_junior: editingCase.assigned_junior ?? '',
          fir_number: editingCase.fir_number ?? '',
          police_station: editingCase.police_station ?? '',
        }
      : {
          case_number: '',
          court_name_en: '',
          court_name_hi: '',
          petitioner_en: '',
          petitioner_hi: '',
          respondent_en: '',
          respondent_hi: '',
          act_section: '',
          case_stage: '',
          next_hearing_date: getTodayIso(),
          previous_hearing_date: '',
          client_phone: '',
          notes: '',
          status: 'active',
          item_number: '',
          opposing_counsel_name: '',
          opposing_counsel_phone: '',
          representing_side: 'petitioner',
          cnr_number: '',
          assigned_junior: '',
          fir_number: '',
          police_station: '',
        },
  );

  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);
  const [conflicts, setConflicts] = useState<ConflictMatch[]>([]);

  // Live deterministic Conflict-of-Interest Check
  useEffect(() => {
    const names = [
      formState.petitioner_en,
      formState.petitioner_hi,
      formState.respondent_en,
      formState.respondent_hi,
    ].filter((s) => s.trim().length >= 3);

    if (names.length === 0) {
      setConflicts([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      const foundMap = new Map<number, ConflictMatch>();
      for (const name of names) {
        const hits = await findConflictMatches(name, editingCase?.id);
        for (const h of hits) {
          if (!foundMap.has(h.case_id)) foundMap.set(h.case_id, h);
        }
      }
      setConflicts(Array.from(foundMap.values()));
    }, 250);

    return () => window.clearTimeout(timer);
  }, [
    formState.petitioner_en,
    formState.petitioner_hi,
    formState.respondent_en,
    formState.respondent_hi,
    editingCase?.id,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.case_number.trim()) return;

    setSaving(true);
    try {
      let savedRecord: CaseRecord;
      if (editingCase) {
        savedRecord = await updateCase({ ...editingCase, ...formState });
        notify(
          isHi ? `प्रकरण ${formState.case_number} अपडेट हुआ।` : `Updated case ${formState.case_number}`,
          'success',
        );
      } else {
        savedRecord = await createCase(formState);
        onTriggerFly(saveBtnRef.current, 'diary', formState.case_number);
        notify(
          isHi ? `प्रकरण ${formState.case_number} सहेजा गया।` : `Added case ${formState.case_number} to diary`,
          'success',
        );
      }
      setSavedTick(true);
      await onSaved(savedRecord);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save matter.', 'warning');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-36 md:pb-24">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4DF] pb-4">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="mb-2 inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#6E6E68] hover:text-[#141413]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isHi ? 'केस डायरी पर लौटें' : 'Back to Case Diary'}</span>
          </button>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#141413]">
            {editingCase ? t('diary.editCase') : t('diary.newCase')}
          </h1>
          <p className="mt-1 text-xs text-[#6E6E68]">
            {isHi
              ? 'कॉरिडोर में तेज़ एंट्री के लिए "त्वरित पंजीयन" चुनें, या सभी विवरण भरें।'
              : 'Use Quick Register for 20-second courtroom entry, or expand Full Details.'}
          </p>
        </div>

        {!editingCase && (
          <div className="inline-flex rounded-[3px] border border-[#D1D1CA] bg-[#F7F7F5] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setQuickMode(true);
                setShowMoreDetails(false);
              }}
              className={`inline-flex items-center gap-1 rounded-[3px] px-3 py-1.5 font-medium ${
                quickMode ? 'bg-white font-semibold text-[#141413] shadow-xs' : 'text-[#575752]'
              }`}
            >
              <Zap className="h-3 w-3" />
              <span>{isHi ? 'त्वरित (4 फ़ील्ड)' : 'Quick (4 Fields)'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setQuickMode(false);
                setShowMoreDetails(true);
              }}
              className={`rounded-[3px] px-3 py-1.5 font-medium ${
                !quickMode ? 'bg-white font-semibold text-[#141413] shadow-xs' : 'text-[#575752]'
              }`}
            >
              {isHi ? 'पूर्ण विवरण' : 'Full Form'}
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Core Corridor Section (Always Visible) */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="page-case-num" className="text-xs font-medium text-[#3A3A36]">
              {t('diary.fields.caseNumber')} <span className="text-[#8C1D18]">*</span>
            </label>
            <div className="relative">
              <input
                id="page-case-num"
                type="text"
                required
                autoFocus
                value={formState.case_number}
                onChange={(e) => setFormState({ ...formState, case_number: e.target.value })}
                placeholder="RCT/1482/2025"
                className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 pr-8 text-sm text-[#141413] tabular-nums-strict focus:border-[#141413] focus:outline-none"
              />
              {formState.case_number.trim().length >= 3 && (
                <Check className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#14532D]" />
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="page-next-date" className="text-xs font-medium text-[#3A3A36]">
              {t('diary.fields.nextHearingDate')}
            </label>
            <input
              id="page-next-date"
              type="date"
              value={formState.next_hearing_date}
              onChange={(e) => setFormState({ ...formState, next_hearing_date: e.target.value })}
              className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict focus:border-[#141413] focus:outline-none"
            />
          </div>

          <BilingualInput
            label={t('diary.fields.courtEn')}
            value={formState.court_name_en}
            onChange={(v) => setFormState({ ...formState, court_name_en: v })}
            placeholder="Court of JMFC, Indore"
            defaultMode="en"
            required
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="page-rep-side" className="text-xs font-medium text-[#3A3A36]">
              {isHi ? 'आप किस पक्ष की ओर से हैं? (रसीद/वकालतनामा हेतु)' : 'Representing Client Side (for Receipts & Forms)'}
            </label>
            <select
              id="page-rep-side"
              value={formState.representing_side || 'petitioner'}
              onChange={(e) =>
                setFormState({
                  ...formState,
                  representing_side: e.target.value === 'respondent' ? 'respondent' : 'petitioner',
                })
              }
              className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413]"
            >
              <option value="petitioner">
                {isHi ? 'वादी / परिवादी / आवेदक (Petitioner / Complainant)' : 'Petitioner / Complainant / Plaintiff'}
              </option>
              <option value="respondent">
                {isHi ? 'प्रतिवादी / अभियुक्त / अनावेदक (Respondent / Accused)' : 'Respondent / Accused / Defendant'}
              </option>
            </select>
          </div>

          <BilingualInput
            label={t('diary.fields.petitionerEn')}
            value={formState.petitioner_en}
            onChange={(v) => setFormState({ ...formState, petitioner_en: v })}
            placeholder="State of Madhya Pradesh"
            defaultMode="en"
            required
          />

          <BilingualInput
            label={t('diary.fields.respondentEn')}
            value={formState.respondent_en}
            onChange={(v) => setFormState({ ...formState, respondent_en: v })}
            placeholder="Rakesh Sharma s/o Mohanlal Sharma"
            defaultMode="en"
            required
          />

          {conflicts.length > 0 && (
            <div
              role="alert"
              className="rounded-[3px] border border-[#E6B8B5] bg-[#FDF3F2] px-3.5 py-3 text-xs text-[#8C1D18] sm:col-span-2"
            >
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {isHi
                    ? `हित-टकराव चेतावनी: ${conflicts.length} पूर्व प्रकरण में समान पक्षकार मिला`
                    : `Conflict-of-Interest Advisory: ${conflicts.length} existing case(s) share a party name`}
                </span>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-6 text-xs text-[#5C1A16]">
                {conflicts.map((m) => (
                  <li key={m.case_id}>
                    <span className="font-semibold tabular-nums-strict">{m.case_number}</span> — {m.matched_name} ({m.matched_role}, {m.status})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Expandable Full Details */}
        {!showMoreDetails && (
          <button
            type="button"
            onClick={() => setShowMoreDetails(true)}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[3px] border border-dashed border-[#D1D1CA] bg-[#F7F7F5] px-4 text-xs font-medium text-[#575752] hover:border-[#141413] hover:text-[#141413]"
          >
            <ChevronDown className="h-4 w-4" />
            <span>
              {isHi
                ? 'अतिरिक्त विवरण जोड़ें (धारा, हिन्दी नाम, CNR, FIR, विपक्षी अधिवक्ता, नोट्स)'
                : 'Add More Details (Section, Hindi Names, CNR, FIR, Opposing Counsel, Notes)'}
            </span>
          </button>
        )}

        {showMoreDetails && (
          <div className="space-y-6 border-t border-[#E4E4DF] pt-6">
            {quickMode && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowMoreDetails(false)}
                  className="inline-flex items-center gap-1 text-xs text-[#6E6E68] hover:text-[#141413]"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>{isHi ? 'कम दिखाएँ' : 'Collapse Extra Fields'}</span>
                </button>
              </div>
            )}

            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-act-sec" className="text-xs font-medium text-[#3A3A36]">
                  {t('diary.fields.actSection')}
                </label>
                <input
                  id="page-act-sec"
                  type="text"
                  value={formState.act_section}
                  onChange={(e) => setFormState({ ...formState, act_section: e.target.value })}
                  placeholder="BNS 318(4) (Old IPC 420)"
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-stage" className="text-xs font-medium text-[#3A3A36]">
                  {t('diary.fields.caseStage')}
                </label>
                <input
                  id="page-stage"
                  type="text"
                  value={formState.case_stage}
                  onChange={(e) => setFormState({ ...formState, case_stage: e.target.value })}
                  placeholder={isHi ? 'अभियोजन साक्ष्य / बहस' : 'Prosecution Evidence / Arguments'}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-cnr" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? '16-अंकीय CNR क्रमांक' : '16-Digit eCourts CNR Number'}
                </label>
                <input
                  id="page-cnr"
                  type="text"
                  value={formState.cnr_number ?? ''}
                  onChange={(e) => setFormState({ ...formState, cnr_number: e.target.value.toUpperCase() })}
                  placeholder="MPIN010048922025"
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-client-phone" className="text-xs font-medium text-[#3A3A36]">
                  {t('diary.fields.clientPhone')}
                </label>
                <input
                  id="page-client-phone"
                  type="tel"
                  value={formState.client_phone}
                  onChange={(e) => setFormState({ ...formState, client_phone: e.target.value })}
                  placeholder="919826011223"
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
                />
              </div>

              <BilingualInput
                label={t('diary.fields.courtHi')}
                value={formState.court_name_hi}
                onChange={(v) => setFormState({ ...formState, court_name_hi: v })}
                placeholder="nyayalaya pratham shreni nyayik magistrate, indore"
                defaultMode="hi"
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-status" className="text-xs font-medium text-[#3A3A36]">
                  {t('diary.fields.status')}
                </label>
                <select
                  id="page-status"
                  value={formState.status}
                  onChange={(e) => setFormState({ ...formState, status: e.target.value as CaseStatus })}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm"
                >
                  <option value="active">{t('diary.active')}</option>
                  <option value="reserved">{isHi ? 'आदेश हेतु सुरक्षित (Reserved)' : 'Reserved for Orders'}</option>
                  <option value="sine_die">{isHi ? 'अनिश्चितकाल हेतु स्थगित (Sine Die)' : 'Sine Die'}</option>
                  <option value="disposed">{t('diary.disposed')}</option>
                </select>
              </div>

              <BilingualInput
                label={t('diary.fields.petitionerHi')}
                value={formState.petitioner_hi}
                onChange={(v) => setFormState({ ...formState, petitioner_hi: v })}
                placeholder="madhya pradesh shasan"
                defaultMode="hi"
              />
              <BilingualInput
                label={t('diary.fields.respondentHi')}
                value={formState.respondent_hi}
                onChange={(v) => setFormState({ ...formState, respondent_hi: v })}
                placeholder="rakesh sharma pita mohanlal sharma"
                defaultMode="hi"
              />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-fir" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'अपराध क्र. / FIR नं.' : 'FIR / Crime No.'}
                </label>
                <input
                  id="page-fir"
                  type="text"
                  value={formState.fir_number ?? ''}
                  onChange={(e) => setFormState({ ...formState, fir_number: e.target.value })}
                  placeholder="241/2025"
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-ps" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'पुलिस थाना (Police Station)' : 'Police Station'}
                </label>
                <input
                  id="page-ps"
                  type="text"
                  value={formState.police_station ?? ''}
                  onChange={(e) => setFormState({ ...formState, police_station: e.target.value })}
                  placeholder={isHi ? 'विजय नगर, इंदौर' : 'Vijay Nagar, Indore'}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-item-num" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'बोर्ड क्रमांक (Item #)' : 'Courtroom Board Item #'}
                </label>
                <input
                  id="page-item-num"
                  type="text"
                  value={formState.item_number ?? ''}
                  onChange={(e) => setFormState({ ...formState, item_number: e.target.value })}
                  placeholder="12"
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-junior" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'संबद्ध जूनियर अधिवक्ता' : 'Assigned Junior (Optional)'}
                </label>
                <input
                  id="page-junior"
                  type="text"
                  value={formState.assigned_junior ?? ''}
                  onChange={(e) => setFormState({ ...formState, assigned_junior: e.target.value })}
                  placeholder={isHi ? 'एडवोकेट अमित शर्मा' : 'Adv. Amit Sharma'}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-opp-name" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'विपक्षी अधिवक्ता का नाम' : 'Opposing Counsel Name'}
                </label>
                <input
                  id="page-opp-name"
                  type="text"
                  value={formState.opposing_counsel_name ?? ''}
                  onChange={(e) => setFormState({ ...formState, opposing_counsel_name: e.target.value })}
                  placeholder={isHi ? 'एडवोकेट वी. के. जैन' : 'Adv. V. K. Jain'}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-opp-phone" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'विपक्षी अधिवक्ता मोबाइल' : 'Opposing Counsel Phone'}
                </label>
                <input
                  id="page-opp-phone"
                  type="tel"
                  value={formState.opposing_counsel_phone ?? ''}
                  onChange={(e) => setFormState({ ...formState, opposing_counsel_phone: e.target.value })}
                  placeholder="919826099887"
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
                />
              </div>

              <div className="sm:col-span-2">
                <BilingualInput
                  label={t('diary.notesLabel')}
                  value={formState.notes}
                  onChange={(v) => setFormState({ ...formState, notes: v })}
                  defaultMode={lang}
                  multiline
                  rows={3}
                />
              </div>
            </section>
          </div>
        )}

        {/* Sticky Bottom Submit Bar — crisp opaque surface safely above Mobile Bottom Nav */}
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-20 flex items-center justify-end gap-3 rounded-md border border-[#E4E4DF] bg-white/95 px-4 py-3 shadow-[0_8px_24px_rgba(20,20,19,0.10)] backdrop-blur-md sm:justify-between md:bottom-4 md:px-5">
          <span className="hidden truncate text-xs text-[#575752] sm:block">
            {formState.case_number
              ? `${isHi ? 'प्रकरण' : 'Case'}: ${formState.case_number}`
              : isHi
                ? 'स्थानीय वॉल्ट में सहेजा जाएगा'
                : 'Saved locally on device'}
          </span>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-10 rounded-[3px] border border-[#D1D1CA] bg-white px-3.5 text-xs font-medium text-[#575752] hover:border-[#141413]"
            >
              {t('diary.cancel')}
            </button>
            <button
              ref={saveBtnRef}
              type="submit"
              disabled={saving}
              className={`inline-flex h-10 items-center gap-2 rounded-[3px] px-4 text-xs font-medium text-white disabled:opacity-60 ${
                savedTick ? 'bg-[#14532D]' : 'bg-[#141413] hover:bg-[#2A2A28]'
              }`}
            >
              {savedTick ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              <span>{t('diary.saveCase')}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
