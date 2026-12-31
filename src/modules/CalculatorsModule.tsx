import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Clock,
  IndianRupee,
  Scale,
  AlertCircle,
  CheckCircle2,
  FileText,
  Landmark,
  CalendarPlus,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { formatHearingDate, getTodayIso } from '../utils/whatsapp';
import { downloadIcsReminder } from '../utils/icsExport';
import type { FormTemplateId } from '../types/models';

type CalcTab = 'default_bail' | 'limitation' | 'ni_138' | 'court_fee';
type HolidayState = 'MP' | 'UP';

type LimitationPresetId =
  | 'civil_appeal_dj'
  | 'crim_appeal_sessions'
  | 'revision_90'
  | 'hc_appeal_90'
  | 'money_suit_3y';

export interface CalculatorFormBridgePayload {
  templateId: FormTemplateId;
  chequeDate?: string;
  returnMemoDate?: string;
}

interface CalculatorsModuleProps {
  onOpenFormTemplate?: (payload: CalculatorFormBridgePayload) => void;
}

// Year-aware fixed & gazetted holidays (verify movable festival dates with local District Court calendar)
const COMMON_FIXED_HOLIDAYS = new Set(['01-26', '08-15', '10-02', '12-25']);
const STATE_YEAR_HOLIDAYS: Record<HolidayState, Record<number, Map<string, string>>> = {
  MP: {
    2026: new Map([
      ['01-14', 'Makar Sankranti'],
      ['03-04', 'Holi'],
      ['03-21', 'Eid-ul-Fitr'],
      ['04-14', 'Ambedkar Jayanti'],
      ['10-20', 'Dussehra'],
      ['11-01', 'MP Foundation Day'],
      ['11-08', 'Diwali'],
    ]),
    2027: new Map([
      ['01-14', 'Makar Sankranti'],
      ['03-22', 'Holi'],
      ['04-14', 'Ambedkar Jayanti'],
      ['11-01', 'MP Foundation Day'],
    ]),
  },
  UP: {
    2026: new Map([
      ['01-15', 'Makar Sankranti'],
      ['03-04', 'Holi'],
      ['03-21', 'Eid-ul-Fitr'],
      ['04-14', 'Ambedkar Jayanti'],
      ['10-20', 'Dussehra'],
      ['11-08', 'Diwali'],
      ['11-24', 'Guru Nanak Jayanti'],
    ]),
    2027: new Map([
      ['01-15', 'Makar Sankranti'],
      ['03-22', 'Holi'],
      ['04-14', 'Ambedkar Jayanti'],
      ['11-14', 'Guru Nanak Jayanti'],
    ]),
  },
};

function parseUtcDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

function toUtcIso(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = parseUtcDate(baseIso);
  if (!dt) return '';
  dt.setUTCDate(dt.getUTCDate() + days);
  return toUtcIso(dt);
}

/**
 * Month-end safe addition: e.g. 2025-11-30 + 3 months => 2026-02-28 (never overflows to March 2).
 */
function addMonthsIso(baseIso: string, months: number): string {
  const dt = parseUtcDate(baseIso);
  if (!dt) return '';
  const origDay = dt.getUTCDate();
  const targetYear = dt.getUTCFullYear() + Math.floor((dt.getUTCMonth() + months) / 12);
  const targetMonth = ((dt.getUTCMonth() + months) % 12 + 12) % 12;
  const lastDayOfTarget = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return toUtcIso(new Date(Date.UTC(targetYear, targetMonth, Math.min(origDay, lastDayOfTarget))));
}

function addYearsIso(baseIso: string, years: number): string {
  return addMonthsIso(baseIso, years * 12);
}

