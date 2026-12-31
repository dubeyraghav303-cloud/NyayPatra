import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  IndianRupee,
  Plus,
  Trash2,
  MessageCircle,
  Copy,
  Check,
  Receipt,
  Printer,
  X,
  Download,
} from 'lucide-react';
import type { AdvocateProfile, CaseRecord } from '../types/models';
import { loadFeeEntries, saveFeeEntries, type FeeLedgerEntry } from '../db/fees';
import { useI18n } from '../i18n/I18nContext';
import { BilingualInput } from '../components/BilingualInput';
import { buildWhatsAppUrl, formatHearingDate, getTodayIso } from '../utils/whatsapp';
import { deleteFeeEntryFromFirestore, syncFeeEntryToFirestore } from '../firebase/sync';

interface FeeLedgerModuleProps {
  cases: CaseRecord[];
  profile: AdvocateProfile;
  authUid?: string | null;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

function getRepresentedClient(c: CaseRecord | null, isHi: boolean): string {
  if (!c) return '';
  if (c.representing_side === 'respondent') {
    return isHi ? c.respondent_hi || c.respondent_en : c.respondent_en || c.respondent_hi;
  }
  // Smart safety check: if representing_side isn't set and petitioner is State/Govt, default to respondent!
  const petEn = c.petitioner_en || '';
  if (!c.representing_side && /\bstate of\b|\bunion of india\b|\bshasan\b|राज्य|शासन/i.test(petEn + ' ' + c.petitioner_hi)) {
    return isHi ? c.respondent_hi || c.respondent_en : c.respondent_en || c.respondent_hi;
  }
  return isHi ? c.petitioner_hi || c.petitioner_en : c.petitioner_en || c.petitioner_hi;
}

function generateReceiptNo(existing: FeeLedgerEntry[]): string {
  const year = new Date().getFullYear();
  const count = existing.filter((e) => e.entry_type === 'received').length + 1;
  return `NP-${year}-${String(count).padStart(3, '0')}`;
}

export const FeeLedgerModule: React.FC<FeeLedgerModuleProps> = ({
  cases,
  profile,
  authUid,
  notify,
}) => {
  const { lang } = useI18n();
  const isHi = lang === 'hi';

  const [entries, setEntries] = useState<FeeLedgerEntry[]>(() => loadFeeEntries());
  // Default to '' (All Registered Matters) so pending balances are immediately visible!
  const [selectedCaseId, setSelectedCaseId] = useState<string>('');
  const [unpaidOnly, setUnpaidOnly] = useState(false);

  const [entryType, setEntryType] = useState<FeeLedgerEntry['entry_type']>('received');
  const [paymentMode, setPaymentMode] = useState<NonNullable<FeeLedgerEntry['payment_mode']>>('upi');
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [payerOverride, setPayerOverride] = useState<string>('');
  const [amountRaw, setAmountRaw] = useState<string>('');
  const [entryDate, setEntryDate] = useState<string>(getTodayIso());
  const [note, setNote] = useState<string>('');
  const [copiedReminder, setCopiedReminder] = useState(false);

  const [receiptEntry, setReceiptEntry] = useState<FeeLedgerEntry | null>(null);
  const receiptDialogRef = useRef<HTMLDialogElement>(null);

  const [pendingDelete, setPendingDelete] = useState<FeeLedgerEntry | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (receiptEntry) receiptDialogRef.current?.showModal();
  }, [receiptEntry]);

  useEffect(() => {
    if (pendingDelete) deleteDialogRef.current?.showModal();
  }, [pendingDelete]);

  const selectedCase = cases.find((c) => String(c.id) === selectedCaseId) ?? null;

  useEffect(() => {
    if (selectedCase) {
      setPayerOverride(getRepresentedClient(selectedCase, isHi));
    } else {
      setPayerOverride('');
    }
  }, [selectedCase, isHi]);

  const caseEntries = useMemo(() => {
    if (!selectedCase) return entries;
    return entries.filter((e) => e.case_id === selectedCase.id);
  }, [entries, selectedCase]);

  const caseBalanceMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const c of cases) {
      const list = entries.filter((e) => e.case_id === c.id);
      let agreed = 0;
      let received = 0;
      let expenses = 0;
      for (const e of list) {
        if (e.entry_type === 'agreed') agreed += e.amount;
        else if (e.entry_type === 'received') received += e.amount;
        else expenses += e.amount;
      }
      map.set(c.id, Math.max(0, agreed + expenses - received));
    }
    return map;
  }, [cases, entries]);

  const summary = useMemo(() => {
    let agreed = 0;
    let received = 0;
    let expenses = 0;
    for (const item of caseEntries) {
      if (item.entry_type === 'agreed') agreed += item.amount;
      else if (item.entry_type === 'received') received += item.amount;
      else if (item.entry_type === 'expense') expenses += item.amount;
    }
    const balance = Math.max(0, agreed + expenses - received);
    return { agreed, received, expenses, balance };
  }, [caseEntries]);

  const visibleEntries = useMemo(() => {
    if (!unpaidOnly) return caseEntries;
    return caseEntries.filter((e) => (caseBalanceMap.get(e.case_id) ?? 0) > 0);
  }, [caseEntries, unpaidOnly, caseBalanceMap]);

  const BILLING_STAGE_PRESETS: Array<{ label: string; type: FeeLedgerEntry['entry_type'] }> = isHi
    ? [
        { label: 'प्रति पेशी शुल्क', type: 'received' },
        { label: 'फाइलिंग शुल्क', type: 'received' },
        { label: 'जमानत चरण शुल्क', type: 'received' },
        { label: 'साक्ष्य / जिरह शुल्क', type: 'received' },
        { label: 'अंतिम बहस शुल्क', type: 'received' },
        { label: 'नकल / स्टाम्प खर्च', type: 'expense' },
      ]
    : [
        { label: 'Per Appearance (Peshi)', type: 'received' },
        { label: 'Filing Stage Fee', type: 'received' },
        { label: 'Bail Stage Fee', type: 'received' },
        { label: 'Evidence / Cross Fee', type: 'received' },
        { label: 'Final Arguments Fee', type: 'received' },
        { label: 'Nakal / Stamp Expense', type: 'expense' },
      ];

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) {
      notify(isHi ? 'कृपया पहले एक प्रकरण चुनें।' : 'Please select a specific case to add an entry.', 'warning');
      return;
    }
    const amt = Math.round(Number(amountRaw));
    if (!Number.isFinite(amt) || amt <= 0) {
      notify(isHi ? 'कृपया सही राशि दर्ज करें।' : 'Please enter a valid positive amount.', 'warning');
      return;
    }

    const clientName = payerOverride.trim() || getRepresentedClient(selectedCase, isHi);
    const receiptNo = entryType === 'received' ? generateReceiptNo(entries) : undefined;

    const newEntry: FeeLedgerEntry = {
      id: `fee_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      case_id: selectedCase.id,
      case_number: selectedCase.case_number,
      client_name: clientName,
      client_phone: selectedCase.client_phone || '',
      entry_type: entryType,
      amount: amt,
      description:
        note.trim() ||
        (entryType === 'agreed'
          ? isHi ? 'तय अधिवक्ता शुल्क' : 'Agreed professional fee'
          : entryType === 'received'
            ? isHi ? 'प्राप्त शुल्क किश्त' : 'Fee installment received'
            : isHi ? 'नकल / फाइलिंग खर्च' : 'Court / Nakal / Filing expense'),
      entry_date: entryDate || getTodayIso(),
      payment_mode: entryType === 'received' ? paymentMode : undefined,
      payment_ref: entryType === 'received' && paymentRef.trim() ? paymentRef.trim() : undefined,
      receipt_no: receiptNo,
      created_at: new Date().toISOString(),
    };

    const next = [newEntry, ...entries];
    setEntries(next);
    saveFeeEntries(next);
    setAmountRaw('');
    setNote('');
    setPaymentRef('');

    if (authUid) {
      void syncFeeEntryToFirestore(authUid, newEntry);
    }

    notify(
      isHi
        ? `₹${amt.toLocaleString('en-IN')} की प्रविष्टि सहेजी गई।`
        : `Recorded ₹${amt.toLocaleString('en-IN')} in fee ledger.`,
      'success',
    );
  };

  const confirmDeleteEntry = () => {
    if (!pendingDelete) return;
    const id = pendingDelete.id;
    const next = entries.filter((item) => item.id !== id);
    setEntries(next);
    saveFeeEntries(next);
    if (authUid) {
      void deleteFeeEntryFromFirestore(authUid, id);
    }
    deleteDialogRef.current?.close();
    setPendingDelete(null);
    notify(isHi ? 'प्रविष्टि हटाई गई।' : 'Entry removed from fee ledger.', 'info');
  };

  const handleExportCaCsv = () => {
    const header = [
      'Date',
      'ReceiptNo',
      'CaseNumber',
      'Client',
      'Type',
      'AmountINR',
      'PaymentMode',
      'Reference',
      'Description',
    ];
    const esc = (s: string | number | undefined) =>
      `"${String(s ?? '').replace(/"/g, '""')}"`;
    const rows = entries.map((e) =>
      [
        e.entry_date,
        e.receipt_no || '',
        e.case_number,
        e.client_name,
        e.entry_type,
        e.amount,
        e.payment_mode || '',
        e.payment_ref || '',
        e.description,
      ]
        .map(esc)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NyayPatra_FeeLedger_CA_${getTodayIso()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(isHi ? 'CA / ITR-44ADA CSV डाउनलोड हुई।' : 'Exported CA-ready CSV (ITR-44ADA).', 'success');
  };

  const buildFeeReminderText = (): string => {
    if (!selectedCase) return '';
    const advName = isHi ? profile.full_name_hi || profile.full_name_en : profile.full_name_en;
    const balanceStr = `₹${summary.balance.toLocaleString('en-IN')}`;
    if (isHi) {
      return `नमस्कार,\n\nप्रकरण क्रमांक ${selectedCase.case_number} (${selectedCase.court_name_hi || selectedCase.court_name_en}) के संबंध में आपका शेष अधिवक्ता शुल्क / न्यायालयीन व्यय ${balanceStr} लंबित है।\n\nकृपया आगामी पेशी से पूर्व भुगतान करने का कष्ट करें।\n\nसादर,\n${advName}\n(${profile.bar_council_no})`;
    }
    return `Namaste,\n\nRegarding Case No. ${selectedCase.case_number} (${selectedCase.court_name_en}), a balance professional fee / court expense of ${balanceStr} is currently due.\n\nKindly arrange settlement prior to the upcoming hearing date.\n\nRegards,\n${advName}\n(${profile.bar_council_no})`;
  };

  const buildReceiptText = (item: FeeLedgerEntry): string => {
    const advName = isHi ? profile.full_name_hi || profile.full_name_en : profile.full_name_en;
    const rcptNo = item.receipt_no || item.id.replace('fee_', 'RCP-').slice(0, 14).toUpperCase();
    const bal = caseBalanceMap.get(item.case_id) ?? 0;
    const modeLabel = (item.payment_mode || 'cash').toUpperCase();
    if (isHi) {
      return `प्राप्ति रसीद (${rcptNo})\nदिनांक: ${formatHearingDate(item.entry_date, 'hi')}\nप्रकरण क्र.: ${item.case_number}\nपक्षकार: ${item.client_name}\nप्राप्त राशि: ₹${item.amount.toLocaleString('en-IN')} (${modeLabel}${item.payment_ref ? ` | Ref: ${item.payment_ref}` : ''})\nशेष बकाया: ₹${bal.toLocaleString('en-IN')}\nविवरण: ${item.description}\n\nसादर,\n${advName}\nबार काउंसिल क्र.: ${profile.bar_council_no}`;
    }
    return `PAYMENT RECEIPT (${rcptNo})\nDate: ${formatHearingDate(item.entry_date, 'en')}\nCase No.: ${item.case_number}\nReceived From: ${item.client_name}\nAmount Received: ₹${item.amount.toLocaleString('en-IN')} (${modeLabel}${item.payment_ref ? ` | Ref: ${item.payment_ref}` : ''})\nBalance Pending: ₹${bal.toLocaleString('en-IN')}\nTowards: ${item.description}\n\nRegards,\n${advName}\nBar Council No.: ${profile.bar_council_no}`;
  };

  const handleCopyReminder = async () => {
    const msg = buildFeeReminderText();
    if (!msg) return;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedReminder(true);
      setTimeout(() => setCopiedReminder(false), 1500);
      notify(isHi ? 'रिमाइंडर कॉपी हो गया।' : 'Fee reminder message copied.', 'success');
    } catch {
      notify(isHi ? 'कॉपी नहीं हो सका।' : 'Could not copy message.', 'warning');
    }
  };

  const typeLabel = (type: FeeLedgerEntry['entry_type']) => {
    if (type === 'agreed') return isHi ? 'तय शुल्क' : 'Agreed Fee';
    if (type === 'received') return isHi ? 'प्राप्त राशि' : 'Received';
    return isHi ? 'कोर्ट खर्च' : 'Court Expense';
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Main ledger marked no-print when receipt modal is open */}
      <div className={receiptEntry ? 'no-print space-y-6' : 'space-y-6'}>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4DF] pb-4">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#141413]">
              {isHi ? 'पक्षकार शुल्क एवं व्यय खाता' : 'Client Fee Ledger'}
            </h1>
            <p className="mt-0.5 text-sm text-[#575752]">
              {isHi
                ? 'तय शुल्क, प्राप्त भुगतान, कोर्ट खर्च, भुगतान रसीद एवं CA/ITR-44ADA CSV एक्सपोर्ट।'
                : 'Track fees, payments, court expenses, branded WhatsApp receipts, and CA-ready CSV exports.'}
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={handleExportCaCsv}
              disabled={entries.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#141413] hover:border-[#141413] disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isHi ? 'CA CSV एक्सपोर्ट' : 'Export CA CSV'}</span>
            </button>
            <select
              aria-label={isHi ? 'प्रकरण चुनें' : 'Filter fee ledger by case'}
              value={selectedCaseId}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              className="h-9 flex-1 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs text-[#141413] sm:w-72 sm:flex-none"
            >
              <option value="">{isHi ? '— समस्त प्रकरण (कुल योग) —' : '— All Registered Matters —'}</option>
              {cases.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.case_number} — {isHi ? c.petitioner_hi || c.petitioner_en : c.petitioner_en} vs. {isHi ? c.respondent_hi || c.respondent_en : c.respondent_en}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Financial Summary Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[3px] border border-[#E4E4DF] bg-[#F7F7F5] p-4">
            <div className="text-xs font-medium text-[#6E6E68]">
              {isHi ? 'तय अधिवक्ता शुल्क' : 'Agreed Fee'}
            </div>
            <div className="mt-1 text-xl font-semibold text-[#141413] tabular-nums-strict">
              ₹{summary.agreed.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-[3px] border border-[#E4E4DF] bg-[#F7F7F5] p-4">
            <div className="text-xs font-medium text-[#6E6E68]">
              {isHi ? 'कुल प्राप्त (Gross)' : 'Total Received'}
            </div>
            <div className="mt-1 text-xl font-semibold text-[#14532D] tabular-nums-strict">
              ₹{summary.received.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-[3px] border border-[#E4E4DF] bg-[#F7F7F5] p-4">
            <div className="text-xs font-medium text-[#6E6E68]">
              {isHi ? 'न्यायालयीन खर्च' : 'Court Expenses'}
            </div>
            <div className="mt-1 text-xl font-semibold text-[#141413] tabular-nums-strict">
              ₹{summary.expenses.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-[3px] border border-[#E4E4DF] bg-white p-4">
            <div className="text-xs font-medium text-[#6E6E68]">
              {isHi ? 'शेष बकाया' : 'Balance Pending'}
            </div>
            <div className={`mt-1 text-xl font-semibold tabular-nums-strict ${summary.balance > 0 ? 'text-[#8C1D18]' : 'text-[#14532D]'}`}>
              ₹{summary.balance.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Add Entry Form */}
          <form onSubmit={handleAddEntry} className="vd-glass space-y-4 rounded-md p-5 lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-[#E4E4DF] pb-2.5">
              <IndianRupee className="h-4 w-4 text-[#141413]" />
              <h2 className="text-xs font-semibold text-[#141413]">
                {isHi ? 'नई शुल्क / व्यय प्रविष्टि' : 'Record Fee or Expense'}
              </h2>
            </div>

            {!selectedCase && (
              <p className="rounded-[3px] border border-[#E4E4DF] bg-[#F7F7F5] px-3 py-2 text-xs text-[#575752]">
                {isHi
                  ? 'प्रविष्टि जोड़ने के लिए ऊपर ड्रॉपडाउन से एक प्रकरण चुनें।'
                  : 'Select a specific matter from the dropdown above to record a new fee or payment.'}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="fee-type" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'प्रकार' : 'Entry Type'}
                </label>
                <select
                  id="fee-type"
                  value={entryType}
                  onChange={(e) => setEntryType(e.target.value as FeeLedgerEntry['entry_type'])}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-2.5 py-2 text-xs"
                >
                  <option value="agreed">{isHi ? 'तय शुल्क (Agreed)' : 'Agreed Fee'}</option>
                  <option value="received">{isHi ? 'प्राप्त भुगतान' : 'Payment Received'}</option>
                  <option value="expense">{isHi ? 'कोर्ट खर्च' : 'Court Expense'}</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="fee-amount" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'राशि (₹)' : 'Amount (₹)'}
                </label>
                <input
                  id="fee-amount"
                  type="number"
                  min={1}
                  required
                  value={amountRaw}
                  onChange={(e) => setAmountRaw(e.target.value)}
                  placeholder="5000"
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-2.5 py-2 text-xs tabular-nums-strict"
                />
              </div>
            </div>

            {selectedCase && (
              <div className="space-y-1">
                <label htmlFor="fee-payer" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? 'पक्षकार / भुगतानकर्ता का नाम (रसीद हेतु)' : 'Billing Client / Received From'}
                </label>
                <input
                  id="fee-payer"
                  type="text"
                  value={payerOverride}
                  onChange={(e) => setPayerOverride(e.target.value)}
                  className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-2.5 py-2 text-xs"
                />
              </div>
            )}

            {entryType === 'received' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="fee-mode" className="text-xs font-medium text-[#3A3A36]">
                    {isHi ? 'भुगतान माध्यम' : 'Payment Mode'}
                  </label>
                  <select
                    id="fee-mode"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as NonNullable<FeeLedgerEntry['payment_mode']>)}
                    className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">{isHi ? 'नकद (Cash)' : 'Cash'}</option>
                    <option value="neft">NEFT / IMPS</option>
                    <option value="cheque">{isHi ? 'चेक (Cheque)' : 'Cheque'}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="fee-ref" className="text-xs font-medium text-[#3A3A36]">
                    {isHi ? 'UTR / चेक क्र.' : 'UTR / Cheque Ref'}
                  </label>
                  <input
                    id="fee-ref"
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-2.5 py-2 text-xs tabular-nums-strict"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="fee-date" className="text-xs font-medium text-[#3A3A36]">
                {isHi ? 'दिनांक' : 'Date'}
              </label>
              <input
                id="fee-date"
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full rounded-[3px] border border-[#D1D1CA] bg-white px-2.5 py-2 text-xs tabular-nums-strict"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#6E6E68]">
                {isHi ? 'त्वरित चरण चयन' : 'Quick Stage Presets'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {BILLING_STAGE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setNote(preset.label);
                      setEntryType(preset.type);
                    }}
                    className="min-h-[32px] rounded-[3px] border border-[#E4E4DF] bg-[#F7F7F5] px-2.5 py-1 text-xs font-medium text-[#3A3A36] hover:border-[#141413]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <BilingualInput
              label={isHi ? 'विवरण / टिप्पणी' : 'Description / Note'}
              value={note}
              onChange={setNote}
              placeholder={isHi ? 'जैसे: जमानत आवेदन शुल्क' : 'e.g. Bail hearing fee'}
              defaultMode={lang}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="submit"
                disabled={!selectedCase}
                className="inline-flex h-10 items-center gap-1.5 rounded-[3px] bg-[#141413] px-4 text-xs font-medium text-white hover:bg-[#2A2A28] disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isHi ? 'प्रविष्टि सहेजें' : 'Add Entry'}</span>
              </button>

              {selectedCase && summary.balance > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      window.open(buildWhatsAppUrl(selectedCase.client_phone, buildFeeReminderText()), '_blank', 'noopener,noreferrer');
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#141413] hover:border-[#141413]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>{isHi ? 'रिमाइंडर' : 'WhatsApp Due'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyReminder}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-[3px] border text-xs ${
                      copiedReminder ? 'border-[#B8DEC6] bg-[#F1F9F4] text-[#14532D]' : 'border-[#D1D1CA] bg-white text-[#575752]'
                    }`}
                    aria-label={isHi ? 'शुल्क रिमाइंडर कॉपी करें' : 'Copy fee reminder'}
                  >
                    {copiedReminder ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              )}
            </div>
          </form>

          {/* Entries Table */}
          <div className="lg:col-span-7">
            <div className="border-y border-[#E4E4DF] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4DF] bg-[#F7F7F5] px-4 py-2.5 text-xs font-semibold text-[#575752]">
                <span>{isHi ? 'प्रविष्टि इतिहास' : 'Ledger History'}</span>
                <div className="flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                    <input
                      type="checkbox"
                      checked={unpaidOnly}
                      onChange={(e) => setUnpaidOnly(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#141413]"
                    />
                    <span>{isHi ? 'केवल बकाया' : 'Unpaid Dues Only'}</span>
                  </label>
                  <span className="tabular-nums-strict">{visibleEntries.length}</span>
                </div>
              </div>

              {visibleEntries.length === 0 ? (
                <div className="px-6 py-10 text-center text-xs text-[#6E6E68]">
                  {isHi ? 'कोई शुल्क या व्यय प्रविष्टि उपलब्ध नहीं है।' : 'No matching fee or expense entries.'}
                </div>
              ) : (
                <div className="divide-y divide-[#E4E4DF]">
                  {visibleEntries.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F7F7F5]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-[3px] px-1.5 py-0.5 text-xs font-semibold ${
                              item.entry_type === 'received'
                                ? 'bg-[#F1F9F4] text-[#14532D]'
                                : item.entry_type === 'expense'
                                  ? 'bg-[#FDF3F2] text-[#8C1D18]'
                                  : 'bg-[#F2F2EE] text-[#141413]'
                            }`}
                          >
                            {typeLabel(item.entry_type)}
                          </span>
                          <span className="text-xs font-semibold text-[#141413] tabular-nums-strict">
                            {item.case_number}
                          </span>
                          <span className="text-xs text-[#6E6E68] tabular-nums-strict">
                            {formatHearingDate(item.entry_date, lang)}
                          </span>
                          {item.payment_mode && (
                            <span className="rounded-[3px] border border-[#E4E4DF] bg-white px-1.5 py-0.5 text-xs uppercase text-[#575752]">
                              {item.payment_mode}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-[#575752]">
                          {item.client_name} — {item.description}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`text-sm font-semibold tabular-nums-strict ${item.entry_type === 'received' ? 'text-[#14532D]' : 'text-[#141413]'}`}>
                          {item.entry_type === 'received' ? '+' : ''}₹{item.amount.toLocaleString('en-IN')}
                        </span>
                        {item.entry_type === 'received' && (
                          <button
                            type="button"
                            onClick={() => setReceiptEntry(item)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-[3px] border border-[#D1D1CA] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] hover:border-[#141413]"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">{isHi ? 'रसीद' : 'Receipt'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          aria-label={isHi ? 'प्रविष्टि हटाएँ' : 'Delete ledger entry'}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-[3px] text-[#6E6E68] hover:bg-[#FDF3F2] hover:text-[#8C1D18]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Branded Receipt Modal (print-isolated) */}
      <dialog
        ref={receiptDialogRef}
        aria-labelledby="fee-receipt-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            receiptDialogRef.current?.close();
            setReceiptEntry(null);
          }
        }}
        onCancel={() => setReceiptEntry(null)}
        className="m-auto w-[calc(100vw-1.25rem)] max-w-md rounded-md border border-[#E4E4DF] bg-white p-0 text-[#141413] shadow-[0_24px_48px_rgba(20,20,19,0.2)]"
      >
        {receiptEntry && (
          <div>
            <div className="no-print flex items-center justify-between border-b border-[#E4E4DF] px-5 py-3">
              <h2 id="fee-receipt-title" className="text-xs font-semibold uppercase tracking-wider text-[#575752]">
                {isHi ? 'शुल्क प्राप्ति रसीद' : 'Fee Payment Receipt'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  receiptDialogRef.current?.close();
                  setReceiptEntry(null);
                }}
                aria-label={isHi ? 'रसीद बंद करें' : 'Close receipt'}
                className="flex h-9 w-9 items-center justify-center rounded-[3px] text-[#6E6E68] hover:bg-[#F2F2EE]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-6">
              <div className="border-b border-[#141413] pb-3 text-center">
                <div className="text-base font-bold text-[#141413]">
                  {isHi ? profile.full_name_hi || profile.full_name_en : profile.full_name_en}
                </div>
                <div className="text-xs text-[#575752] tabular-nums-strict">
                  {profile.bar_council_no} | {profile.phone}
                </div>
                <div className="mt-0.5 text-xs text-[#6E6E68]">
                  {isHi ? profile.chamber_address_hi || profile.chamber_address_en : profile.chamber_address_en}
                </div>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#6E6E68]">{isHi ? 'रसीद क्र.' : 'Receipt No.'}</span>
                  <strong className="tabular-nums-strict">
                    {receiptEntry.receipt_no || receiptEntry.id.replace('fee_', 'RCP-').slice(0, 14).toUpperCase()}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E68]">{isHi ? 'दिनांक' : 'Date'}</span>
                  <strong className="tabular-nums-strict">{formatHearingDate(receiptEntry.entry_date, lang)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E68]">{isHi ? 'प्रकरण क्रमांक' : 'Case Number'}</span>
                  <strong className="tabular-nums-strict">{receiptEntry.case_number}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E68]">{isHi ? 'भुगतानकर्ता' : 'Received From'}</span>
                  <strong>{receiptEntry.client_name}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E68]">{isHi ? 'माध्यम' : 'Payment Mode'}</span>
                  <strong className="uppercase">
                    {receiptEntry.payment_mode || 'CASH'}
                    {receiptEntry.payment_ref ? ` (${receiptEntry.payment_ref})` : ''}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E68]">{isHi ? 'विवरण' : 'Towards'}</span>
                  <span className="max-w-[60%] text-right">{receiptEntry.description}</span>
                </div>
                <div className="flex justify-between border-t border-[#E4E4DF] pt-2">
                  <span className="text-[#6E6E68]">{isHi ? 'शेष बकाया' : 'Remaining Balance'}</span>
                  <strong className="tabular-nums-strict">
                    ₹{(caseBalanceMap.get(receiptEntry.case_id) ?? 0).toLocaleString('en-IN')}
                  </strong>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-[3px] border border-[#B8DEC6] bg-[#F1F9F4] px-4 py-3">
                <span className="text-xs font-semibold text-[#14532D]">
                  {isHi ? 'प्राप्त कुल राशि' : 'Amount Received'}
                </span>
                <span className="text-xl font-bold text-[#14532D] tabular-nums-strict">
                  ₹{receiptEntry.amount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
            <div className="no-print flex flex-wrap justify-end gap-2 border-t border-[#E4E4DF] bg-[#F7F7F5] px-5 py-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#141413] hover:border-[#141413]"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{isHi ? 'प्रिंट' : 'Print'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.open(
                    buildWhatsAppUrl(receiptEntry.client_phone, buildReceiptText(receiptEntry)),
                    '_blank',
                    'noopener,noreferrer',
                  );
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-[3px] bg-[#14532D] px-3 text-xs font-medium text-white hover:bg-[#0F4023]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{isHi ? 'व्हाट्सएप रसीद' : 'Send on WhatsApp'}</span>
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Delete Confirmation Dialog (replaces instant irreversible delete) */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby="fee-delete-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            deleteDialogRef.current?.close();
            setPendingDelete(null);
          }
        }}
        onCancel={() => setPendingDelete(null)}
        className="m-auto w-[calc(100vw-1.5rem)] max-w-sm rounded-md border border-[#E4E4DF] bg-white p-5 text-[#141413] shadow-[0_24px_48px_rgba(20,20,19,0.2)]"
      >
        <h2 id="fee-delete-title" className="text-sm font-semibold text-[#141413]">
          {isHi ? 'शुल्क प्रविष्टि हटाएँ?' : 'Delete Ledger Entry?'}
        </h2>
        <p className="mt-1.5 text-xs text-[#575752]">
          {pendingDelete
            ? `₹${pendingDelete.amount.toLocaleString('en-IN')} (${pendingDelete.case_number} — ${pendingDelete.description})`
            : ''}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              deleteDialogRef.current?.close();
              setPendingDelete(null);
            }}
            className="h-9 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#575752]"
          >
            {isHi ? 'रद्द करें' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={confirmDeleteEntry}
            className="h-9 rounded-[3px] bg-[#8C1D18] px-3 text-xs font-medium text-white hover:bg-[#701612]"
          >
            {isHi ? 'हटाएँ' : 'Delete Entry'}
          </button>
        </div>
      </dialog>
    </div>
  );
};
