import React, { useRef, useState } from 'react';
import { ArrowLeft, Check, Save } from 'lucide-react';
import type { CaseRecord, NavSection, NewCaseInput } from '../types/models';
import { createCase, updateCase } from '../db/db';
import { useI18n } from '../i18n/I18nContext';
import { BilingualInput } from '../components/BilingualInput';
import { getTodayIso } from '../utils/whatsapp';

interface AddCasePageProps {
  editingCase: CaseRecord | null;
  onCancel: () => void;
  onSaved: () => Promise<void>;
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
        },
  );

  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.case_number.trim()) return;

    setSaving(true);
    try {
      if (editingCase) {
        await updateCase({
          ...editingCase,
          ...formState,
        });
        notify(`Updated case ${formState.case_number}`, 'success');
      } else {
        await createCase(formState);
        onTriggerFly(saveBtnRef.current, 'diary', formState.case_number);
        notify(`Added case ${formState.case_number} to local diary`, 'success');
      }
      setSavedTick(true);
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-20">
      {/* Top Breadcrumb + Title */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4DF] pb-4">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E68] hover:text-[#141413]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isHi ? 'केस डायरी पर लौटें' : 'Back to Case Diary'}</span>
          </button>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#141413]">
            {editingCase ? t('diary.editCase') : t('diary.newCase')}
          </h1>
          <p className="mt-1 text-[13px] text-[#6E6E68]">
            {isHi
              ? 'प्रकरण का पूर्ण द्विभाषी विवरण दर्ज करें — यह फ़ॉर्म स्टूडियो एवं व्हाट्सएप सूचनाओं में स्वतः भरेगा।'
              : 'Enter complete bilingual case details — automatically synced to Form Studio headers and client WhatsApp notices.'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="divide-y divide-[#E4E4DF]">
        {/* Band 1: Case Identity */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-12">
          <div className="md:col-span-4">
            <h2 className="text-sm font-semibold text-[#141413]">
              {isHi ? 'प्रकरण पहचान एवं न्यायालय' : 'Case Identity & Court'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#6E6E68]">
              {isHi
                ? 'प्रकरण क्रमांक, लागू धाराएँ (BNS / IPC / CPC) तथा न्यायालय का हिन्दी व अंग्रेज़ी नाम।'
                : 'Case registration number, applicable BNS/IPC/CPC sections, and bilingual court title.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:col-span-8">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="page-case-num" className="text-xs font-medium text-[#3A3A36]">
                {t('diary.fields.caseNumber')} <span className="text-[#991B1B]">*</span>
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
                  className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 pr-8 text-sm text-[#141413] tabular-nums-strict hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10"
                />
                {formState.case_number.trim().length >= 3 && (
                  <Check className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#166534]" />
                )}
              </div>
            </div>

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
                className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10"
              />
            </div>

            <BilingualInput
              label={t('diary.fields.courtEn')}
              value={formState.court_name_en}
              onChange={(v) => setFormState({ ...formState, court_name_en: v })}
              placeholder="Court of Judicial Magistrate First Class, Indore"
              defaultMode="en"
              required
            />
            <BilingualInput
              label={t('diary.fields.courtHi')}
              value={formState.court_name_hi}
              onChange={(v) => setFormState({ ...formState, court_name_hi: v })}
              placeholder="nyayalaya pratham shreni nyayik magistrate, indore"
              defaultMode="hi"
            />
          </div>
        </section>

        {/* Band 2: Parties */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-12">
          <div className="md:col-span-4">
            <h2 className="text-sm font-semibold text-[#141413]">
              {isHi ? 'पक्षकार विवरण' : 'Parties'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#6E6E68]">
              {isHi
                ? 'वादी/परिवादी एवं प्रतिवादी/अभियुक्त का नाम। अ/A स्विच से सीधे हिन्दी में लिखें।'
                : 'Petitioner/complainant and respondent/accused names in English and Devanagari.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:col-span-8">
            <BilingualInput
              label={t('diary.fields.petitionerEn')}
              value={formState.petitioner_en}
              onChange={(v) => setFormState({ ...formState, petitioner_en: v })}
              placeholder="State of Madhya Pradesh"
              defaultMode="en"
              required
            />
            <BilingualInput
              label={t('diary.fields.petitionerHi')}
              value={formState.petitioner_hi}
              onChange={(v) => setFormState({ ...formState, petitioner_hi: v })}
              placeholder="madhya pradesh shasan"
              defaultMode="hi"
            />
            <BilingualInput
              label={t('diary.fields.respondentEn')}
              value={formState.respondent_en}
              onChange={(v) => setFormState({ ...formState, respondent_en: v })}
              placeholder="Rakesh Sharma s/o Mohanlal Sharma"
              defaultMode="en"
              required
            />
            <BilingualInput
              label={t('diary.fields.respondentHi')}
              value={formState.respondent_hi}
              onChange={(v) => setFormState({ ...formState, respondent_hi: v })}
              placeholder="rakesh sharma pita mohanlal sharma"
              defaultMode="hi"
            />
          </div>
        </section>

        {/* Band 3: Schedule, Client & Notes */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-12">
          <div className="md:col-span-4">
            <h2 className="text-sm font-semibold text-[#141413]">
              {isHi ? 'पेशी तिथि, पक्षकार संपर्क व नोट्स' : 'Schedule, Client & Notes'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#6E6E68]">
              {isHi
                ? 'अगली तारीख, वर्तमान चरण, पक्षकार का व्हाट्सएप नंबर तथा ऑर्डर-शीट टिप्पणियाँ।'
                : 'Next hearing date, stage, client WhatsApp phone, and initial order-sheet notes.'}
            </p>
          </div>

          <div className="space-y-4 md:col-span-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-stage" className="text-xs font-medium text-[#3A3A36]">
                  {t('diary.fields.caseStage')}
                </label>
                <input
                  id="page-stage"
                  type="text"
                  value={formState.case_stage}
                  onChange={(e) => setFormState({ ...formState, case_stage: e.target.value })}
                  placeholder="Prosecution Evidence / Arguments"
                  className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-client-phone" className="text-xs font-medium text-[#3A3A36]">
                  {t('diary.fields.clientPhone')}
                </label>
                <div className="relative">
                  <input
                    id="page-client-phone"
                    type="tel"
                    value={formState.client_phone}
                    onChange={(e) => setFormState({ ...formState, client_phone: e.target.value })}
                    placeholder="919826011223"
                    className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 pr-8 text-sm text-[#141413] tabular-nums-strict hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10"
                  />
                  {formState.client_phone.replace(/\D/g, '').length >= 10 && (
                    <Check className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#166534]" />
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
                  onChange={(e) =>
                    setFormState({ ...formState, next_hearing_date: e.target.value })
                  }
                  className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-status" className="text-xs font-medium text-[#3A3A36]">
                  {t('diary.fields.status')}
                </label>
                <select
                  id="page-status"
                  value={formState.status}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      status: e.target.value === 'disposed' ? 'disposed' : 'active',
                    })
                  }
                  className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10"
                >
                  <option value="active">{t('diary.active')}</option>
                  <option value="disposed">{t('diary.disposed')}</option>
                </select>
              </div>
            </div>

            <BilingualInput
              label={t('diary.notesLabel')}
              value={formState.notes}
              onChange={(v) => setFormState({ ...formState, notes: v })}
              defaultMode={lang}
              multiline
              rows={4}
            />
          </div>
        </section>

        {/* Sticky Frosted Glass Bottom Submit Bar */}
        <div className="vd-glass sticky bottom-4 z-20 flex items-center justify-between gap-3 rounded-lg px-5 py-3">
          <span className="text-xs text-[#6E6E68]">
            {formState.case_number
              ? `${isHi ? 'प्रकरण' : 'Case'}: ${formState.case_number}`
              : isHi
                ? 'स्थानीय वॉल्ट में सहेजा जाएगा'
                : 'Saved directly to your local encrypted register'}
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="h-9 rounded border border-[#D1D1CA] bg-white px-4 text-xs font-medium text-[#575752] hover:border-[#141413] hover:text-[#141413]"
            >
              {t('diary.cancel')}
            </button>
            <button
              ref={saveBtnRef}
              type="submit"
              disabled={saving}
              className={`inline-flex h-9 items-center gap-2 rounded px-4 text-xs font-medium text-white disabled:opacity-60 ${
                savedTick ? 'bg-[#166534]' : 'bg-[#222220] hover:bg-[#141413]'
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
