import type { FormTemplateId } from '../types/models';

export interface CourtFormFieldValues {
  courtNameEn: string;
  courtNameHi: string;
  caseNumber: string;
  actSection: string;
  petitionerEn: string;
  petitionerHi: string;
  respondentEn: string;
  respondentHi: string;
  hearingDate: string;
  advocateNameEn: string;
  advocateNameHi: string;
  barCouncilNo: string;
  chamberAddressEn: string;
  chamberAddressHi: string;
  advocatePhone: string;
  filingPlace: string;
}

export interface CourtFormTemplate {
  id: FormTemplateId;
  nameEn: string;
  nameHi: string;
  shortCode: string;
  courtCategory: string;
  paperSize: 'Legal (8.5in x 14in)';
  leftMarginInches: 1.5;
  status: 'stub_ready_for_verified_template' | 'verified_court_format';
  templatePlugPath: string;
  requiredAttachmentsHintEn: string;
  requiredAttachmentsHintHi: string;
  bodySlotNoteEn: string;
  bodySlotNoteHi: string;
}

export const COURT_FORM_TEMPLATES: CourtFormTemplate[] = [
  {
    id: 'vakalatnama',
    nameEn: 'Vakalatnama (MP Rule 4(1))',
    nameHi: 'वकालतनामा (म.प्र. जिला न्यायालय)',
    shortCode: 'VKL-01',
    courtCategory: 'Advocates Act 1961 Rule 4(1) / MP District Courts',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/MpDistrictVerifiedForms.tsx',
    requiredAttachmentsHintEn: 'Affix MP State Bar Adhivakta Kalyan Nidhi Welfare Stamp + Court Fee Stamp + Prior Counsel NOC (if replacing).',
    requiredAttachmentsHintHi: 'म.प्र. राज्य अधिवक्ता कल्याण निधि स्टाम्प + कोर्ट फीस स्टाम्प + पूर्व अधिवक्ता की अनापत्ति (यदि लागू हो) चस्पा करें।',
    bodySlotNoteEn: 'Verified MP District Court Vakalatnama format active.',
    bodySlotNoteHi: 'सत्यापित म.प्र. जिला न्यायालय वकालतनामा प्रारूप सक्रिय।',
  },
  {
    id: 'nakal_arji',
    nameEn: 'Nakal Arji (Copying Application)',
    nameHi: 'प्रमाणित प्रतिलिपि आवेदन-पत्र (नकल अर्जी)',
    shortCode: 'NKL-02',
    courtCategory: 'Verified MP Copying Section Format',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/NakalArjiVerifiedForm.tsx',
    requiredAttachmentsHintEn: 'Specify Order Date, Ahlmad/Record Room status, Urgent (₹4/pg) or Ordinary (₹2/pg) fee & Centralized Filing No.',
    requiredAttachmentsHintHi: 'आदेश दिनांक, अहलमद/रिकॉर्ड रूम स्थिति, अर्जेन्ट (₹4/पृष्ठ) या सामान्य (₹2/पृष्ठ) शुल्क एवं Centralized Filing No. अवश्य भरें।',
    bodySlotNoteEn: 'Verified District Court Copying Section Nakal Arji format active.',
    bodySlotNoteHi: 'सत्यापित जिला न्यायालय नकल अर्जी प्रारूप सक्रिय।',
  },
  {
    id: 'fehrist',
    nameEn: 'Fehrist (List of Documents)',
    nameHi: 'फेहरिस्त फार्म (दस्तावेज़ सूची)',
    shortCode: 'FHR-03',
    courtCategory: 'Verified MP District Court Fehrist Format',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/FehristVerifiedForm.tsx',
    requiredAttachmentsHintEn: 'Serially numbered documents + Section 63 BSA, 2023 certificate (if electronic records).',
    requiredAttachmentsHintHi: 'क्रमांकित दस्तावेज़ + धारा 63 बीएसए, 2023 प्रमाणपत्र (इलेक्ट्रॉनिक साक्ष्य होने पर)।',
    bodySlotNoteEn: 'Verified District Court Fehrist Form format active.',
    bodySlotNoteHi: 'सत्यापित जिला न्यायालय फेहरिस्त फार्म प्रारूप सक्रिय।',
  },
  {
    id: 'haziri_maafi',
    nameEn: 'Haziri Maafi (Sec. 355 BNSS)',
    nameHi: 'हाजिरी माफी प्रार्थना पत्र (धारा 355 बीएनएसएस)',
    shortCode: 'HZM-04',
    courtCategory: 'Sec. 355 BNSS, 2023 (Old Sec. 317 CrPC) / MP',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/MpDistrictVerifiedForms.tsx',
    requiredAttachmentsHintEn: 'Attach medical prescription/proof if non-bailable stage + ensure counsel is physically present at call-out.',
    requiredAttachmentsHintHi: 'अजमानतीय चरण होने पर चिकित्सा पर्ची संलग्न करें एवं पुकार पर अधिवक्ता स्वयं उपस्थित रहें।',
    bodySlotNoteEn: 'Verified MP District Court Haziri Maafi format active.',
    bodySlotNoteHi: 'सत्यापित म.प्र. जिला न्यायालय हाजिरी माफी प्रारूप सक्रिय।',
  },
  {
    id: 'adjournment',
    nameEn: 'Adjournment Application (Order 17 R.1)',
    nameHi: 'स्थगन प्रार्थना पत्र (आदेश 17 नियम 1)',
    shortCode: 'ADJ-05',
    courtCategory: 'Order 17 Rule 1 r/w Sec. 151 CPC / Sec. 346 BNSS',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/MpDistrictVerifiedForms.tsx',
    requiredAttachmentsHintEn: 'State unavoidable ground clearly & serve advance copy to opposite counsel before call-out.',
    requiredAttachmentsHintHi: 'अपरिहार्य कारण स्पष्ट लिखें एवं पुकार से पूर्व विपक्षी अधिवक्ता को अग्रिम प्रति दें।',
    bodySlotNoteEn: 'Verified MP District Court Adjournment Application format active.',
    bodySlotNoteHi: 'सत्यापित म.प्र. जिला न्यायालय स्थगन प्रार्थना पत्र प्रारूप सक्रिय।',
  },
  {
    id: 'bail_application',
    nameEn: 'Regular Bail Application (Sec. 480/483 BNSS)',
    nameHi: 'नियमित जमानत आवेदन पत्र (धारा 480 / 483 बीएनएसएस)',
    shortCode: 'BAL-06',
    courtCategory: 'Sec. 480 (JMFC) / Sec. 483 (Sessions) BNSS, 2023',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/MpDistrictVerifiedForms.tsx',
    requiredAttachmentsHintEn: 'Attach sworn Affidavit of pairvikar/relative + certified copy of FIR + Vakalatnama (mandatory in MP courts).',
    requiredAttachmentsHintHi: 'पैरोकार/परिजन का शपथपत्र + प्राथमिकी की प्रति + वकालतनामा संलग्न करना अनिवार्य है।',
    bodySlotNoteEn: 'Verified MP District Court Regular Bail Application format active.',
    bodySlotNoteHi: 'सत्यापित म.प्र. जिला न्यायालय नियमित जमानत आवेदन पत्र सक्रिय।',
  },
  {
    id: 'sec_63_bsa',
    nameEn: 'Sec. 63(4) BSA Electronic Evidence Certificate',
    nameHi: 'धारा 63(4) बीएसए इलेक्ट्रॉनिक साक्ष्य प्रमाणपत्र',
    shortCode: 'BSA-07',
    courtCategory: 'Schedule Part A & Part B — BSA, 2023 (Old Sec. 65B)',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/MpDistrictVerifiedForms.tsx',
    requiredAttachmentsHintEn: 'Include exact Device Make/Model/IMEI + SHA-256 Hash value of electronic file + seal storage media.',
    requiredAttachmentsHintHi: 'डिवाइस का मॉडल/IMEI एवं इलेक्ट्रॉनिक फ़ाइल का SHA-256 हैश मान दर्ज कर सीलबंद मीडिया संलग्न करें।',
    bodySlotNoteEn: 'Verified Section 63(4) BSA Schedule Certificate active.',
    bodySlotNoteHi: 'सत्यापित धारा 63(4) बीएसए अनुसूची प्रमाणपत्र सक्रिय।',
  },
  {
    id: 'ni_138_notice',
    nameEn: 'Sec. 138 NI Act Legal Demand Notice',
    nameHi: 'धारा 138 NI Act विधिक मांग नोटिस',
    shortCode: 'NI-08',
    courtCategory: 'Negotiable Instruments Act, 1881 (Cheque Dishonour)',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/MpDistrictVerifiedForms.tsx',
    requiredAttachmentsHintEn: 'Dispatch via Registered Post AD / Speed Post within 30 days of Bank Return Memo receipt. Preserve postal receipt & tracking.',
    requiredAttachmentsHintHi: 'बैंक रिटर्न मेमो प्राप्ति के 30 दिनों के भीतर रजिस्टर्ड डाक / स्पीड पोस्ट से भेजें एवं डाक रसीद सुरक्षित रखें।',
    bodySlotNoteEn: 'Verified Sec. 138 NI Act statutory 15-day demand notice format active.',
    bodySlotNoteHi: 'सत्यापित धारा 138 NI Act 15-दिवसीय मांग नोटिस प्रारूप सक्रिय।',
  },
  {
    id: 'maintenance_144',
    nameEn: 'Maintenance Application (Sec. 144 BNSS)',
    nameHi: 'भरण-पोषण आवेदन पत्र (धारा 144 बीएनएसएस)',
    shortCode: 'MNT-09',
    courtCategory: 'Sec. 144 BNSS, 2023 (Old Sec. 125 CrPC) / Family Court',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/MpDistrictVerifiedForms.tsx',
    requiredAttachmentsHintEn: 'Attach Assets & Liabilities Affidavit (Rajnesh v. Neha compliance) + marriage proof + children school/birth records.',
    requiredAttachmentsHintHi: 'संपत्ति व देयता शपथपत्र (Rajnesh v. Neha) + विवाह प्रमाण + बच्चों के प्रमाणपत्र संलग्न करें।',
    bodySlotNoteEn: 'Verified Sec. 144 BNSS maintenance petition format active.',
    bodySlotNoteHi: 'सत्यापित धारा 144 बीएनएसएस भरण-पोषण आवेदन प्रारूप सक्रिय।',
  },
  {
    id: 'razinama',
    nameEn: 'Razinama / Compromise Application',
    nameHi: 'राजीनामा / समझौता आवेदन पत्र (धारा 359 BNSS)',
    shortCode: 'RZN-10',
    courtCategory: 'Sec. 359 BNSS (Old Sec. 320 CrPC) / Order 23 Rule 3 CPC',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/MpDistrictVerifiedForms.tsx',
    requiredAttachmentsHintEn: 'Both parties & respective advocates must sign and remain present in court for identity verification before order.',
    requiredAttachmentsHintHi: 'दोनों पक्षकार एवं उनके अधिवक्ता हस्ताक्षर कर न्यायालय में पहचान सत्यापन हेतु उपस्थित रहें।',
    bodySlotNoteEn: 'Verified joint Razinama / compounding application format active.',
    bodySlotNoteHi: 'सत्यापित संयुक्त राजीनामा / शमन आवेदन प्रारूप सक्रिय।',
  },
  {
    id: 'talwana_memo',
    nameEn: 'Talwana Memo (Process Fee & Summons)',
    nameHi: 'तलवाना मेमो (प्रोसेस फीस / समन आवेदन)',
    shortCode: 'TLW-11',
    courtCategory: 'MP/UP District Court Civil & Criminal Process Registry',
    paperSize: 'Legal (8.5in x 14in)',
    leftMarginInches: 1.5,
    status: 'verified_court_format',
    templatePlugPath: 'src/templates/verified/MpDistrictVerifiedForms.tsx',
    requiredAttachmentsHintEn: 'Affix prescribed Court Process Fee stamp + enclose duplicate summons/plaint copy for each respondent/witness.',
    requiredAttachmentsHintHi: 'निर्धारित प्रोसेस फीस स्टाम्प चस्पा करें एवं प्रत्येक प्रतिवादी/गवाह हेतु समन/वाद की अतिरिक्त प्रति संलग्न करें।',
    bodySlotNoteEn: 'Verified Talwana / Process Fee memo format active.',
    bodySlotNoteHi: 'सत्यापित तलवाना / प्रोसेस फीस मेमो प्रारूप सक्रिय।',
  },
];

export function getTemplateById(id: FormTemplateId): CourtFormTemplate {
  return COURT_FORM_TEMPLATES.find((t) => t.id === id) ?? COURT_FORM_TEMPLATES[0];
}
