import React, { useMemo, useState } from 'react';
import { Calculator, Clock, IndianRupee, Scale, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { formatHearingDate, getTodayIso } from '../utils/whatsapp';

type CalcTab = 'default_bail' | 'limitation' | 'mp_court_fee';

type LimitationPresetId =
  | 'ni_138'
  | 'civil_appeal_dj'
  | 'crim_appeal_sessions'
  | 'revision_90'
  | 'hc_appeal_90'
  | 'money_suit_3y';

function addDaysIso(baseIso: string, days: number): string {
  if (!baseIso) return '';
  const d = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addYearsIso(baseIso: string, years: number): string {
  if (!baseIso) return '';
  const d = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setFullYear(d.getFullYear() + years);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function diffDays(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00`).getTime();
  const b = new Date(`${toIso}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.floor((b - a) / (1000 * 60 * 60 * 24));
}

/**
 * Deterministic MP Ad-Valorem Court Fee Schedule Estimator
 * (Based on Madhya Pradesh Court Fees Act Schedule I ad-valorem slabs,
 * with statutory ₹1,50,000 ceiling under MP Amendment).
 */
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
  if (amount <= 50000) {
    fee = Math.ceil(amount * 0.12);
  } else if (amount <= 100000) {
    fee = 6000 + Math.ceil((amount - 50000) * 0.1);
  } else if (amount <= 500000) {
    fee = 11000 + Math.ceil((amount - 100000) * 0.08);
  } else if (amount <= 1000000) {
    fee = 43000 + Math.ceil((amount - 500000) * 0.06);
  } else {
    fee = 73000 + Math.ceil((amount - 1000000) * 0.04);
  }

  const maxCap = 150000;
  const capped = fee > maxCap;
  if (capped) fee = maxCap;

  return {
    fee,
    capped,
    slabNoteEn: capped
      ? 'Reached Madhya Pradesh statutory maximum ad-valorem court fee ceiling (₹1,50,000).'
      : 'Computed across progressive MP ad-valorem civil valuation slabs (12% → 10% → 8% → 6% → 4%).',
    slabNoteHi: capped
      ? 'मध्य प्रदेश विधिक अधिकतम न्यायशुल्क सीमा (₹1,50,000) लागू।'
      : 'मध्य प्रदेश दीवानी मूल्यांकन स्लैब (12% → 10% → 8% → 6% → 4%) के अनुसार अनुमानित।',
  };
}

export const CalculatorsModule: React.FC = () => {
  const { lang } = useI18n();
  const isHi = lang === 'hi';
  const todayIso = getTodayIso();

  const [activeTab, setActiveTab] = useState<CalcTab>('default_bail');

  // 1. Default Bail state (Sec. 187(3) BNSS / formerly 167(2) CrPC)
  const [remandDate, setRemandDate] = useState<string>(() => addDaysIso(todayIso, -45));
  const [bailWindow, setBailWindow] = useState<60 | 90>(60);

  // 2. Limitation / 138 NI Act state
  const [limitationPreset, setLimitationPreset] = useState<LimitationPresetId>('ni_138');
  const [triggerDate, setTriggerDate] = useState<string>(todayIso);
  const [noticeServedDate, setNoticeServedDate] = useState<string>(() => addDaysIso(todayIso, 5));

  // 3. MP Court Fee state
  const [suitValueRaw, setSuitValueRaw] = useState<string>('250000');

  const bailResult = useMemo(() => {
    const elapsed = diffDays(remandDate, todayIso);
    const statutoryDate = addDaysIso(remandDate, bailWindow);
    const remaining = bailWindow - elapsed;
    const eligible = elapsed >= bailWindow;
    return { elapsed, statutoryDate, remaining, eligible };
  }, [remandDate, bailWindow, todayIso]);

  const ni138Timeline = useMemo(() => {
    const noticeDeadline = addDaysIso(triggerDate, 30);
    const graceEnd = addDaysIso(noticeServedDate, 15);
    const causeOfAction = addDaysIso(noticeServedDate, 16);
    const complaintDeadline = addDaysIso(causeOfAction, 30);
    return { noticeDeadline, graceEnd, causeOfAction, complaintDeadline };
  }, [triggerDate, noticeServedDate]);

  const generalLimitation = useMemo(() => {
    switch (limitationPreset) {
      case 'civil_appeal_dj':
        return {
          deadline: addDaysIso(triggerDate, 30),
          article: 'Article 116(b), Limitation Act, 1963',
          periodLabelEn: '30 Days from Date of Decree / Order',
          periodLabelHi: 'डिक्री / आदेश दिनांक से 30 दिन',
        };
      case 'crim_appeal_sessions':
        return {
          deadline: addDaysIso(triggerDate, 30),
          article: 'Article 115(b)(ii), Limitation Act, 1963',
          periodLabelEn: '30 Days from Date of Sentence / Order',
          periodLabelHi: 'दण्डादेश / आदेश दिनांक से 30 दिन',
        };
      case 'revision_90':
        return {
          deadline: addDaysIso(triggerDate, 90),
          article: 'Article 131, Limitation Act, 1963',
          periodLabelEn: '90 Days from Date of Impugned Order',
          periodLabelHi: 'आक्षेपित आदेश दिनांक से 90 दिन',
        };
      case 'hc_appeal_90':
        return {
          deadline: addDaysIso(triggerDate, 90),
          article: 'Article 116(a), Limitation Act, 1963',
          periodLabelEn: '90 Days to High Court (MP High Court)',
          periodLabelHi: 'उच्च न्यायालय में अपील हेतु 90 दिन',
        };
      case 'money_suit_3y':
        return {
          deadline: addYearsIso(triggerDate, 3),
          article: 'Articles 19–21, Limitation Act, 1963',
          periodLabelEn: '3 Years from Date of Loan / Cause of Action',
          periodLabelHi: 'ऋण / वाद हेतुक दिनांक से 3 वर्ष',
        };
      default:
        return null;
    }
  }, [limitationPreset, triggerDate]);

  const mpFeeResult = useMemo(() => {
    const num = Number(suitValueRaw.replace(/,/g, ''));
    return estimateMpAdValoremFee(num);
  }, [suitValueRaw]);

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="border-b border-[#E4E4DF] pb-4">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#141413]">
          {isHi ? 'विधिक गणना उपकरण (ऑफ़लाइन)' : 'Courtroom Calculators'}
        </h1>
        <p className="mt-0.5 text-sm text-[#575752]">
          {isHi
            ? 'डिफ़ॉल्ट जमानत (धारा 187(3) BNSS), परिसीमा अवधि (138 NI Act / अपील) एवं म.प्र. दीवानी न्यायशुल्क अनुमान।'
            : 'Deterministic offline tools for Default Bail (Sec. 187(3) BNSS), Limitation Act / Sec. 138 NI Act deadlines, and MP ad-valorem court fees.'}
        </p>
      </div>

      {/* Tab Bar */}
      <div
        key={activeTab}
        role="tablist"
        aria-label="Calculator type"
        className="vd-squash-pop flex w-full overflow-x-auto rounded-md border border-[#E4E4DF] bg-[#F7F7F5] p-1 sm:inline-flex sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          data-no-magnet="true"
          aria-selected={activeTab === 'default_bail'}
          onClick={() => setActiveTab('default_bail')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded px-3.5 py-2 text-xs font-medium transition-colors ${
            activeTab === 'default_bail'
              ? 'bg-white font-semibold text-[#141413] shadow-xs'
              : 'text-[#6E6E68] hover:text-[#141413]'
          }`}
        >
          <Scale className="h-3.5 w-3.5" />
          <span>{isHi ? 'डिफ़ॉल्ट जमानत (187 BNSS)' : 'Default Bail (187 BNSS)'}</span>
        </button>

        <button
          type="button"
          role="tab"
          data-no-magnet="true"
          aria-selected={activeTab === 'limitation'}
          onClick={() => setActiveTab('limitation')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded px-3.5 py-2 text-xs font-medium transition-colors ${
            activeTab === 'limitation'
              ? 'bg-white font-semibold text-[#141413] shadow-xs'
              : 'text-[#6E6E68] hover:text-[#141413]'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span>{isHi ? 'परिसीमा व 138 NI Act' : 'Limitation & 138 NI Act'}</span>
        </button>

        <button
          type="button"
          role="tab"
          data-no-magnet="true"
          aria-selected={activeTab === 'mp_court_fee'}
          onClick={() => setActiveTab('mp_court_fee')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded px-3.5 py-2 text-xs font-medium transition-colors ${
            activeTab === 'mp_court_fee'
              ? 'bg-white font-semibold text-[#141413] shadow-xs'
              : 'text-[#6E6E68] hover:text-[#141413]'
          }`}
        >
          <IndianRupee className="h-3.5 w-3.5" />
          <span>{isHi ? 'म.प्र. कोर्ट फीस अनुमान' : 'MP Ad-Valorem Court Fee'}</span>
        </button>
      </div>

      {/* PANEL 1: DEFAULT BAIL CALCULATOR */}
      {activeTab === 'default_bail' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 border-y border-[#E4E4DF] py-5 lg:col-span-6">
            <div>
              <h2 className="text-sm font-semibold text-[#141413]">
                {isHi
                  ? 'धारा 187(3) BNSS (पूर्व 167(2) CrPC) डिफ़ॉल्ट जमानत गणना'
                  : 'Section 187(3) BNSS (Formerly 167(2) CrPC) Default Bail'}
              </h2>
              <p className="mt-1 text-xs text-[#6E6E68]">
                {isHi
                  ? 'प्रथम न्यायिक अभिरक्षा (First Remand) दिनांक दर्ज करें। आरोप-पत्र (Charge-sheet) समय पर प्रस्तुत न होने पर विधिक जमानत तिथि ज्ञात करें।'
                  : 'Enter the date of first judicial remand to compute the exact indefeasible statutory default bail date if no charge-sheet is filed.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="calc-remand-date" className="text-xs font-medium text-[#3A3A36]">
                {isHi ? 'प्रथम रिमांड / गिरफ्तारी दिनांक' : 'Date of First Judicial Remand'}
              </label>
              <input
                id="calc-remand-date"
                type="date"
                value={remandDate}
                onChange={(e) => setRemandDate(e.target.value)}
                className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict focus:border-[#141413] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#3A3A36]">
                {isHi ? 'अपराध की श्रेणी एवं अवधि' : 'Statutory Investigation Period'}
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setBailWindow(60)}
                  className={`rounded border px-3 py-2.5 text-left text-xs transition-colors ${
                    bailWindow === 60
                      ? 'border-[#222220] bg-[#F7F7F5] font-semibold text-[#141413]'
                      : 'border-[#E4E4DF] bg-white text-[#575752] hover:border-[#8A8A82]'
                  }`}
                >
                  <div className="tabular-nums-strict font-semibold">60 {isHi ? 'दिन' : 'Days'}</div>
                  <div className="mt-0.5 text-[11px] font-normal text-[#6E6E68]">
                    {isHi ? 'अन्य अपराध (10 वर्ष से कम कारावास)' : 'Other offences (under 10 years)'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setBailWindow(90)}
                  className={`rounded border px-3 py-2.5 text-left text-xs transition-colors ${
                    bailWindow === 90
                      ? 'border-[#222220] bg-[#F7F7F5] font-semibold text-[#141413]'
                      : 'border-[#E4E4DF] bg-white text-[#575752] hover:border-[#8A8A82]'
                  }`}
                >
                  <div className="tabular-nums-strict font-semibold">90 {isHi ? 'दिन' : 'Days'}</div>
                  <div className="mt-0.5 text-[11px] font-normal text-[#6E6E68]">
                    {isHi ? 'मृत्युदण्ड, आजीवन या 10+ वर्ष कारावास' : 'Death, life, or 10+ years imprisonment'}
                  </div>
                </button>
              </div>
            </div>
          </div>

          <div className="vd-glass rounded-md p-5 lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4E4DF] pb-3">
              <span className="text-xs font-semibold text-[#575752]">
                {isHi ? 'गणना परिणाम' : 'Statutory Result'}
              </span>
              {bailResult.eligible ? (
                <span className="inline-flex items-center gap-1 rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[11px] font-semibold text-[#166534]">
                  <CheckCircle2 className="h-3 w-3" />
                  {isHi ? 'डिफ़ॉल्ट जमानत पात्र' : 'Eligible for Default Bail'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                  <AlertCircle className="h-3 w-3" />
                  {bailResult.remaining} {isHi ? 'दिन शेष' : 'days remaining'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] text-[#6E6E68]">
                  {isHi ? 'डिफ़ॉल्ट जमानत पात्रता दिनांक' : 'Statutory Bail Date'}
                </div>
                <div className="mt-1 text-lg font-semibold text-[#141413] tabular-nums-strict">
                  {formatHearingDate(bailResult.statutoryDate, lang)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6E6E68]">
                  {isHi ? 'अब तक अभिरक्षा अवधि' : 'Custody Days Elapsed'}
                </div>
                <div className="mt-1 text-lg font-semibold text-[#141413] tabular-nums-strict">
                  {Math.max(0, bailResult.elapsed)} / {bailWindow} {isHi ? 'दिन' : 'days'}
                </div>
              </div>
            </div>

            <p className="border-t border-[#E4E4DF] pt-3 text-[11px] leading-relaxed text-[#6E6E68]">
              {isHi
                ? 'संदर्भ नियम: धारा 187(3) BNSS (पूर्व 167(2) CrPC) के अंतर्गत यदि निर्धारित 60/90 दिनों में चालान पेश न हो, तो अभियुक्त को अविच्छेद्य (indefeasible) जमानत अधिकार प्राप्त होता है। स्थानीय अवकाश एवं रिमांड आदेश की तिथि अवश्य जाँचें।'
                : 'Reference: Under Sec. 187(3) BNSS (formerly Sec. 167(2) CrPC), the accused accrues an indefeasible right to default bail upon expiry of 60/90 days without a charge-sheet. Always verify first remand endorsement and local court holidays.'}
            </p>
          </div>
        </div>
      )}

      {/* PANEL 2: LIMITATION ACT & 138 NI ACT */}
      {activeTab === 'limitation' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 border-y border-[#E4E4DF] py-5 lg:col-span-5">
            <div className="space-y-1.5">
              <label htmlFor="lim-preset" className="text-xs font-medium text-[#3A3A36]">
                {isHi ? 'कार्यवाही का प्रकार चुनें' : 'Select Proceeding / Statute'}
              </label>
              <select
                id="lim-preset"
                value={limitationPreset}
                onChange={(e) => setLimitationPreset(e.target.value as LimitationPresetId)}
                className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413]"
              >
                <option value="ni_138">
                  {isHi ? 'धारा 138 NI Act — चेक बाउंस समय-सारिणी' : 'Sec. 138 NI Act — Cheque Dishonour Timeline'}
                </option>
                <option value="civil_appeal_dj">
                  {isHi ? 'दीवानी अपील (जिला न्यायाधीश — 30 दिन)' : 'Civil Appeal to District Judge (30 Days)'}
                </option>
                <option value="crim_appeal_sessions">
                  {isHi ? 'आपराधिक अपील (सत्र न्यायालय — 30 दिन)' : 'Criminal Appeal to Sessions Court (30 Days)'}
                </option>
                <option value="revision_90">
                  {isHi ? 'पुनरीक्षण याचिका / Revision (90 दिन)' : 'Criminal / Civil Revision (90 Days)'}
                </option>
                <option value="hc_appeal_90">
                  {isHi ? 'उच्च न्यायालय अपील (90 दिन)' : 'Appeal to High Court (90 Days)'}
                </option>
                <option value="money_suit_3y">
                  {isHi ? 'धन वसूली दीवानी वाद (3 वर्ष)' : 'Civil Money Recovery Suit (3 Years)'}
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lim-trigger" className="text-xs font-medium text-[#3A3A36]">
                {limitationPreset === 'ni_138'
                  ? isHi
                    ? 'बैंक रिटर्न मेमो प्राप्त होने की दिनांक'
                    : 'Cheque Return Memo Receipt Date'
                  : isHi
                    ? 'आदेश / डिक्री / वाद-हेतुक दिनांक'
                    : 'Date of Order / Decree / Cause of Action'}
              </label>
              <input
                id="lim-trigger"
                type="date"
                value={triggerDate}
                onChange={(e) => {
                  setTriggerDate(e.target.value);
                  if (limitationPreset === 'ni_138') {
                    setNoticeServedDate(addDaysIso(e.target.value, 5));
                  }
                }}
                className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict"
              />
            </div>

            {limitationPreset === 'ni_138' && (
              <div className="space-y-1.5">
                <label htmlFor="lim-notice-served" className="text-xs font-medium text-[#3A3A36]">
                  {isHi
                    ? 'विधिक नोटिस तामीली (Delivery) दिनांक'
                    : 'Demand Notice Service / Delivery Date'}
                </label>
                <input
                  id="lim-notice-served"
                  type="date"
                  value={noticeServedDate}
                  onChange={(e) => setNoticeServedDate(e.target.value)}
                  className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict"
                />
              </div>
            )}
          </div>

          <div className="vd-glass rounded-md p-5 lg:col-span-7 space-y-4">
            {limitationPreset === 'ni_138' ? (
              <>
                <h2 className="border-b border-[#E4E4DF] pb-2.5 text-sm font-semibold text-[#141413]">
                  {isHi
                    ? 'धारा 138 व 142 NI Act — अनिवार्य विधिक समय-सीमा'
                    : 'Sec. 138 & 142 NI Act Mandatory Statutory Timeline'}
                </h2>
                <div className="divide-y divide-[#E4E4DF]">
                  <div className="flex items-center justify-between py-2.5 text-xs">
                    <span className="text-[#575752]">
                      {isHi ? '1. विधिक मांग नोटिस भेजने की अंतिम तिथि (30 दिन)' : '1. Last Date to Issue Demand Notice (30d)'}
                    </span>
                    <strong className="text-[#141413] tabular-nums-strict">
                      {formatHearingDate(ni138Timeline.noticeDeadline, lang)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between py-2.5 text-xs">
                    <span className="text-[#575752]">
                      {isHi ? '2. भुगतान प्रतीक्षा अवधि समाप्त (15 दिन)' : '2. 15-Day Statutory Payment Window Ends'}
                    </span>
                    <strong className="text-[#141413] tabular-nums-strict">
                      {formatHearingDate(ni138Timeline.graceEnd, lang)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between py-2.5 text-xs">
                    <span className="text-[#575752]">
                      {isHi ? '3. परिवाद हेतुक उत्पन्न (Cause of Action)' : '3. Cause of Action Arises (Day 16)'}
                    </span>
                    <strong className="text-[#166534] tabular-nums-strict">
                      {formatHearingDate(ni138Timeline.causeOfAction, lang)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between py-2.5 text-xs">
                    <span className="font-semibold text-[#991B1B]">
                      {isHi ? '4. परिवाद प्रस्तुत करने की अंतिम तिथि (1 माह / 30 दिन)' : '4. Last Date to File 138 Complaint (30d)'}
                    </span>
                    <strong className="rounded bg-[#FEF2F2] px-2 py-0.5 text-[#991B1B] tabular-nums-strict">
                      {formatHearingDate(ni138Timeline.complaintDeadline, lang)}
                    </strong>
                  </div>
                </div>
              </>
            ) : generalLimitation ? (
              <>
                <div className="border-b border-[#E4E4DF] pb-3">
                  <div className="text-xs font-medium text-[#6E6E68]">{generalLimitation.article}</div>
                  <div className="mt-0.5 text-sm font-semibold text-[#141413]">
                    {isHi ? generalLimitation.periodLabelHi : generalLimitation.periodLabelEn}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#6E6E68]">
                    {isHi ? 'प्रस्तुति की अंतिम संभावित दिनांक' : 'Computed Filing Deadline'}
                  </div>
                  <div className="mt-1 text-2xl font-semibold text-[#141413] tabular-nums-strict">
                    {formatHearingDate(generalLimitation.deadline, lang)}
                  </div>
                </div>
                <p className="border-t border-[#E4E4DF] pt-3 text-[11px] text-[#6E6E68]">
                  {isHi
                    ? 'नोट: प्रमाणित प्रतिलिपि (नकल) प्राप्त करने में लगा समय धारा 12(2) परिसीमा अधिनियम के अंतर्गत अपवर्जित (exclude) किया जाता है।'
                    : 'Note: Time requisite for obtaining a certified copy of the decree/order is excluded under Section 12(2) of the Limitation Act, 1963.'}
                </p>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* PANEL 3: MP AD-VALOREM COURT FEE ESTIMATOR */}
      {activeTab === 'mp_court_fee' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 border-y border-[#E4E4DF] py-5 lg:col-span-5">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#222220]" />
              <h2 className="text-sm font-semibold text-[#141413]">
                {isHi ? 'मध्य प्रदेश दीवानी न्यायशुल्क (Ad-Valorem)' : 'Madhya Pradesh Ad-Valorem Court Fee'}
              </h2>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mp-suit-val" className="text-xs font-medium text-[#3A3A36]">
                {isHi ? 'वाद का मूल्यांकन (रुपये में / INR)' : 'Civil Suit Valuation (INR)'}
              </label>
              <input
                id="mp-suit-val"
                type="number"
                min={0}
                step={1000}
                value={suitValueRaw}
                onChange={(e) => setSuitValueRaw(e.target.value)}
                className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict focus:border-[#141413] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[50000, 100000, 250000, 500000, 1000000, 2500000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSuitValueRaw(String(preset))}
                  className="rounded border border-[#E4E4DF] bg-[#F7F7F5] px-2 py-1 text-[11px] font-medium text-[#3A3A36] tabular-nums-strict hover:border-[#222220]"
                >
                  ₹{preset.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          <div className="vd-glass rounded-md p-5 lg:col-span-7 space-y-4">
            <div className="border-b border-[#E4E4DF] pb-3">
              <div className="text-xs text-[#6E6E68]">
                {isHi ? 'अनुमानित म.प्र. न्यायशुल्क (Ad-Valorem Fee)' : 'Estimated MP Court Fee Payable'}
              </div>
              <div className="mt-1 text-3xl font-semibold tracking-tight text-[#141413] tabular-nums-strict">
                ₹{mpFeeResult.fee.toLocaleString('en-IN')}
              </div>
            </div>

            <p className="text-xs text-[#3A3A36]">
              {isHi ? mpFeeResult.slabNoteHi : mpFeeResult.slabNoteEn}
            </p>

            <p className="border-t border-[#E4E4DF] pt-3 text-[11px] leading-relaxed text-[#6E6E68]">
              {isHi
                ? 'अस्वीकरण: यह केवल त्वरित प्रक्रियात्मक अनुमान है। ई-स्टाम्प / कोर्ट फीस चस्पा करने से पूर्व जिला न्यायालय नाजरात या म.प्र. न्यायालय शुल्क अधिनियम की नवीनतम अनुसूची से पुष्टि अवश्य करें।'
                : 'Procedural Reference Only: Verify exact stamp value with the District Court Nazarat or current MP Court Fees Act notification before purchasing e-Court Fee stamps.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