function diffDays(fromIso: string, toIso: string): number {
  const a = parseUtcDate(fromIso);
  const b = parseUtcDate(toIso);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function getHolidayReason(isoDate: string, state: HolidayState): string | null {
  const d = parseUtcDate(isoDate);
  if (!d) return null;
  if (d.getUTCDay() === 0) return 'Sunday';
  if (d.getUTCDay() === 6) {
    const dayOfMonth = d.getUTCDate();
    if ((dayOfMonth >= 8 && dayOfMonth <= 14) || (dayOfMonth >= 22 && dayOfMonth <= 28)) {
      return '2nd/4th Saturday (District Court Closed)';
    }
  }
  const mmdd = isoDate.slice(5, 10);
  if (COMMON_FIXED_HOLIDAYS.has(mmdd)) return 'National Gazetted Holiday';
  const yearMap = STATE_YEAR_HOLIDAYS[state][d.getUTCFullYear()];
  const st = yearMap?.get(mmdd);
  if (st) return `${state} Holiday (${st})`;
  return null;
}

function adjustToNextWorkingDay(isoDate: string, state: HolidayState): {
  adjusted: string;
  rolledDays: number;
  reason: string | null;
} {
  if (!isoDate) return { adjusted: '', rolledDays: 0, reason: null };
  let curr = isoDate;
  let rolled = 0;
  let firstReason: string | null = null;
  for (let i = 0; i < 14; i++) {
    const r = getHolidayReason(curr, state);
    if (!r) break;
    if (!firstReason) firstReason = r;
    curr = addDaysIso(curr, 1);
    rolled += 1;
  }
  return { adjusted: curr, rolledDays: rolled, reason: firstReason };
}

function estimateMpAdValoremFee(amount: number): {
  fee: number;
  slabNoteEn: string;
  slabNoteHi: string;
  capped: boolean;
} {
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      fee: 0,
      slabNoteEn: 'Enter a civil suit valuation in INR.',
      slabNoteHi: 'कृपया दीवानी वाद का मूल्यांकन (₹) दर्ज करें।',
      capped: false,
    };
  }
  let fee = 0;
  if (amount <= 50000) fee = Math.ceil(amount * 0.12);
  else if (amount <= 100000) fee = 6000 + Math.ceil((amount - 50000) * 0.1);
  else if (amount <= 500000) fee = 11000 + Math.ceil((amount - 100000) * 0.08);
  else if (amount <= 1000000) fee = 43000 + Math.ceil((amount - 500000) * 0.06);
  else fee = 73000 + Math.ceil((amount - 1000000) * 0.04);

  const maxCap = 150000;
  const capped = fee > maxCap;
  if (capped) fee = maxCap;

  return {
    fee,
    capped,
    slabNoteEn: capped
      ? 'Reached Madhya Pradesh statutory maximum ad-valorem court fee ceiling (₹1,50,000).'
      : 'Computed across progressive MP ad-valorem civil valuation slabs (12% -> 10% -> 8% -> 6% -> 4%).',
    slabNoteHi: capped
      ? 'मध्य प्रदेश विधिक अधिकतम न्यायशुल्क सीमा (₹1,50,000) लागू।'
      : 'मध्य प्रदेश दीवानी मूल्यांकन स्लैब (12% -> 10% -> 8% -> 6% -> 4%) के अनुसार अनुमानित।',
  };
}

function estimateUpAdValoremFee(amount: number): {
  fee: number;
  slabNoteEn: string;
  slabNoteHi: string;
} {
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      fee: 0,
      slabNoteEn: 'Enter a civil suit valuation in INR.',
      slabNoteHi: 'कृपया दीवानी वाद का मूल्यांकन (₹) दर्ज करें।',
    };
  }
  // Indicative Uttar Pradesh Court Fees Act Schedule I progressive slabs (approx. ~7.5% above ₹1,000–₹1L+)
  let fee = 0;
  if (amount <= 1000) fee = Math.ceil(amount * 0.075);
  else if (amount <= 10000) fee = 75 + Math.ceil((amount - 1000) * 0.095);
  else if (amount <= 50000) fee = 930 + Math.ceil((amount - 10000) * 0.075);
  else fee = 3930 + Math.ceil((amount - 50000) * 0.075);

  return {
    fee,
    slabNoteEn: 'Indicative UP Court Fees Act Schedule I estimate (~7.5% progressive slab). Confirm final stamp with UP Nazarat / e-Court Fee portal.',
    slabNoteHi: 'उत्तर प्रदेश न्यायालय शुल्क अधिनियम अनुसूची-1 का अनुमानित शुल्क (~7.5%)। अंतिम पुष्टि नाजरात / ई-स्टाम्प पोर्टल से करें।',
  };
}

