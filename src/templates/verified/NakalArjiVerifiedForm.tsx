import React from 'react';
import type { CourtFormFieldValues } from '../registry';
import { formatHearingDate } from '../../utils/whatsapp';

export interface NakalArjiExtraData {
  copyingDepartment: string;
  tehsilDistrict: string;
  judgeName: string;
  caseNature: 'क्रिमिनल (Criminal)' | 'सिविल (Civil)';
  caseType: string;
  finalOrderDate: string;
  centralizedFilingNo: string;
  urgency: 'अर्जेन्ट' | 'साधारण';
  purpose: string;
  wantedDocs: [string, string, string, string, string];
  totalPages: number;
  isPartyOrAuthorized: 'हाँ' | 'नहीं';
  presidingOfficerPermission: string;
  emailOrFax: string;
  applicantSide: 'वादी / आवेदन' | 'प्रतिवादी / अनावेदक';
  filingPlace: string;
}

export const DEFAULT_NAKAL_ARJI_DATA: NakalArjiExtraData = {
  copyingDepartment: 'जिला न्यायालय',
  tehsilDistrict: 'इंदौर',
  judgeName: '',
  caseNature: 'क्रिमिनल (Criminal)',
  caseType: 'नियमित प्रकरण',
  finalOrderDate: '',
  centralizedFilingNo: '',
  urgency: 'अर्जेन्ट',
  purpose: 'न्यायालयीन कार्यवाही / अपील हेतु',
  wantedDocs: [
    'आदेश पत्रिका (Order-Sheet) प्रमाणित प्रति',
    'अंतरिम / अंतिम आदेश की प्रमाणित प्रति',
    '',
    '',
    '',
  ],
  totalPages: 4,
  isPartyOrAuthorized: 'हाँ',
  presidingOfficerPermission: 'लागू नहीं',
  emailOrFax: '',
  applicantSide: 'वादी / आवेदन',
  filingPlace: 'इंदौर',
};

interface NakalArjiVerifiedFormProps {
  fields: CourtFormFieldValues;
  extra: NakalArjiExtraData;
  includeAdvocateFooter: boolean;
}

/**
 * Authentic Madhya Pradesh / Indian District Court
 * "प्रमाणित प्रतिलिपि प्राप्त करने हेतु आवेदन-पत्र (नकल अर्जी)"
 * matching the exact boxed grid and declarations of the lawyer-supplied physical form.
 */
