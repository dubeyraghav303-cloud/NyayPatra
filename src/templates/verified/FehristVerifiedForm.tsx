import React from 'react';
import type { CourtFormFieldValues } from '../registry';
import { formatHearingDate } from '../../utils/whatsapp';

export interface FehristDocumentRow {
  id: number;
  description: string;
  docDate: string;
  originalOrCopy: string;
  remarks: string;
}

export interface FehristExtraData {
  claimAmount: string;
  purposeClause: string;
  filingPlace: string;
  rows: FehristDocumentRow[];
}

export const DEFAULT_FEHRIST_DATA: FehristExtraData = {
  claimAmount: '',
  purposeClause: 'वादी / अभियुक्त की ओर से साक्ष्य',
  filingPlace: 'इंदौर',
  rows: [
    {
      id: 1,
      description: 'प्रमाणित प्रतिलिपि / मुख्य दस्तावेज़',
      docDate: '',
      originalOrCopy: 'असल',
      remarks: '',
    },
    {
      id: 2,
      description: '',
      docDate: '',
      originalOrCopy: 'नकल',
      remarks: '',
    },
  ],
};

interface FehristVerifiedFormProps {
  fields: CourtFormFieldValues;
  extra: FehristExtraData;
  includeAdvocateFooter: boolean;
}

/**
 * Authentic Madhya Pradesh / Indian District Court "फेहरिस्त फार्म"
 * matching the exact layout of the lawyer-supplied physical court form.
 */
