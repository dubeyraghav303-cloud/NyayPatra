import React, { useMemo, useState } from 'react';
import { IndianRupee, Plus, Trash2, MessageCircle, Copy, Check } from 'lucide-react';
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

export const FeeLedgerModule: React.FC<FeeLedgerModuleProps> = ({
  cases,
  profile,
  authUid,
  notify,
}) => {
  const { lang } = useI18n();
  const isHi = lang === 'hi';

  const [entries, setEntries] = useState<FeeLedgerEntry[]>(() => loadFeeEntries());
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    cases[0] ? String(cases[0].id) : '',
  );
  const [entryType, setEntryType] = useState<FeeLedgerEntry['entry_type']>('received');
  const [amountRaw, setAmountRaw] = useState<string>('');
  const [entryDate, setEntryDate] = useState<string>(getTodayIso());
  const [note, setNote] = useState<string>('');
  const [copiedReminder, setCopiedReminder] = useState(false);

  const selectedCase = cases.find((c) => String(c.id) === selectedCaseId) ?? null;

  const caseEntries = useMemo(() => {
    if (!selectedCase) return entries;
    return entries.filter((e) => e.case_id === selectedCase.id);
  }, [entries, selectedCase]);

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

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) {
      notify('Please select a case first.', 'warning');
      return;
    }
    const amt = Math.round(Number(amountRaw));
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Please enter a valid positive amount.', 'warning');
      return;
    }

    const newEntry: FeeLedgerEntry = {
      id: `fee_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      case_id: selectedCase.id,
      case_number: selectedCase.case_number,
      client_name: selectedCase.petitioner_en || selectedCase.respondent_en,
      client_phone: selectedCase.client_phone || '',
      entry_type: entryType,
      amount: amt,
      description:
        note.trim() ||
        (entryType === 'agreed'
          ? 'Agreed professional fee'
          : entryType === 'received'
            ? 'Fee installment received'
            : 'Court / Nakal / Filing expense'),
      entry_date: entryDate || getTodayIso(),
      created_at: new Date().toISOString(),
    };

    const next = [newEntry, ...entries];
    setEntries(next);
    saveFeeEntries(next);
    setAmountRaw('');
    setNote('');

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

  const handleDeleteEntry = (id: string) => {
    const next = entries.filter((item) => item.id !== id);
    setEntries(next);
    saveFeeEntries(next);
    if (authUid) {
      void deleteFeeEntryFromFirestore(authUid, id);
    }
    notify('Entry removed from fee ledger.', 'info');
  };

  const buildFeeReminderText = (): string => {
    if (!selectedCase) return '';
    const advName = isHi
      ? profile.full_name_hi || profile.full_name_en
      : profile.full_name_en;
    const balanceStr = `₹${summary.balance.toLocaleString('en-IN')}`;
    if (isHi) {
      return `नमस्कार,\n\nप्रकरण क्रमांक ${selectedCase.case_number} (${selectedCase.court_name_hi || selectedCase.court_name_en}) के संबंध में आपका शेष अधिवक्ता शुल्क / न्यायालयीन व्यय ${balanceStr} लंबित है।\n\nकृपया आगामी पेशी से पूर्व भुगतान करने का कष्ट करें।\n\nसादर,\n${advName}\n(${profile.bar_council_no})`;
    }
    return `Namaste,\n\nRegarding Case No. ${selectedCase.case_number} (${selectedCase.court_name_en}), a balance professional fee / court expense of ${balanceStr} is currently due.\n\nKindly arrange the settlement prior to the upcoming hearing date.\n\nRegards,\n${advName}\n(${profile.bar_council_no})`;
  };

  const handleWhatsAppReminder = () => {
    if (!selectedCase) return;
    const msg = buildFeeReminderText();
    window.open(buildWhatsAppUrl(selectedCase.client_phone, msg), '_blank', 'noopener,noreferrer');
  };

  const handleCopyReminder = async () => {
    const msg = buildFeeReminderText();
    if (!msg) return;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedReminder(true);
      setTimeout(() => setCopiedReminder(false), 1500);
      notify('Fee reminder message copied.', 'success');
    } catch {
      notify('Could not copy message.', 'warning');
    }
  };

  const typeLabel = (type: FeeLedgerEntry['entry_type']) => {
    if (type === 'agreed') return isHi ? 'तय शुल्क' : 'Agreed Fee';
    if (type === 'received') return isHi ? 'प्राप्त राशि' : 'Received';
    return isHi ? 'कोर्ट खर्च' : 'Court Expense';
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4DF] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#141413]">
            {isHi ? 'पक्षकार शुल्क एवं व्यय खाता' : 'Client Fee Ledger'}
          </h1>
          <p className="mt-0.5 text-sm text-[#575752]">
            {isHi
              ? 'प्रत्येक प्रकरण के अनुसार तय शुल्क, प्राप्त भुगतान, कोर्ट खर्च और बकाया रिमाइंडर प्रबंधित करें।'
              : 'Track agreed professional fees, received installments, court expenses, and send polite WhatsApp fee reminders.'}
          </p>
        </div>

        <div className="w-full sm:w-80">
          <select
            aria-label="Filter fee ledger by case"
            value={selectedCaseId}
            onChange={(e) => setSelectedCaseId(e.target.value)}
            className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-xs text-[#141413]"
          >
            <option value="">{isHi ? '— समस्त प्रकरण (कुल योग) —' : '— All Registered Matters —'}</option>
            {cases.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.case_number} — {c.petitioner_en} vs. {c.respondent_en}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-md border border-[#E4E4DF] bg-[#F7F7F5] p-4">
          <div className="text-[11px] font-medium text-[#6E6E68]">
            {isHi ? 'तय अधिवक्ता शुल्क' : 'Agreed Fee'}
          </div>
          <div className="mt-1 text-xl font-semibold text-[#141413] tabular-nums-strict">
            ₹{summary.agreed.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-md border border-[#E4E4DF] bg-[#F7F7F5] p-4">
          <div className="text-[11px] font-medium text-[#6E6E68]">
            {isHi ? 'प्राप्त भुगतान' : 'Total Received'}
          </div>
          <div className="mt-1 text-xl font-semibold text-[#166534] tabular-nums-strict">
            ₹{summary.received.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-md border border-[#E4E4DF] bg-[#F7F7F5] p-4">
          <div className="text-[11px] font-medium text-[#6E6E68]">
            {isHi ? 'न्यायालयीन खर्च (स्टाम्प/नकल)' : 'Court Expenses'}
          </div>
          <div className="mt-1 text-xl font-semibold text-[#141413] tabular-nums-strict">
            ₹{summary.expenses.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-md border border-[#E4E4DF] bg-white p-4">
          <div className="text-[11px] font-medium text-[#6E6E68]">
            {isHi ? 'शेष बकाया' : 'Balance Pending'}
          </div>
          <div
            className={`mt-1 text-xl font-semibold tabular-nums-strict ${
              summary.balance > 0 ? 'text-[#991B1B]' : 'text-[#166534]'
            }`}
          >
            ₹{summary.balance.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Add Entry Form */}
        <form
          onSubmit={handleAddEntry}
          className="vd-glass space-y-4 rounded-md p-5 lg:col-span-5"
        >
          <div className="flex items-center gap-2 border-b border-[#E4E4DF] pb-2.5">
            <IndianRupee className="h-4 w-4 text-[#222220]" />
            <h2 className="text-xs font-semibold text-[#141413]">
              {isHi ? 'नई शुल्क / व्यय प्रविष्टि जोड़ें' : 'Record Fee or Expense Entry'}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="fee-type" className="text-xs font-medium text-[#3A3A36]">
                {isHi ? 'प्रकार' : 'Entry Type'}
              </label>
              <select
                id="fee-type"
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as FeeLedgerEntry['entry_type'])}
                className="w-full rounded border border-[#D1D1CA] bg-white px-2.5 py-2 text-xs text-[#141413]"
              >
                <option value="agreed">{isHi ? 'तय शुल्क (Agreed)' : 'Agreed Fee'}</option>
                <option value="received">{isHi ? 'प्राप्त भुगतान (Received)' : 'Payment Received'}</option>
                <option value="expense">{isHi ? 'कोर्ट खर्च (Expense)' : 'Court Expense'}</option>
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
                className="w-full rounded border border-[#D1D1CA] bg-white px-2.5 py-2 text-xs text-[#141413] tabular-nums-strict"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="fee-date" className="text-xs font-medium text-[#3A3A36]">
              {isHi ? 'दिनांक' : 'Date'}
            </label>
            <input
              id="fee-date"
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full rounded border border-[#D1D1CA] bg-white px-2.5 py-2 text-xs text-[#141413] tabular-nums-strict"
            />
          </div>

          <BilingualInput
            label={isHi ? 'विवरण / टिप्पणी' : 'Description / Note'}
            value={note}
            onChange={setNote}
            placeholder={isHi ? 'जैसे: जमानत आवेदन शुल्क या नकल खर्च' : 'e.g. Bail hearing fee or Nakal copying fee'}
            defaultMode={lang}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="submit"
              disabled={!selectedCase}
              className="inline-flex h-9 items-center gap-1.5 rounded bg-[#222220] px-4 text-xs font-medium text-white hover:bg-[#141413] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isHi ? 'प्रविष्टि सहेजें' : 'Add Entry'}</span>
            </button>

            {selectedCase && summary.balance > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleWhatsAppReminder}
                  className="inline-flex h-9 items-center gap-1.5 rounded border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#222220] hover:border-[#141413]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>{isHi ? 'व्हाट्सएप रिमाइंडर' : 'WhatsApp Due'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyReminder}
                  className={`inline-flex h-9 items-center justify-center rounded border px-2.5 text-xs ${
                    copiedReminder
                      ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                      : 'border-[#D1D1CA] bg-white text-[#575752] hover:border-[#141413]'
                  }`}
                  aria-label="Copy fee reminder"
                >
                  {copiedReminder ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            )}
          </div>
        </form>

        {/* Entries Table */}
        <div className="lg:col-span-7">
          <div className="border-y border-[#E4E4DF] bg-white">
            <div className="flex items-center justify-between border-b border-[#E4E4DF] bg-[#F7F7F5] px-4 py-2.5 text-[11px] font-semibold text-[#575752]">
              <span>{isHi ? 'प्रविष्टि इतिहास' : 'Ledger History'}</span>
              <span className="tabular-nums-strict">
                {caseEntries.length} {isHi ? 'प्रविष्टियाँ' : 'entries'}
              </span>
            </div>

            {caseEntries.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-[#6E6E68]">
                {isHi
                  ? 'इस प्रकरण के लिए अभी कोई शुल्क या व्यय प्रविष्टि दर्ज नहीं है।'
                  : 'No fee or expense entries recorded for this selection yet.'}
              </div>
            ) : (
              <div className="divide-y divide-[#E4E4DF]">
                {caseEntries.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F7F7F5]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            item.entry_type === 'received'
                              ? 'bg-[#F0FDF4] text-[#166534]'
                              : item.entry_type === 'expense'
                                ? 'bg-[#FEF2F2] text-[#991B1B]'
                                : 'bg-[#F2F2EE] text-[#222220]'
                          }`}
                        >
                          {typeLabel(item.entry_type)}
                        </span>
                        <span className="text-xs font-semibold text-[#141413] tabular-nums-strict">
                          {item.case_number}
                        </span>
                        <span className="text-[11px] text-[#6E6E68] tabular-nums-strict">
                          {formatHearingDate(item.entry_date, lang)}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-[#575752]">
                        {item.description}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span
                        className={`text-sm font-semibold tabular-nums-strict ${
                          item.entry_type === 'received' ? 'text-[#166534]' : 'text-[#141413]'
                        }`}
                      >
                        {item.entry_type === 'received' ? '+' : ''}₹{item.amount.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(item.id)}
                        aria-label="Delete ledger entry"
                        className="rounded p-1 text-[#8A8A82] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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
  );
};