export const CalculatorsModule: React.FC<CalculatorsModuleProps> = ({ onOpenFormTemplate }) => {
  const { lang } = useI18n();
  const isHi = lang === 'hi';
  const todayIso = getTodayIso();

  const [activeTab, setActiveTab] = useState<CalcTab>('default_bail');
  const [holidayState, setHolidayState] = useState<HolidayState>('MP');
  const [feeState, setFeeState] = useState<HolidayState>('MP');

  // 1. Default Bail (Sec. 187(3) BNSS / 167(2) CrPC)
  const [remandDate, setRemandDate] = useState<string>(() => addDaysIso(todayIso, -45));
  const [bailWindow, setBailWindow] = useState<60 | 90>(60);

  // 2. Limitation Act + Sec. 12(2)
  const [limitationPreset, setLimitationPreset] = useState<LimitationPresetId>('civil_appeal_dj');
  const [triggerDate, setTriggerDate] = useState<string>(todayIso);
  const [copyAppliedDate, setCopyAppliedDate] = useState<string>('');
  const [copyReadyDate, setCopyReadyDate] = useState<string>('');

  // 3. Dedicated Sec. 138 NI Act Tracker
  const [chequeDate, setChequeDate] = useState<string>(() => addDaysIso(todayIso, -35));
  const [returnMemoDate, setReturnMemoDate] = useState<string>(() => addDaysIso(todayIso, -10));
  const [noticeDispatchDate, setNoticeDispatchDate] = useState<string>(() => addDaysIso(todayIso, -4));
  const [noticeServedDate, setNoticeServedDate] = useState<string>(todayIso);

  // 4. Court Fee
  const [suitValueRaw, setSuitValueRaw] = useState<string>('250000');

  // Per ED v. Kapil Wadhawan (2023): remand day counts as Day 1, indefeasible right accrues AFTER expiry of 60th/90th day (Day 61/91)
  const bailResult = useMemo(() => {
    const daysSinceRemand = diffDays(remandDate, todayIso);
    const custodyDayNumber = daysSinceRemand + 1;
    const lastDayOfWindow = addDaysIso(remandDate, bailWindow - 1);
    const firstEligibleDay = addDaysIso(remandDate, bailWindow);
    const remaining = Math.max(0, bailWindow - daysSinceRemand);
    const eligible = daysSinceRemand >= bailWindow;
    return { custodyDayNumber, lastDayOfWindow, firstEligibleDay, remaining, eligible };
  }, [remandDate, bailWindow, todayIso]);

  const ni138Timeline = useMemo(() => {
    const chequeValidTill = addMonthsIso(chequeDate, 3);
    const noticeDeadlineRaw = addDaysIso(returnMemoDate, 30);
    const noticeDeadlineAdj = adjustToNextWorkingDay(noticeDeadlineRaw, holidayState);

    // Validate Sec. 138(b) dispatch compliance
    const dispatchDaysFromMemo = noticeDispatchDate ? diffDays(returnMemoDate, noticeDispatchDate) : null;
    const dispatchValid =
      dispatchDaysFromMemo !== null && dispatchDaysFromMemo >= 0 && dispatchDaysFromMemo <= 30;

    // Sec. 138(c) 15-day payment grace window after delivery/refusal
    const graceEnd = addDaysIso(noticeServedDate, 15);
    // Cause of action arises on Day 16 after delivery
    const causeOfAction = addDaysIso(noticeServedDate, 16);
    // Per Econ Antri Ltd. v. Rom Industries Ltd. (SC): 1 calendar month EXCLUDING cause of action day
    const complaintRaw = addMonthsIso(causeOfAction, 1);
    const complaintAdj = adjustToNextWorkingDay(complaintRaw, holidayState);
    const daysToNotice = diffDays(todayIso, noticeDeadlineAdj.adjusted);
    return {
      chequeValidTill,
      noticeDeadline: noticeDeadlineAdj.adjusted,
      noticeRolled: noticeDeadlineAdj.reason,
      dispatchDaysFromMemo,
      dispatchValid,
      graceEnd,
      causeOfAction,
      complaintDeadline: complaintAdj.adjusted,
      complaintRolled: complaintAdj.reason,
      daysToNotice,
    };
  }, [chequeDate, returnMemoDate, noticeDispatchDate, noticeServedDate, holidayState, todayIso]);

  const copyDateError = useMemo(() => {
    if (!copyAppliedDate || !copyReadyDate) return '';
    if (diffDays(copyAppliedDate, copyReadyDate) < 0) {
      return isHi
        ? 'नकल तैयार दिनांक, आवेदन दिनांक से पहले नहीं हो सकती।'
        : 'Nakal Ready Date cannot be earlier than Nakal Applied Date.';
    }
    return '';
  }, [copyAppliedDate, copyReadyDate, isHi]);

  const sec12Days = useMemo(() => {
    if (!copyAppliedDate || !copyReadyDate || copyDateError) return 0;
    return diffDays(copyAppliedDate, copyReadyDate) + 1; // Inclusive under Sec. 12(2)
  }, [copyAppliedDate, copyReadyDate, copyDateError]);

  const generalLimitation = useMemo(() => {
    let rawDeadline = triggerDate;
    let article = '';
    let periodLabelEn = '';
    let periodLabelHi = '';

    switch (limitationPreset) {
      case 'civil_appeal_dj':
        rawDeadline = addDaysIso(triggerDate, 30);
        article = 'Article 116(b), Limitation Act, 1963';
        periodLabelEn = '30 Days from Date of Decree / Order';
        periodLabelHi = 'डिक्री / आदेश दिनांक से 30 दिन';
        break;
      case 'crim_appeal_sessions':
        rawDeadline = addDaysIso(triggerDate, 30);
        article = 'Article 115(b)(ii), Limitation Act, 1963';
        periodLabelEn = '30 Days from Date of Sentence / Order';
        periodLabelHi = 'दण्डादेश / आदेश दिनांक से 30 दिन';
        break;
      case 'revision_90':
        rawDeadline = addDaysIso(triggerDate, 90);
        article = 'Article 131, Limitation Act, 1963';
        periodLabelEn = '90 Days from Date of Impugned Order';
        periodLabelHi = 'आक्षेपित आदेश दिनांक से 90 दिन';
        break;
      case 'hc_appeal_90':
        rawDeadline = addDaysIso(triggerDate, 90);
        article = 'Article 116(a), Limitation Act, 1963';
        periodLabelEn = '90 Days to High Court (MP/UP High Court)';
        periodLabelHi = 'उच्च न्यायालय में अपील हेतु 90 दिन';
        break;
      case 'money_suit_3y':
        rawDeadline = addYearsIso(triggerDate, 3);
        article = 'Articles 19–21, Limitation Act, 1963';
        periodLabelEn = '3 Years from Date of Loan / Cause of Action';
        periodLabelHi = 'ऋण / वाद हेतुक दिनांक से 3 वर्ष';
        break;
    }

    const withSec12 = sec12Days > 0 ? addDaysIso(rawDeadline, sec12Days) : rawDeadline;
    const holidayAdj = adjustToNextWorkingDay(withSec12, holidayState);

    return {
      rawDeadline,
      deadline: holidayAdj.adjusted,
      rolledDays: holidayAdj.rolledDays,
      rolledReason: holidayAdj.reason,
      article,
      periodLabelEn,
      periodLabelHi,
    };
  }, [limitationPreset, triggerDate, sec12Days, holidayState]);

  const courtFeeResult = useMemo(() => {
    const num = Number(suitValueRaw.replace(/,/g, ''));
    return feeState === 'MP' ? estimateMpAdValoremFee(num) : estimateUpAdValoremFee(num);
  }, [suitValueRaw, feeState]);

  return (
    <div className="space-y-6 pb-10">
      <div className="border-b border-[#E4E4DF] pb-4">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#141413]">
          {isHi ? 'विधिक गणना उपकरण (ऑफ़लाइन)' : 'Courtroom Calculators'}
        </h1>
        <p className="mt-0.5 text-sm text-[#575752]">
          {isHi
            ? 'डिफ़ॉल्ट जमानत (187(3) BNSS), परिसीमा (धारा 12 नकल अपवर्जन), 138 NI Act ट्रैकर एवं MP/UP न्यायशुल्क।'
            : 'Deterministic offline tools for Default Bail (187(3) BNSS), Limitation Act (Sec. 12), Sec. 138 NI Act, and MP/UP ad-valorem court fees.'}
        </p>
      </div>

      {/* Responsive 2x2 Grid on Mobile, Single Row on Desktop — ZERO Clipping */}
      <div
        role="tablist"
        aria-label={isHi ? 'गणना उपकरण चुनें' : 'Calculator type'}
        className="grid grid-cols-2 gap-1 rounded-md border border-[#E4E4DF] bg-[#F7F7F5] p-1 sm:inline-flex sm:flex-wrap"
      >
        {[
          { id: 'default_bail' as CalcTab, icon: Scale, en: 'Default Bail (187)', hi: 'डिफ़ॉल्ट जमानत (187)' },
          { id: 'limitation' as CalcTab, icon: Clock, en: 'Limitation (Sec. 12)', hi: 'परिसीमा (धारा 12)' },
          { id: 'ni_138' as CalcTab, icon: Landmark, en: 'Sec. 138 NI Act', hi: '138 NI Act ट्रैकर' },
          { id: 'court_fee' as CalcTab, icon: IndianRupee, en: 'Court Fee (MP / UP)', hi: 'कोर्ट फीस (MP / UP)' },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-no-magnet="true"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[3px] px-3 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-white font-semibold text-[#141413] shadow-xs'
                  : 'text-[#575752] hover:text-[#141413]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{isHi ? tab.hi : tab.en}</span>
            </button>
          );
        })}
      </div>

      {/* PANEL 1: DEFAULT BAIL */}
      {activeTab === 'default_bail' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 border-y border-[#E4E4DF] py-5 lg:col-span-6">
            <h2 className="text-sm font-semibold text-[#141413]">
              {isHi
                ? 'धारा 187(3) BNSS (पूर्व 167(2) CrPC) डिफ़ॉल्ट जमानत गणना'
                : 'Section 187(3) BNSS (Formerly 167(2) CrPC) Default Bail'}
            </h2>
            <div className="space-y-1.5">
              <label htmlFor="calc-remand-date" className="text-xs font-medium text-[#3A3A36]">
                {isHi ? 'प्रथम रिमांड दिनांक (Day 1)' : 'Date of First Judicial Remand (Day 1)'}
              </label>
              <input
                id="calc-remand-date"
                type="date"
                value={remandDate}
                onChange={(e) => setRemandDate(e.target.value)}
                className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setBailWindow(60)}
                className={`rounded-[3px] border px-3 py-2.5 text-left text-xs ${
                  bailWindow === 60
                    ? 'border-[#141413] bg-[#F7F7F5] font-semibold text-[#141413]'
                    : 'border-[#E4E4DF] bg-white text-[#575752]'
                }`}
              >
                <div className="font-semibold tabular-nums-strict">60 {isHi ? 'दिन' : 'Days'}</div>
                <div className="mt-0.5 text-xs font-normal text-[#6E6E68]">
                  {isHi ? '10 वर्ष से कम कारावास अपराध' : 'Offences under 10 years'}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setBailWindow(90)}
                className={`rounded-[3px] border px-3 py-2.5 text-left text-xs ${
                  bailWindow === 90
                    ? 'border-[#141413] bg-[#F7F7F5] font-semibold text-[#141413]'
                    : 'border-[#E4E4DF] bg-white text-[#575752]'
                }`}
              >
                <div className="font-semibold tabular-nums-strict">90 {isHi ? 'दिन' : 'Days'}</div>
                <div className="mt-0.5 text-xs font-normal text-[#6E6E68]">
                  {isHi ? 'मृत्युदण्ड, आजीवन या 10+ वर्ष' : 'Death, life, or 10+ years'}
                </div>
              </button>
            </div>
          </div>

          <div className="vd-glass space-y-4 rounded-md p-5 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-[#E4E4DF] pb-3">
              <span className="text-xs font-semibold text-[#575752]">
                {isHi ? 'गणना परिणाम' : 'Statutory Result'}
              </span>
              {bailResult.eligible ? (
                <span className="inline-flex items-center gap-1 rounded-[3px] border border-[#B8DEC6] bg-[#F1F9F4] px-2 py-0.5 text-xs font-semibold text-[#14532D]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isHi ? 'डिफ़ॉल्ट जमानत पात्र' : 'Eligible (Day 61/91 Reached)'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-[3px] border border-[#E6B8B5] bg-[#FDF3F2] px-2 py-0.5 text-xs font-semibold text-[#8C1D18]">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {bailResult.remaining} {isHi ? 'दिन शेष' : 'days left'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="text-xs text-[#6E6E68]">
                  {isHi ? `अंतिम जांच दिवस (दिन ${bailWindow})` : `Last Day of ${bailWindow}-Day Period`}
                </div>
                <div className="mt-1 text-base font-semibold text-[#141413] tabular-nums-strict">
                  {formatHearingDate(bailResult.lastDayOfWindow, lang)}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#14532D]">
                  {isHi ? `आवेदन की प्रथम पात्र तिथि (दिन ${bailWindow + 1})` : `First Eligible Filing Date (Day ${bailWindow + 1})`}
                </div>
                <div className="mt-1 text-base font-bold text-[#14532D] tabular-nums-strict">
                  {formatHearingDate(bailResult.firstEligibleDay, lang)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                downloadIcsReminder({
                  uid: `bnss187_${bailResult.firstEligibleDay}`,
                  title: `Default Bail Eligible (Sec. 187(3) BNSS - Day ${bailWindow + 1})`,
                  dateIso: bailResult.firstEligibleDay,
                  description: `Remand date: ${remandDate}. Verify if charge-sheet has been filed.`,
                })
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#141413] hover:border-[#141413]"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>{isHi ? 'कैलेंडर अलार्म (.ics) सहेजें' : 'Add Alarm to Calendar (.ics)'}</span>
            </button>

            <p className="border-t border-[#E4E4DF] pt-3 text-xs leading-relaxed text-[#6E6E68]">
              {isHi
                ? 'संदर्भ: ED बनाम कपिल वाधवान (SC) के अनुसार रिमांड दिवस (Day 1) की गणना शामिल है; अविच्छेद्य जमानत अधिकार 60/90वें दिन की समाप्ति पर (दिन 61/91 से) उत्पन्न होता है।'
                : 'Reference: Per Enforcement Directorate v. Kapil Wadhawan (SC), first remand day is included as Day 1; indefeasible right accrues upon expiry of the 60th/90th day (filing opens Day 61/91).'}
            </p>
          </div>
        </div>
      )}

      {/* PANEL 2: LIMITATION ACT (SEC. 12 EXCLUSION + MP/UP HOLIDAYS) */}
      {activeTab === 'limitation' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 border-y border-[#E4E4DF] py-5 lg:col-span-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="lim-preset" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'कार्यवाही का प्रकार चुनें' : 'Select Proceeding / Statute'}
                </label>
                <select
                  id="lim-preset"
                  value={limitationPreset}
                  onChange={(e) => setLimitationPreset(e.target.value as LimitationPresetId)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413]"
                >
                  <option value="civil_appeal_dj">{isHi ? 'दीवानी अपील (जिला न्यायाधीश — 30 दिन)' : 'Civil Appeal to District Judge (30 Days)'}</option>
                  <option value="crim_appeal_sessions">{isHi ? 'आपराधिक अपील (सत्र न्यायालय — 30 दिन)' : 'Criminal Appeal to Sessions Court (30 Days)'}</option>
                  <option value="revision_90">{isHi ? 'पुनरीक्षण याचिका / Revision (90 दिन)' : 'Criminal / Civil Revision (90 Days)'}</option>
                  <option value="hc_appeal_90">{isHi ? 'उच्च न्यायालय अपील (90 दिन)' : 'Appeal to High Court (90 Days)'}</option>
                  <option value="money_suit_3y">{isHi ? 'धन वसूली दीवानी वाद (3 वर्ष)' : 'Civil Money Recovery Suit (3 Years)'}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lim-trigger" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'आदेश / डिक्री दिनांक' : 'Order / Decree Date'}
                </label>
                <input
                  id="lim-trigger"
                  type="date"
                  value={triggerDate}
                  onChange={(e) => setTriggerDate(e.target.value)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lim-state" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'न्यायालय अवकाश राज्य' : 'Court Holiday Calendar'}
                </label>
                <select
                  id="lim-state"
                  value={holidayState}
                  onChange={(e) => setHolidayState(e.target.value as HolidayState)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm"
                >
                  <option value="MP">Madhya Pradesh (MP)</option>
                  <option value="UP">Uttar Pradesh (UP)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lim-copy-applied" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'नकल आवेदन दिनांक (Sec. 12)' : 'Nakal Applied Date (Sec. 12)'}
                </label>
                <input
                  id="lim-copy-applied"
                  type="date"
                  value={copyAppliedDate}
                  onChange={(e) => setCopyAppliedDate(e.target.value)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lim-copy-ready" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'नकल तैयार दिनांक (Sec. 12)' : 'Nakal Ready Date (Sec. 12)'}
                </label>
                <input
                  id="lim-copy-ready"
                  type="date"
                  value={copyReadyDate}
                  onChange={(e) => setCopyReadyDate(e.target.value)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
                />
              </div>
            </div>

            {copyDateError && (
              <p role="alert" className="rounded-[3px] border border-[#E6B8B5] bg-[#FDF3F2] px-3 py-2 text-xs font-medium text-[#8C1D18]">
                {copyDateError}
              </p>
            )}
          </div>

          <div className="vd-glass space-y-4 rounded-md p-5 lg:col-span-7">
            <div className="border-b border-[#E4E4DF] pb-3">
              <div className="text-xs font-medium text-[#6E6E68]">{generalLimitation.article}</div>
              <div className="mt-0.5 text-sm font-semibold text-[#141413]">
                {isHi ? generalLimitation.periodLabelHi : generalLimitation.periodLabelEn}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="text-xs text-[#6E6E68]">
                  {isHi ? 'अंतिम प्रस्तुति दिनांक' : 'Adjusted Final Filing Deadline'}
                </div>
                <div className="mt-1 text-2xl font-semibold text-[#141413] tabular-nums-strict">
                  {formatHearingDate(generalLimitation.deadline, lang)}
                </div>
              </div>
              <div className="space-y-1 text-xs text-[#575752] tabular-nums-strict">
                <div>
                  {isHi ? 'मूल तिथि:' : 'Base deadline:'}{' '}
                  <strong className="text-[#141413]">{formatHearingDate(generalLimitation.rawDeadline, lang)}</strong>
                </div>
                <div>
                  {isHi ? 'धारा 12(2) नकल अपवर्जन:' : 'Sec. 12(2) copy days:'}{' '}
                  <strong className="text-[#14532D]">+{sec12Days} {isHi ? 'दिन' : 'day(s)'}</strong>
                </div>
                {generalLimitation.rolledDays > 0 && (
                  <div className="text-[#8C1D18]">
                    {isHi ? 'धारा 4 अवकाश समायोजन:' : 'Sec. 4 Holiday Roll:'} +{generalLimitation.rolledDays}d ({generalLimitation.rolledReason})
                  </div>
                )}
              </div>
            </div>
            <p className="border-t border-[#E4E4DF] pt-3 text-xs text-[#6E6E68]">
              {isHi
                ? 'रविवार, द्वितीय/चतुर्थ शनिवार एवं प्रमुख MP/UP अवकाश शामिल हैं। त्योहारों की सटीक तिथियों की पुष्टि स्थानीय जिला न्यायालय कैलेंडर से करें।'
                : 'Includes Sundays, 2nd/4th Saturdays, and gazetted MP/UP holidays (2026–2027). Always confirm movable festival dates & court vacations against the local High Court calendar.'}
            </p>
          </div>
        </div>
      )}

      {/* PANEL 3: DEDICATED SEC. 138 NI ACT TRACKER */}
      {activeTab === 'ni_138' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 border-y border-[#E4E4DF] py-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#141413]">
                {isHi ? 'धारा 138 NI Act — समय-सारिणी' : 'Sec. 138 NI Act Inputs'}
              </h2>
              <select
                aria-label={isHi ? 'अवकाश राज्य' : 'Holiday State'}
                value={holidayState}
                onChange={(e) => setHolidayState(e.target.value as HolidayState)}
                className="rounded-[3px] border border-[#D1D1CA] bg-white px-2 py-1 text-xs"
              >
                <option value="MP">MP Holidays</option>
                <option value="UP">UP Holidays</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="ni-cheque-date" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'चेक दिनांक' : 'Cheque Date'}
                </label>
                <input
                  id="ni-cheque-date"
                  type="date"
                  value={chequeDate}
                  onChange={(e) => setChequeDate(e.target.value)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-xs tabular-nums-strict"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ni-memo-date" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'बैंक रिटर्न मेमो दिनांक' : 'Bank Return Memo Date'}
                </label>
                <input
                  id="ni-memo-date"
                  type="date"
                  value={returnMemoDate}
                  onChange={(e) => setReturnMemoDate(e.target.value)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-xs tabular-nums-strict"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ni-dispatch-date" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'नोटिस प्रेषण दिनांक' : 'Notice Dispatch Date'}
                </label>
                <input
                  id="ni-dispatch-date"
                  type="date"
                  value={noticeDispatchDate}
                  onChange={(e) => setNoticeDispatchDate(e.target.value)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-xs tabular-nums-strict"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ni-served-date" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'तामीली / अस्वीकार दिनांक' : 'Delivery / Refusal Date'}
                </label>
                <input
                  id="ni-served-date"
                  type="date"
                  value={noticeServedDate}
                  onChange={(e) => setNoticeServedDate(e.target.value)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-xs tabular-nums-strict"
                />
              </div>
            </div>

            {ni138Timeline.dispatchDaysFromMemo !== null && (
              <div
                className={`rounded-[3px] border px-3 py-2 text-xs font-medium ${
                  ni138Timeline.dispatchValid
                    ? 'border-[#B8DEC6] bg-[#F1F9F4] text-[#14532D]'
                    : 'border-[#E6B8B5] bg-[#FDF3F2] text-[#8C1D18]'
                }`}
              >
                {ni138Timeline.dispatchValid
                  ? isHi
                    ? `✓ नोटिस समय पर प्रेषित (रिटर्न मेमो से ${ni138Timeline.dispatchDaysFromMemo} दिन में — धारा 138(b))`
                    : `✓ Notice dispatched within 30 days (${ni138Timeline.dispatchDaysFromMemo}d after memo — Sec. 138(b) compliant)`
                  : isHi
                    ? `⚠ चेतावनी: नोटिस प्रेषण अवधि (${ni138Timeline.dispatchDaysFromMemo} दिन) धारा 138(b) के बाहर है!`
                    : `⚠ Warning: Dispatch (${ni138Timeline.dispatchDaysFromMemo}d) is outside the 30-day Sec. 138(b) window!`}
              </div>
            )}

            {onOpenFormTemplate && (
              <button
                type="button"
                onClick={() =>
                  onOpenFormTemplate({
                    templateId: 'ni_138_notice',
                    chequeDate,
                    returnMemoDate,
                  })
                }
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[3px] bg-[#141413] px-4 text-xs font-medium text-white hover:bg-[#2A2A28]"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>
                  {isHi
                    ? 'फॉर्म स्टूडियो में 138 मांग नोटिस तैयार करें'
                    : 'Draft Sec. 138 Legal Notice in Form Studio'}
                </span>
              </button>
            )}
          </div>

          <div className="vd-glass space-y-3 rounded-md p-5 lg:col-span-7">
            <h2 className="border-b border-[#E4E4DF] pb-2.5 text-sm font-semibold text-[#141413]">
              {isHi
                ? 'धारा 138 व 142 NI Act — अनिवार्य विधिक चरण'
                : 'Sec. 138 & 142 NI Act Mandatory Milestones'}
            </h2>
            <div className="divide-y divide-[#E4E4DF]">
              <div className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <span className="text-[#575752]">
                  {isHi ? '1. चेक प्रस्तुति वैधता (3 माह — RBI)' : '1. Cheque Presentation Validity (3 Months)'}
                </span>
                <strong className="text-[#141413] tabular-nums-strict">
                  {formatHearingDate(ni138Timeline.chequeValidTill, lang)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <div className="text-[#575752]">
                    {isHi ? '2. मांग नोटिस अंतिम तिथि (30 दिन)' : '2. Demand Notice Deadline (30d — Sec. 138(b))'}
                  </div>
                  {ni138Timeline.noticeRolled && (
                    <div className="text-xs text-[#8C1D18]">Adjusted: {ni138Timeline.noticeRolled}</div>
                  )}
                </div>
                <strong className={`tabular-nums-strict ${ni138Timeline.daysToNotice < 0 ? 'text-[#8C1D18]' : 'text-[#141413]'}`}>
                  {formatHearingDate(ni138Timeline.noticeDeadline, lang)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <span className="text-[#575752]">
                  {isHi ? '3. भुगतान प्रतीक्षा अवधि समाप्त (15 दिन)' : '3. 15-Day Payment Grace Window Ends'}
                </span>
                <strong className="text-[#141413] tabular-nums-strict">
                  {formatHearingDate(ni138Timeline.graceEnd, lang)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <span className="text-[#575752]">
                  {isHi ? '4. वाद हेतुक उत्पन्न (दिन 16)' : '4. Cause of Action Arises (Day 16)'}
                </span>
                <strong className="text-[#14532D] tabular-nums-strict">
                  {formatHearingDate(ni138Timeline.causeOfAction, lang)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <div className="font-semibold text-[#8C1D18]">
                    {isHi ? '5. परिवाद अंतिम तिथि (1 कैलेंडर माह — Sec. 142)' : '5. Complaint Deadline (1 Calendar Month — Econ Antri SC)'}
                  </div>
                  {ni138Timeline.complaintRolled && (
                    <div className="text-xs text-[#8C1D18]">Adjusted: {ni138Timeline.complaintRolled}</div>
                  )}
                </div>
                <strong className="rounded-[3px] bg-[#FDF3F2] px-2 py-0.5 text-[#8C1D18] tabular-nums-strict">
                  {formatHearingDate(ni138Timeline.complaintDeadline, lang)}
                </strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadIcsReminder({
                  uid: `ni138_complaint_${ni138Timeline.complaintDeadline}`,
                  title: 'Sec. 138 NI Act Complaint Filing Deadline (Sec. 142)',
                  dateIso: ni138Timeline.complaintDeadline,
                  description: `Cause of Action: ${ni138Timeline.causeOfAction}. 1 calendar month excludes cause-of-action day per Econ Antri Ltd. v. Rom Industries Ltd.`,
                })
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#141413] hover:border-[#141413]"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>{isHi ? 'अंतिम तिथि अलार्म (.ics)' : 'Save Deadline Alarm (.ics)'}</span>
            </button>
          </div>
        </div>
      )}

      {/* PANEL 4: MP & UP AD-VALOREM COURT FEE ESTIMATOR */}
      {activeTab === 'court_fee' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 border-y border-[#E4E4DF] py-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-[#141413]" />
                <h2 className="text-sm font-semibold text-[#141413]">
                  {isHi ? 'दीवानी न्यायशुल्क अनुमान (Ad-Valorem)' : 'Ad-Valorem Court Fee'}
                </h2>
              </div>
              <div className="inline-flex rounded-[3px] border border-[#D1D1CA] bg-[#F7F7F5] p-0.5 text-xs">
                {(['MP', 'UP'] as HolidayState[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFeeState(st)}
                    className={`rounded-[3px] px-2.5 py-1 font-semibold ${
                      feeState === st ? 'bg-white text-[#141413] shadow-xs' : 'text-[#575752]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="suit-val" className="text-xs font-medium text-[#3A3A36]">
                {isHi ? 'वाद का मूल्यांकन (INR)' : 'Civil Suit Valuation (INR)'}
              </label>
              <input
                id="suit-val"
                type="number"
                min={0}
                step={1000}
                value={suitValueRaw}
                onChange={(e) => setSuitValueRaw(e.target.value)}
                className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-3 py-2 text-sm tabular-nums-strict"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[50000, 100000, 250000, 500000, 1000000, 2500000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSuitValueRaw(String(preset))}
                  className="rounded-[3px] border border-[#E4E4DF] bg-[#F7F7F5] px-2.5 py-1.5 text-xs font-medium text-[#3A3A36] tabular-nums-strict hover:border-[#141413]"
                >
                  ₹{preset.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          <div className="vd-glass space-y-4 rounded-md p-5 lg:col-span-7">
            <div className="border-b border-[#E4E4DF] pb-3">
              <div className="text-xs text-[#6E6E68]">
                {isHi ? `अनुमानित ${feeState} न्यायशुल्क` : `Estimated ${feeState} Court Fee Payable`}
              </div>
              <div className="mt-1 text-3xl font-semibold tracking-tight text-[#141413] tabular-nums-strict">
                ₹{courtFeeResult.fee.toLocaleString('en-IN')}
              </div>
            </div>

            <p className="text-xs text-[#3A3A36]">
              {isHi ? courtFeeResult.slabNoteHi : courtFeeResult.slabNoteEn}
            </p>

            <p className="border-t border-[#E4E4DF] pt-3 text-xs leading-relaxed text-[#6E6E68]">
              {isHi
                ? 'अस्वीकरण: ई-स्टाम्प / कोर्ट फीस चस्पा करने से पूर्व जिला न्यायालय नाजरात या राज्य अधिनियम की नवीनतम अनुसूची से पुष्टि अवश्य करें।'
                : 'Procedural Reference Only: Verify exact stamp value with the District Court Nazarat or current State Court Fees Act notification before purchasing e-Court Fee stamps.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