export const NakalArjiVerifiedForm: React.FC<NakalArjiVerifiedFormProps> = ({
  fields,
  extra,
  includeAdvocateFooter,
}) => {
  const courtDisplay = fields.courtNameHi || fields.courtNameEn || '';
  const petitionerDisplay = fields.petitionerHi || fields.petitionerEn || '';
  const respondentDisplay = fields.respondentHi || fields.respondentEn || '';
  const advocateDisplay = fields.advocateNameHi || fields.advocateNameEn || '';
  const chamberDisplay = fields.chamberAddressHi || fields.chamberAddressEn || '';
  const dateDisplay = formatHearingDate(fields.hearingDate, 'hi');

  const yearMatch = fields.caseNumber.match(/(20\d{2}|19\d{2})/);
  const caseYear = yearMatch ? yearMatch[1] : new Date().getFullYear().toString();
  const ratePerPage = extra.urgency === 'अर्जेन्ट' ? 4 : 2;
  const estimatedFee = Math.max(0, extra.totalPages) * ratePerPage;

  return (
    <div className="lang-hi flex flex-1 flex-col justify-between text-[#141413]">
      <div>
        {/* Title */}
        <h2 className="text-center text-[17px] font-bold tracking-tight text-[#141413]">
          प्रमाणित प्रतिलिपि प्राप्त करने हेतु आवेदन-पत्र
        </h2>

        {/* Addressee */}
        <div className="mt-2 space-y-0.5 text-[10.5px]">
          <div className="font-semibold">मुख्य प्रतिलिपिकार</div>
          <div className="flex flex-wrap items-baseline gap-1">
            <span className="font-semibold">प्रतिलिपि विभाग,</span>
            <span className="inline-block min-w-[140px] flex-1 border-b border-dotted border-[#141413] px-1">
              {extra.copyingDepartment || '\u00A0'}
            </span>
            <span className="font-semibold">तहसील/जिला</span>
            <span className="inline-block min-w-[90px] border-b border-dotted border-[#141413] px-1">
              {extra.tehsilDistrict || '\u00A0'}
            </span>
          </div>
          <div className="pt-1 font-medium">
            निम्नलिखित विवरण के प्रलेखों की प्रमाणित प्रति प्रदान करने का कष्ट करें -
          </div>
        </div>

        {/* Exact Structured Boxed Form Table from Uploaded Scan */}
        <table className="mt-2 w-full border-collapse border border-[#141413] text-[9.5px] leading-snug">
          <tbody>
            {/* Row 1: Judge Name */}
            <tr className="border-b border-[#141413]">
              <td className="w-[30%] border-r border-[#141413] px-1.5 py-1 font-semibold">
                न्यायाधीश का नाम
              </td>
              <td colSpan={3} className="px-2 py-1 font-medium">
                {extra.judgeName || '\u00A0'}
              </td>
            </tr>

            {/* Row 2: Court Designation */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                न्यायालय का पद नाम
              </td>
              <td colSpan={3} className="px-2 py-1 font-semibold">
                {courtDisplay || '\u00A0'}
              </td>
            </tr>

            {/* Row 3: Civil / Criminal + Case Type */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                प्रकरण सिविल/क्रिमिनल
              </td>
              <td colSpan={3} className="px-2 py-1">
                <span className="font-semibold">{extra.caseNature}</span>
                <span className="mx-2 text-[#6E6E68]">|</span>
                <span className="text-[#575752]">प्रकरण का प्रकार: </span>
                <span className="font-medium">{extra.caseType || fields.actSection || '—'}</span>
              </td>
            </tr>

            {/* Row 4: Case Date/Year + Final Order Date */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                प्रकरण दिनांक एवं वर्ष
              </td>
              <td className="w-[24%] border-r border-[#141413] px-2 py-1 font-semibold tabular-nums-strict">
                {fields.caseNumber || caseYear}
              </td>
              <td className="w-[26%] border-r border-[#141413] px-1.5 py-1 font-semibold">
                अंतिम आदेश/निर्णय दिनांक
              </td>
              <td className="w-[20%] px-2 py-1 tabular-nums-strict">
                {extra.finalOrderDate ? formatHearingDate(extra.finalOrderDate, 'hi') : '\u00A0'}
              </td>
            </tr>

            {/* Row 5: Next Hearing Date + Year */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                अग्रिम पेशी दिनांक (लंबित प्रकरण)
              </td>
              <td colSpan={2} className="border-r border-[#141413] px-2 py-1 font-medium tabular-nums-strict">
                {dateDisplay}
              </td>
              <td className="px-1.5 py-1 tabular-nums-strict">
                <span className="font-semibold">वर्ष: </span>
                {caseYear}
              </td>
            </tr>

            {/* Row 6: Centralized Filing No & Year */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                Centralized Filing No. &amp; Year
              </td>
              <td colSpan={3} className="px-2 py-1 font-semibold tabular-nums-strict">
                {extra.centralizedFilingNo || fields.caseNumber || '\u00A0'}
              </td>
            </tr>

            {/* Row 7: Urgent / Ordinary + Purpose */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                अर्जेन्ट/साधारण
              </td>
              <td colSpan={3} className="px-2 py-1">
                <span className="font-bold">{extra.urgency}</span>
                <span className="mx-2 text-[#6E6E68]">|</span>
                <span className="font-semibold">प्रयोजन: </span>
                <span>{extra.purpose || '\u00A0'}</span>
              </td>
            </tr>

            {/* Row 8: Parties (3 sub-rows matching physical form) */}
            <tr className="border-b border-[#141413]">
              <td rowSpan={3} className="border-r border-[#141413] px-1.5 py-1 align-top font-semibold">
                पक्षकारों का नाम
              </td>
              <td colSpan={3} className="px-2 py-1 font-semibold">
                {petitionerDisplay || '\u00A0'}
              </td>
            </tr>
            <tr className="border-b border-[#141413]">
              <td colSpan={3} className="px-2 py-0.5 text-center font-bold">
                विरुद्ध
              </td>
            </tr>
            <tr className="border-b border-[#141413]">
              <td colSpan={3} className="px-2 py-1 font-semibold">
                {respondentDisplay || '\u00A0'}
              </td>
            </tr>

            {/* Row 9: Wanted Documents 1-5 */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1.5 align-top font-semibold">
                वांछित प्रलेखों का विवरण जिसकी प्रमाणित प्रति चाही गई है (तिथि सहित)
              </td>
              <td colSpan={3} className="px-2 py-1">
                <ol className="space-y-0.5 tabular-nums-strict">
                  {extra.wantedDocs.map((doc, idx) => (
                    <li key={idx} className="flex gap-1.5">
                      <span className="font-semibold">{idx + 1}.</span>
                      <span>{doc || '\u00A0'}</span>
                    </li>
                  ))}
                </ol>
              </td>
            </tr>

            {/* Row 10: Total Pages & Proposed Fee */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                वांछित प्रलेखों के कुल पृष्ठों की संख्या
              </td>
              <td className="border-r border-[#141413] px-2 py-1 font-semibold tabular-nums-strict">
                {extra.totalPages > 0 ? `${extra.totalPages} पृष्ठ` : '\u00A0'}
              </td>
              <td colSpan={2} className="px-1.5 py-1">
                <div className="font-semibold">
                  प्रस्तावित शुल्क: ₹{estimatedFee}
                </div>
                <div className="text-[8.5px] text-[#575752]">
                  (पृष्ठ संख्या सामान्य 2 रु. एवं अर्जेन्ट 4 रु.)
                </div>
              </td>
            </tr>

            {/* Row 11: Party or Authorized Representative */}
            <tr className="border-b border-[#141413]">
              <td colSpan={3} className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                क्या आवेदक संबंधित प्रकरण में पक्षकार या पक्षकार का अधिकृत प्रतिनिधि है, हां या नहीं
              </td>
              <td className="px-2 py-1 text-center font-bold">
                {extra.isPartyOrAuthorized}
              </td>
            </tr>

            {/* Row 12: If Yes, Party Name */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                यदि हां तो पक्षकार का नाम
              </td>
              <td colSpan={3} className="px-2 py-1 font-medium">
                {extra.isPartyOrAuthorized === 'हाँ'
                  ? extra.applicantSide === 'वादी / आवेदन'
                    ? petitionerDisplay
                    : respondentDisplay
                  : '—'}
              </td>
            </tr>

            {/* Row 13: Non-Party Presiding Officer Permission */}
            <tr className="border-b border-[#141413]">
              <td colSpan={3} className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                यदि पक्षकार नहीं है तो क्या संबंधित पीठासीन अधिकारी अनुमति प्राप्त कर ली है, हां या नहीं
              </td>
              <td className="px-2 py-1 text-center">
                {extra.isPartyOrAuthorized === 'हाँ' ? 'लागू नहीं' : extra.presidingOfficerPermission}
              </td>
            </tr>

            {/* Row 14: Applicant Name & Full Address */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                आवेदक का नाम एवं पूर्ण पता :
              </td>
              <td colSpan={3} className="px-2 py-1">
                <span className="font-semibold">{advocateDisplay}</span>
                {chamberDisplay ? `, ${chamberDisplay}` : ''}
              </td>
            </tr>

            {/* Row 15: Mobile + Email/Fax */}
            <tr className="border-b border-[#141413]">
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                मोबाईल नं. / फोन नं. :
              </td>
              <td className="border-r border-[#141413] px-2 py-1 font-medium tabular-nums-strict">
                {fields.advocatePhone || '\u00A0'}
              </td>
              <td className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                ईमेल एवं फेक्स
              </td>
              <td className="px-2 py-1">{extra.emailOrFax || '\u00A0'}</td>
            </tr>

            {/* Row 16: Bar Registration Number */}
            <tr>
              <td colSpan={3} className="border-r border-[#141413] px-1.5 py-1 font-semibold">
                यदि आवेदन वादी/प्रतिवादी का अधिवक्ता है तो अपना रजिस्ट्रेशन नंबर लिखें :-
              </td>
              <td className="px-2 py-1 font-semibold tabular-nums-strict">
                {fields.barCouncilNo || '\u00A0'}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Declaration & Signature Block matching uploaded scan */}
        <p className="mt-2.5 text-[9.5px] leading-relaxed text-[#141413]">
          उपरोक्त समस्त विवरण मेरी जानकारी में सत्य एवं पूर्ण है। उक्त जानकारी असत्य अथवा अपूर्ण पाये जाने की दशा में प्रतिलिपि उपलब्ध कराए जाने में विलंब का दायित्व मुझ पर रहेगा।
        </p>

        <div className="mt-3 grid grid-cols-12 items-end gap-2 text-[10px]">
          <div className="col-span-4 space-y-1">
            <div>
              <span className="font-semibold">स्थान: </span>
              <span className="inline-block min-w-[70px] border-b border-dotted border-[#141413] px-1">
                {extra.filingPlace || extra.tehsilDistrict}
              </span>
            </div>
            <div>
              <span className="font-semibold">दिनांक: </span>
              <span className="inline-block min-w-[70px] border-b border-dotted border-[#141413] px-1 tabular-nums-strict">
                {dateDisplay}
              </span>
            </div>
          </div>

          <div className="col-span-4 space-y-1 text-center font-medium">
            <div className={extra.applicantSide === 'वादी / आवेदन' ? 'font-bold underline' : 'text-[#6E6E68]'}>
              अधिवक्ता वास्ते वादी / आवेदन
            </div>
            <div className={extra.applicantSide === 'प्रतिवादी / अनावेदक' ? 'font-bold underline' : 'text-[#6E6E68]'}>
              अधिवक्ता वास्ते प्रतिवादी / अनावेदक
            </div>
          </div>

          <div className="col-span-4 text-right font-semibold">
            (आवेदक के हस्ताक्षर)
            {includeAdvocateFooter && (
              <div className="mt-0.5 text-[9px] font-normal text-[#575752]">
                {advocateDisplay}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Office Endorsement Footer from physical Nakal Arji */}
      <div className="mt-3 border-t border-[#D1D1CA] pt-2 text-[9.5px] leading-relaxed text-[#141413]">
        <div>
          अभिलेख देख। प्रस्तावित सत्यप्रतिलिपि कुल पृष्ठ{' '}
          <span className="inline-block min-w-[60px] border-b border-dotted border-[#141413] text-center tabular-nums-strict">
            {extra.totalPages > 0 ? extra.totalPages : '\u00A0'}
          </span>{' '}
          की अनुमति दी जाती है।
        </div>
        <div className="font-semibold">
          Centralized Filing No. एवं Year आवश्यक रूप से भरें।
        </div>
      </div>
    </div>
  );
};
