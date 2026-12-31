import React, { useMemo, useRef, useState } from 'react';
import { Upload, FileSpreadsheet, Check, ArrowRight, Trash2, FileText } from 'lucide-react';
import type { CaseRecord } from '../types/models';
import { createCase } from '../db/db';
import {
  parseEcourtsImportInput,
  SAMPLE_ECOURTS_EXPORT,
  type ParsedEcourtsCase,
} from '../utils/ecourtsParser';
import { useI18n } from '../i18n/I18nContext';
import { formatHearingDate } from '../utils/whatsapp';

interface EcourtsImportModuleProps {
  existingCases: CaseRecord[];
  onImported: () => Promise<void>;
  onNavigateToCases: () => void;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

export const EcourtsImportModule: React.FC<EcourtsImportModuleProps> = ({
  existingCases,
  onImported,
  onNavigateToCases,
  notify,
}) => {
  const { lang } = useI18n();
  const isHi = lang === 'hi';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [rawText, setRawText] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [importDone, setImportDone] = useState(false);

  const parsedCases = useMemo<ParsedEcourtsCase[]>(
    () => parseEcourtsImportInput(rawText),
    [rawText],
  );

  const existingKeys = useMemo(() => {
    const set = new Set<string>();
    for (const c of existingCases) {
      set.add(c.case_number.trim().toLowerCase());
      if (c.cnr_number) set.add(c.cnr_number.toUpperCase());
      const cnrMatch = (c.notes + ' ' + c.act_section).match(/[A-Z]{4}\d{12}/i);
      if (cnrMatch) set.add(cnrMatch[0].toUpperCase());
    }
    return set;
  }, [existingCases]);

  const { newCount, dupCount } = useMemo(() => {
    let added = 0;
    let dups = 0;
    for (const item of parsedCases) {
      const isDup =
        existingKeys.has(item.case_number.trim().toLowerCase()) ||
        Boolean(item.cnr && existingKeys.has(item.cnr.toUpperCase()));
      if (isDup) dups += 1;
      else added += 1;
    }
    return { newCount: added, dupCount: dups };
  }, [parsedCases, existingKeys]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      setRawText(content);
      setImportDone(false);
      notify(
        isHi
          ? `फ़ाइल "${file.name}" पढ़ी गई — नीचे पहचाने गए प्रकरण जाँचें।`
          : `Loaded "${file.name}" — review detected eCourts matters below.`,
        'info',
      );
    } catch {
      notify('Could not read the selected file.', 'warning');
    }
  };