export const FehristVerifiedForm: React.FC<FehristVerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const courtDisplay = fields.courtNameHi || fields.courtNameEn || '';
  const petitionerDisplay = fields.petitionerHi || fields.petitionerEn || '';
  const respondentDisplay = fields.respondentHi || fields.respondentEn || '';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[#141413]">
      <div className="flex flex-1 flex-col">
        {/* Top Invocation & Title */}
        <div className="text-center">
          <div className="text-[11px] font-medium tracking-widest text-[#141413]">॥ श्री ॥</div>
          <h2 className="mt-0.5 text-[22px] font-bold tracking-wide text-[#141413] leading-tight">
            फेहरिस्त फार्म
          </h2>
        </div>

        {/* Right-aligned Case Number */}
        <div className="mt-1 flex justify-end text-[11px]">
          <div className="flex items-baseline gap-1.5">
            <span className="font-semibold">मुकदमा नं.</span>
            <span className="inline-block min-w-[140px] border-b border-dotted border-[#141413] px-1 text-center font-semibold tabular-nums-strict">
              {fields.caseNumber || '\u00A0'}
            </span>
          </div>
        </div>

        {/* Court Line */}
        <div className="mt-2.5 flex items-baseline gap-1.5 text-[11.5px]">
          <span className="shrink-0 font-semibold">न्यायालय श्रीमान</span>
          <span className="flex-1 border-b border-dotted border-[#141413] px-2 text-center font-semibold">
            {courtDisplay || '\u00A0'}
          </span>
          <span className="shrink-0 font-semibold">इन्हों के न्यायालय में</span>
        </div>

        {/* Petitioner Block */}
        <div className="mt-3 grid grid-cols-12 items-end gap-2 text-[11.5px]">
          <div className="col-span-9 space-y-2">
            <div className="min-h-[18px] border-b border-dotted border-[#141413] px-1 font-medium">
              {petitionerDisplay || '\u00A0'}
            </div>
            <div className="min-h-[14px] border-b border-dotted border-[#141413] px-1 text-[10.5px] text-[#3A3A36]">
              {fields.actSection ? `धारा: ${fields.actSection}` : '\u00A0'}
            </div>
          </div>
          <div className="col-span-3 pb-1 text-left font-semibold">वादी</div>
        </div>

        {/* Versus */}
        <div className="my-2 text-center text-[11.5px] font-bold tracking-wide">विरुद्ध</div>

        {/* Respondent Block */}
        <div className="grid grid-cols-12 items-end gap-2 text-[11.5px]">
          <div className="col-span-9 space-y-2">
            <div className="min-h-[18px] border-b border-dotted border-[#141413] px-1 font-medium">
              {respondentDisplay || '\u00A0'}
            </div>
            <div className="min-h-[14px] border-b border-dotted border-[#141413] px-1">
              {'\u00A0'}
            </div>
          </div>
          <div className="col-span-3 pb-1 text-left font-semibold">प्रतिवादी</div>
        </div>

        {/* Claim Amount Line */}
        <div className="mt-2 text-center text-[11px] font-semibold">
          <span>दावा रुपये</span>
          {extra.claimAmount && (
            <span className="ml-2 border-b border-dotted border-[#141413] px-2 tabular-nums-strict">
              {extra.claimAmount}
            </span>
          )}
        </div>

        {/* Declaration Line */}
        <div className="mt-2.5 flex items-baseline gap-1.5 text-[11px]">
          <span className="shrink-0 font-semibold">इसमें मैं वादी / पक्षकार</span>
          <span className="flex-1 border-b border-dotted border-[#141413] px-2 text-center">
            {extra.purposeClause || '\u00A0'}
          </span>
          <span className="shrink-0 font-semibold">
            हेतु नीचे लिखे कागजात पेश करता हूँ।
          </span>
        </div>

        {/* Authentic 5-Column Ruled Fehrist Table */}
        <div className="mt-3 flex flex-1 flex-col">
          <table className="h-full w-full flex-1 border-collapse text-[10.5px]">
            <thead>
              <tr className="border-y border-[#141413] text-center font-semibold">
                <th className="w-[8%] border-r border-[#141413] px-1 py-1.5">अ.क्र.</th>
                <th className="w-[50%] border-r border-[#141413] px-2 py-1.5">
                  दस्तावेज का वर्णन
                </th>
                <th className="w-[15%] border-r border-[#141413] px-1 py-1.5 leading-tight">
                  मिति या तारीख
                </th>
                <th className="w-[15%] border-r border-[#141413] px-1 py-1.5 leading-tight">
                  असल या नकल
                </th>
                <th className="w-[12%] px-1 py-1.5">टिप्पणी</th>
              </tr>
              <tr className="border-b border-[#141413] text-center text-[10px] font-semibold tabular-nums-strict">
                <th className="border-r border-[#141413] py-0.5">1</th>
                <th className="border-r border-[#141413] py-0.5">2</th>
                <th className="border-r border-[#141413] py-0.5">3</th>
                <th className="border-r border-[#141413] py-0.5">4</th>
                <th className="py-0.5">5</th>
              </tr>
            </thead>
            <tbody>
              {extra.rows.map((row, idx) => (
                <tr key={row.id} className="align-top">
                  <td className="border-r border-[#141413] px-1 py-2 text-center tabular-nums-strict">
                    {row.description ? idx + 1 : '\u00A0'}
                  </td>
                  <td className="border-r border-[#141413] px-2 py-2">
                    {row.description || '\u00A0'}
                  </td>
                  <td className="border-r border-[#141413] px-1 py-2 text-center tabular-nums-strict">
                    {row.docDate || '\u00A0'}
                  </td>
                  <td className="border-r border-[#141413] px-1 py-2 text-center">
                    {row.description ? row.originalOrCopy : '\u00A0'}
                  </td>
                  <td className="px-1 py-2 text-center">{row.remarks || '\u00A0'}</td>
                </tr>
              ))}
              {/* Tall open writing space matching the physical Fehrist sheet */}
              <tr className="h-[220px] align-top border-b border-[#141413]">
                <td className="border-r border-[#141413]" />
                <td className="border-r border-[#141413]" />
                <td className="border-r border-[#141413]" />
                <td className="border-r border-[#141413]" />
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Authentic Bottom Place / Date / Signature Block */}
      <div className="mt-4 flex items-end justify-between gap-4 pt-1 text-[11px]">
        <div className="space-y-1.5">
          <div>
            <span className="font-semibold">स्थान - </span>
            <span className="inline-block min-w-[100px] border-b border-dotted border-[#141413] px-1">
              {extra.filingPlace || '\u00A0'}
            </span>
          </div>
          <div>
            <span className="font-semibold">दिनांक - </span>
            <span className="inline-block min-w-[100px] border-b border-dotted border-[#141413] px-1 tabular-nums-strict">
              {dateDisplay}
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="font-semibold">हस्ताक्षर</div>
          {includeAdvocateFooter && (
            <div className="mt-1 space-y-0.5 text-[10px] text-[#3A3A36]">
              <div className="font-semibold text-[#141413]">
                {fields.advocateNameHi || fields.advocateNameEn}
              </div>
              <div className="tabular-nums-strict">
                पंजीयन क्र.: {fields.barCouncilNo}
              </div>
              <div className="max-w-[220px] text-[9.5px] text-[#6E6E68]">
                {fields.chamberAddressHi || fields.chamberAddressEn}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