  const handleImportAll = async () => {
    if (parsedCases.length === 0) return;
    setImporting(true);
    let added = 0;
    let skipped = 0;
    try {
      for (const item of parsedCases) {
        const isDup =
          existingKeys.has(item.case_number.trim().toLowerCase()) ||
          (item.cnr && existingKeys.has(item.cnr.toUpperCase()));
        if (isDup) {
          skipped += 1;
          continue;
        }
        const { cnr, sourceFormat: _sf, ...casePayload } = item;
        void _sf;
        await createCase({ ...casePayload, cnr_number: cnr || undefined });
        added += 1;
      }
      await onImported();
      setImportDone(true);
      notify(
        isHi
          ? `ई-कोर्ट्स से ${added} प्रकरण आयात हुए (${skipped} पूर्व-मौजूदा छोड़े गए)।`
          : `Migrated ${added} eCourts matters into Case Register (${skipped} duplicates skipped).`,
        'success',
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Architectural Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4DF] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-[#141413]">
            {isHi ? 'ई-कोर्ट्स (eCourts India) प्रकरण माइग्रेशन' : 'eCourts India Case Migration'}
          </h1>
          <p className="mt-1 text-sm text-[#575752]">
            {isHi
              ? 'eCourts Services ऐप की myCases.txt फ़ाइल, CSV स्प्रेडशीट, 16-अंकीय CNR सूची, या केस स्टेटस टेक्स्ट से सीधे प्रकरण आयात करें।'
              : 'Migrate matters offline from the official eCourts Services mobile app (myCases.txt), CSV sheets, 16-digit CNR numbers, or copied Case Status text.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setRawText(SAMPLE_ECOURTS_EXPORT);
              setImportDone(false);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#141413] hover:border-[#141413]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{isHi ? 'नमूना eCourts डेटा भरें' : 'Load Sample eCourts Batch'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 rounded-[3px] bg-[#141413] px-3.5 text-xs font-medium text-white hover:bg-[#2A2A28]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isHi ? 'myCases.txt / CSV अपलोड करें' : 'Upload myCases.txt / CSV'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.csv,.json,text/plain,text/csv,application/json"
            onChange={handleFileUpload}
            className="hidden"
            aria-label="Upload eCourts myCases.txt or CSV file"
          />
        </div>
      </div>

      {/* Step-by-Step How to Export from eCourts App + Paste Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 border-y border-[#E4E4DF] py-5 lg:col-span-5">
          <h2 className="text-xs font-semibold text-[#141413]">
            {isHi
              ? 'आधिकारिक eCourts ऐप से माइग्रेट कैसे करें'
              : 'Supported eCourts India Migration Formats'}
          </h2>
          <ol className="divide-y divide-[#E4E4DF] text-xs leading-relaxed text-[#4A4A46]">
            <li className="py-2.5">
              <strong className="text-[#141413]">1. eCourts Services Mobile App (myCases.txt):</strong>{' '}
              {isHi
                ? 'अपने फ़ोन में eCourts Services ऐप खोलें → बाएँ मेनू (☰) पर जाएँ → Export चुनें → प्राप्त myCases.txt फ़ाइल यहाँ अपलोड करें।'
                : 'Open the eCourts Services mobile app → Menu (☰) → Export → upload the saved myCases.txt backup file directly.'}
            </li>
            <li className="py-2.5">
              <strong className="text-[#141413]">2. 16-Digit CNR Numbers (MP &amp; UP Decoded):</strong>{' '}
              {isHi
                ? 'एक या अधिक 16-अंकीय CNR नंबर (जैसे MPIN010048922025, MPBP02..., UPLK01...) पेस्ट करें — जिला न्यायालय स्वतः पहचाना जाएगा।'
                : 'Paste raw 16-character CNR codes (e.g. MPIN010048922025, MPBP02..., UPLK01...). District court establishments in MP and UP are decoded automatically.'}
            </li>
            <li className="py-2.5">
              <strong className="text-[#141413]">3. Web Portal Copy-Paste / CSV:</strong>{' '}
              {isHi
                ? 'services.ecourts.gov.in के Case Status पृष्ठ से कॉपी किया गया विवरण या अपनी एक्सेल CSV तालिका सीधे दाएँ बॉक्स में पेस्ट करें।'
                : 'Copy and paste the Case Status details directly from services.ecourts.gov.in or paste any pipe/comma-separated docket sheet.'}
            </li>
          </ol>
        </div>

        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <label htmlFor="ecourts-paste-box" className="text-xs font-semibold text-[#141413]">
              {isHi
                ? 'myCases.txt सामग्री, 16-अंकीय CNR सूची या eCourts केस स्टेटस पेस्ट करें'
                : 'Paste myCases.txt Content, 16-Digit CNR List, or eCourts Case Status'}
            </label>
            {rawText && (
              <button
                type="button"
                onClick={() => {
                  setRawText('');
                  setImportDone(false);
                }}
                className="inline-flex items-center gap-1 text-xs text-[#6E6E68] hover:text-[#8C1D18]"
              >
                <Trash2 className="h-3 w-3" />
                <span>{isHi ? 'साफ़ करें' : 'Clear'}</span>
              </button>
            )}
          </div>

          <textarea
            id="ecourts-paste-box"
            rows={7}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setImportDone(false);
            }}
            placeholder={
              isHi
                ? 'उदाहरण: MPIN010048922025 या myCases.txt की पंक्तियाँ यहाँ पेस्ट करें...'
                : 'Paste 16-digit CNR numbers (MPIN010048922025), myCases.txt lines, or copied eCourts Case Status text...'
            }
            className="w-full rounded-[3px] border border-[#D1D1CA] bg-[#F7F7F5] p-3.5 text-xs leading-relaxed text-[#141413] tabular-nums-strict placeholder:text-[#8A8A82] focus:border-[#141413] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Parsed Preview Table */}
      <div className="border-y border-[#E4E4DF] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4DF] bg-[#F7F7F5] px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#141413]">
            <FileSpreadsheet className="h-4 w-4 text-[#141413]" />
            <span>
              {isHi
                ? `पहचाने गए प्रकरण (${parsedCases.length})`
                : `Detected eCourts Matters (${parsedCases.length})`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {importDone && (
              <button
                type="button"
                onClick={onNavigateToCases}
                className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-[#141413] bg-white px-3 text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white"
              >
                <span>{isHi ? 'केस रजिस्टर खोलें' : 'View in Case Register'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              disabled={newCount === 0 || importing}
              onClick={handleImportAll}
              className={`inline-flex h-8 items-center gap-1.5 rounded-[3px] px-3.5 text-xs font-medium text-white disabled:opacity-45 ${
                importDone ? 'bg-[#14532D]' : 'bg-[#141413] hover:bg-[#2A2A28]'
              }`}
            >
              {importDone ? <Check className="h-3.5 w-3.5" /> : null}
              <span>
                {importing
                  ? isHi
                    ? 'आयात हो रहा है...'
                    : 'Importing...'
                  : importDone
                    ? isHi
                      ? 'आयात पूर्ण'
                      : 'Imported'
                    : isHi
                      ? dupCount > 0
                        ? `${newCount} नए आयात करें (${dupCount} पूर्व-मौजूदा)`
                        : `${newCount} प्रकरण आयात करें`
                      : dupCount > 0
                        ? `Import ${newCount} New (${dupCount} Already Added)`
                        : `Import ${newCount} New`}
              </span>
            </button>
          </div>
        </div>

        {parsedCases.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-[#6E6E68]">
            {isHi
              ? 'प्रीव्यू देखने के लिए ऊपर myCases.txt अपलोड करें, CNR नंबर पेस्ट करें, या "नमूना eCourts डेटा भरें" पर क्लिक करें।'
              : 'Upload myCases.txt, paste CNR numbers, or click "Load Sample eCourts Batch" above to preview migration.'}
          </div>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Parsed eCourts cases preview">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E4DF] bg-[#F7F7F5] text-[11px] font-semibold text-[#575752]">
                  <th className="px-4 py-2.5">CNR / Source</th>
                  <th className="px-4 py-2.5">{isHi ? 'प्रकरण क्र.' : 'Case No.'}</th>
                  <th className="px-4 py-2.5">{isHi ? 'पक्षकार एवं न्यायालय' : 'Parties & Court'}</th>
                  <th className="px-4 py-2.5">{isHi ? 'चरण / धारा' : 'Stage & Act'}</th>
                  <th className="px-4 py-2.5">{isHi ? 'अगली तिथि' : 'Next Date'}</th>
                  <th className="px-4 py-2.5 text-right">{isHi ? 'स्थिति' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4DF]">
                {parsedCases.map((item, idx) => {
                  const isDup =
                    existingKeys.has(item.case_number.trim().toLowerCase()) ||
                    (item.cnr && existingKeys.has(item.cnr.toUpperCase()));
                  return (
                    <tr key={`${item.cnr}-${item.case_number}-${idx}`} className="hover:bg-[#F7F7F5]">
                      <td className="px-4 py-3 align-top tabular-nums-strict">
                        <div className="font-semibold text-[#141413]">{item.cnr || '—'}</div>
                        <div className="text-[10.5px] text-[#6E6E68]">{item.sourceFormat}</div>
                      </td>
                      <td className="px-4 py-3 align-top font-semibold text-[#141413] tabular-nums-strict">
                        {item.case_number}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-[#141413]">
                          {item.petitioner_en} <span className="text-[#6E6E68]">vs.</span>{' '}
                          {item.respondent_en}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#575752]">
                          {isHi ? item.court_name_hi || item.court_name_en : item.court_name_en}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="text-[#141413]">{item.case_stage}</div>
                        <div className="mt-0.5 text-[11px] text-[#6E6E68] tabular-nums-strict">
                          {item.act_section}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top font-medium text-[#141413] tabular-nums-strict">
                        {formatHearingDate(item.next_hearing_date, lang)}
                      </td>
                      <td className="px-4 py-3 align-top text-right">
                        {isDup ? (
                          <span className="inline-block rounded-[2px] border border-[#E4E4DF] bg-[#F7F7F5] px-2 py-0.5 text-[10.5px] font-medium text-[#6E6E68]">
                            {isHi ? 'पहले से दर्ज' : 'Already in Register'}
                          </span>
                        ) : (
                          <span className="inline-block rounded-[2px] border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[10.5px] font-semibold text-[#14532D]">
                            {isHi ? 'आयात हेतु तैयार' : 'Ready to Import'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
