import type { CourtFormFieldValues } from '../templates/registry';
import type { FehristExtraData } from '../templates/verified/FehristVerifiedForm';
import type { NakalArjiExtraData } from '../templates/verified/NakalArjiVerifiedForm';
import type { MpCourtExtraFields } from '../templates/verified/MpDistrictVerifiedForms';
import { formatHearingDate } from './whatsapp';

// Windows MS Word PCs in MP/UP district courts ship Nirmala UI / Mangal for Devanagari complex scripts
const DOCX_FONT = {
  ascii: 'Nirmala UI',
  hAnsi: 'Nirmala UI',
  cs: 'Nirmala UI',
};

export interface DocxExportOptions {
  templateId: string;
  titleEn: string;
  titleHi: string;
  paperSize: 'legal' | 'a4';
  includeBindingMargin: boolean;
  includeAdvocateFooter: boolean;
  fields: CourtFormFieldValues;
  fehristData: FehristExtraData;
  nakalData: NakalArjiExtraData;
  mpExtra: MpCourtExtraFields;
  customResolvedBody?: string;
}

// Twips conversion: 1 inch = 1440 twips
const INCH = 1440;

export async function exportCourtFormToDocx(options: DocxExportOptions): Promise<string> {
  // Dynamically load docx only when user exports so FormStudio loads faster
  const {
    AlignmentType,
    Document,
    Packer,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
    BorderStyle,
  } = await import('docx');

  function p(text: string, opts?: { bold?: boolean; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; spacingAfter?: number }) {
    return new Paragraph({
      alignment: opts?.align ?? AlignmentType.LEFT,
      spacing: { after: opts?.spacingAfter ?? 120, line: 320 },
      children: [
        new TextRun({
          text,
          bold: opts?.bold ?? false,
          size: opts?.size ?? 24,
          font: DOCX_FONT,
        }),
      ],
    });
  }

  function cell(text: string, opts?: { bold?: boolean; widthPct?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] }) {
    return new TableCell({
      width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
      margins: { top: 80, bottom: 80, left: 100, right: 100 },
      children: [
        new Paragraph({
          alignment: opts?.align ?? AlignmentType.LEFT,
          children: [
            new TextRun({
              text,
              bold: opts?.bold ?? false,
              size: 21,
              font: DOCX_FONT,
            }),
          ],
        }),
      ],
    });
  }

  const {
    templateId,
    titleEn,
    titleHi,
    paperSize,
    includeBindingMargin,
    includeAdvocateFooter,
    fields,
    fehristData,
    nakalData,
    mpExtra,
    customResolvedBody,
  } = options;

  const pageWidth = paperSize === 'legal' ? Math.round(8.5 * INCH) : Math.round(8.27 * INCH);
  const pageHeight = paperSize === 'legal' ? Math.round(14 * INCH) : Math.round(11.69 * INCH);
  const leftMargin = includeBindingMargin ? Math.round(1.5 * INCH) : Math.round(0.75 * INCH);

  const courtHi = fields.courtNameHi || fields.courtNameEn || 'माननीय न्यायालय';
  const petHi = fields.petitionerHi || fields.petitionerEn || 'वादी / परिवादी';
  const resHi = fields.respondentHi || fields.respondentEn || 'प्रतिवादी / अभियुक्त';
  const advHi = fields.advocateNameHi || fields.advocateNameEn || '';
  const dateHi = formatHearingDate(fields.hearingDate, 'hi');

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

  if (templateId === 'fehrist') {
    children.push(
      p('॥ श्री ॥', { align: AlignmentType.CENTER, size: 22, spacingAfter: 60 }),
      p('फेहरिस्त फार्म', { align: AlignmentType.CENTER, bold: true, size: 36, spacingAfter: 120 }),
      p(`मुकदमा नं.: ${fields.caseNumber || '________'}`, { align: AlignmentType.RIGHT, bold: true }),
      p(`न्यायालय श्रीमान ${courtHi} इन्हों के न्यायालय में`, { bold: true }),
      p(`${petHi}   —   वादी`),
      p('विरुद्ध', { align: AlignmentType.CENTER, bold: true }),
      p(`${resHi}   —   प्रतिवादी`),
      p(`दावा रुपये: ${fehristData.claimAmount || '________'}`, { align: AlignmentType.CENTER }),
      p(`इसमें मैं ${fehristData.purposeClause} पुराने के लिए नीचे मुजब कागजात पेश करता हूँ।`),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 6, color: '141413' },
          bottom: { style: BorderStyle.SINGLE, size: 6, color: '141413' },
          left: { style: BorderStyle.SINGLE, size: 6, color: '141413' },
          right: { style: BorderStyle.SINGLE, size: 6, color: '141413' },
          insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '141413' },
          insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '141413' },
        },
        rows: [
          new TableRow({
            children: [
              cell('अ.क्र.', { bold: true, widthPct: 8, align: AlignmentType.CENTER }),
              cell('दस्तावेज का वर्णन', { bold: true, widthPct: 50, align: AlignmentType.CENTER }),
              cell('मिति या तारीख', { bold: true, widthPct: 15, align: AlignmentType.CENTER }),
              cell('असल या नकल', { bold: true, widthPct: 15, align: AlignmentType.CENTER }),
              cell('नहीं', { bold: true, widthPct: 12, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              cell('1', { bold: true, align: AlignmentType.CENTER }),
              cell('2', { bold: true, align: AlignmentType.CENTER }),
              cell('3', { bold: true, align: AlignmentType.CENTER }),
              cell('4', { bold: true, align: AlignmentType.CENTER }),
              cell('5', { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
          ...fehristData.rows.map(
            (r, i) =>
              new TableRow({
                children: [
                  cell(r.description ? String(i + 1) : '', { align: AlignmentType.CENTER }),
                  cell(r.description || ''),
                  cell(r.docDate || '', { align: AlignmentType.CENTER }),
                  cell(r.description ? r.originalOrCopy : '', { align: AlignmentType.CENTER }),
                  cell(r.remarks || '', { align: AlignmentType.CENTER }),
                ],
              }),
          ),
        ],
      }),
      p(`स्थान: ${fehristData.filingPlace}   |   दिनांक: ${dateHi}`, { spacingAfter: 80 }),
    );
  } else if (templateId === 'nakal_arji') {
    const rate = nakalData.urgency === 'अर्जेन्ट' ? 4 : 2;
    const fee = Math.max(0, nakalData.totalPages) * rate;
    children.push(
      p('प्रमाणित प्रतिलिपि प्राप्त करने हेतु आवेदन-पत्र', {
        align: AlignmentType.CENTER,
        bold: true,
        size: 32,
        spacingAfter: 120,
      }),
      p(`मुख्य प्रतिलिपिकार, प्रतिलिपि विभाग, ${nakalData.copyingDepartment}, तहसील/जिला ${nakalData.tehsilDistrict}`),
      p('निम्नलिखित विवरण के प्रलेखों की प्रमाणित प्रति प्रदान करने का कष्ट करें -'),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ children: [cell('न्यायाधीश का नाम', { bold: true, widthPct: 35 }), cell(nakalData.judgeName || '')] }),
          new TableRow({ children: [cell('न्यायालय का पद नाम', { bold: true }), cell(courtHi)] }),
          new TableRow({ children: [cell('प्रकरण सिविल/क्रिमिनल', { bold: true }), cell(`${nakalData.caseNature} | ${nakalData.caseType}`)] }),
          new TableRow({ children: [cell('प्रकरण क्र. / Centralized Filing No.', { bold: true }), cell(nakalData.centralizedFilingNo || fields.caseNumber)] }),
          new TableRow({ children: [cell('अग्रिम पेशी दिनांक', { bold: true }), cell(dateHi)] }),
          new TableRow({ children: [cell('अर्जेन्ट / साधारण एवं प्रयोजन', { bold: true }), cell(`${nakalData.urgency} | ${nakalData.purpose}`)] }),
          new TableRow({ children: [cell('पक्षकारों का नाम', { bold: true }), cell(`${petHi} विरुद्ध ${resHi}`)] }),
          new TableRow({
            children: [
              cell('वांछित प्रलेखों का विवरण', { bold: true }),
              cell(nakalData.wantedDocs.map((d, i) => `${i + 1}. ${d}`).join('\n')),
            ],
          }),
          new TableRow({ children: [cell('कुल पृष्ठ एवं प्रस्तावित शुल्क', { bold: true }), cell(`${nakalData.totalPages} पृष्ठ | प्रस्तावित शुल्क: ₹${fee}`)] }),
          new TableRow({ children: [cell('आवेदक का नाम, पता एवं मोबाइल', { bold: true }), cell(`${advHi}, ${fields.chamberAddressHi || fields.chamberAddressEn}, मो.: ${fields.advocatePhone}`)] }),
          new TableRow({ children: [cell('अधिवक्ता रजिस्ट्रेशन नंबर', { bold: true }), cell(fields.barCouncilNo)] }),
        ],
      }),
      p('उपरोक्त समस्त विवरण मेरी जानकारी में सत्य एवं पूर्ण है। उक्त जानकारी असत्य अथवा अपूर्ण पाये जाने की दशा में प्रतिलिपि उपलब्ध कराए जाने में विलंब का दायित्व मुझ पर रहेगा।', {
        size: 20,
      }),
      p(`स्थान: ${nakalData.filingPlace}   |   दिनांक: ${dateHi}   |   (आवेदक के हस्ताक्षर)`),
    );
  } else if (customResolvedBody) {
    children.push(
      p(courtHi, { align: AlignmentType.CENTER, bold: true, size: 28 }),
      p(`Case No.: ${fields.caseNumber}   |   ${fields.actSection}`, { align: AlignmentType.CENTER, bold: true }),
      p(`${petHi}   vs.   ${resHi}`, { align: AlignmentType.CENTER, bold: true }),
      p(titleHi || titleEn, { align: AlignmentType.CENTER, bold: true, size: 28 }),
      ...customResolvedBody.split(/\n+/).map((line) => p(line)),
    );
  } else {
    // Verified MP Forms: Vakalatnama, Haziri Maafi, Adjournment, Bail Application, Sec 63 BSA
    children.push(
      p(`न्यायालय श्रीमान् ${courtHi}`, { align: AlignmentType.CENTER, bold: true, size: 28 }),
      p(`प्रकरण क्रमांक: ${fields.caseNumber || '_____ / 2026'}${fields.actSection ? ` | धारा: ${fields.actSection}` : ''}`, {
        align: AlignmentType.CENTER,
        bold: true,
      }),
      p(`${petHi}   विरुद्ध   ${resHi}`, { align: AlignmentType.CENTER, bold: true }),
      p(titleHi || titleEn, { align: AlignmentType.CENTER, bold: true, size: 30, spacingAfter: 160 }),
    );

    if (templateId === 'vakalatnama') {
      children.push(
        p(`मैं / हम पक्षकार (${mpExtra.clientSide}) एतद्द्वारा अधिवक्ता ${advHi} (पंजीयन क्र. ${fields.barCouncilNo}) को उपरोक्त प्रकरण में उपस्थित होने, अभिवचन करने, आवेदन/दस्तावेज प्रस्तुत करने एवं संपूर्ण विधिक कार्यवाही हेतु प्राधिकृत करता हूँ / करते हैं।`),
        p(`साक्ष्यस्वरूप आज दिनांक ${dateHi} को स्थान ${mpExtra.filingPlace} में हस्ताक्षरित किया।`),
      );
    } else if (templateId === 'haziri_maafi') {
      children.push(
        p('आवेदन-पत्र अंतर्गत धारा 355 भारतीय नागरिक सुरक्षा संहिता, 2023 (पूर्व धारा 317 दं.प्र.सं.)', { bold: true }),
        p(`1. यह कि उपरोक्त प्रकरण में आज दिनांक ${dateHi} को पेशी नियत है।`),
        p(`2. यह कि अभियुक्त ${mpExtra.absenceReason} आज व्यक्तिगत रूप से उपस्थित होने में असमर्थ है।`),
        p('3. यह कि अभियुक्त की ओर से अधिवक्ता उपस्थित हैं एवं अभियुक्त की पहचान विवादित नहीं है।'),
        p('प्रार्थना: अतः आज की व्यक्तिगत उपस्थिति से छूट (हाजिरी माफी) प्रदान करने की कृपा करें।', { bold: true }),
      );
    } else if (templateId === 'adjournment') {
      children.push(
        p(`अंतर्गत ${mpExtra.adjournmentLaw}`, { bold: true }),
        p(`1. यह कि उपरोक्त प्रकरण आज दिनांक ${dateHi} को सुनवाई हेतु नियत है।`),
        p(`2. यह कि ${mpExtra.adjournmentReason} आज की कार्यवाही स्थगित किया जाना न्यायहित में आवश्यक है।`),
        p('प्रार्थना: अतः आज की कार्यवाही स्थगित कर आगामी उचित पेशी तिथि नियत करने की कृपा करें।', { bold: true }),
      );
    } else if (templateId === 'bail_application') {
      children.push(
        p(`अपराध क्र.: ${mpExtra.crimeNo || '___'} | थाना: ${mpExtra.policeStation} | धारा: ${fields.actSection}`, { bold: true }),
        p(`भारतीय नागरिक सुरक्षा संहिता, 2023 की धारा ${mpExtra.bailSection} के अंतर्गत जमानत आवेदन`, { bold: true }),
        p('1. प्रार्थी पूर्णतः निर्दोष है एवं उसका कोई पूर्व आपराधिक रिकॉर्ड नहीं है।'),
        p('2. प्रार्थी मध्यप्रदेश का स्थायी निवासी है एवं माननीय न्यायालय की समस्त जमानत शर्तों का पालन करने हेतु तत्पर है।'),
        p('प्रार्थना: अतः प्रार्थी का जमानत आवेदन स्वीकार कर रिहा करने का आदेश पारित करें।', { bold: true }),
      );
    } else if (templateId === 'sec_63_bsa') {
      children.push(
        p('THE SCHEDULE — Certificate under Section 63(4)(c) of Bharatiya Sakshya Adhiniyam, 2023', { bold: true }),
        p(`PART A (Deponent): ${mpExtra.deponentName || petHi}`),
        p(`Electronic Record: ${mpExtra.recordDescription}`),
        p(`Device Details: ${mpExtra.deviceDescription}`),
        p(`SHA-256 Hash: ${mpExtra.sha256Hash || '________________'}`),
        p('Certified that the device was operating properly in the ordinary course of activities and the output faithfully reproduces the original electronic record without tampering.'),
        p('PART B (Technical Expert Verification): Signature & Qualification of Expert ________________'),
      );
    } else if (templateId === 'ni_138_notice') {
      children.push(
        p('पंजीकृत डाक ए.डी. / स्पीड पोस्ट द्वारा — धारा 138 NI Act विधिक मांग नोटिस', { bold: true, align: AlignmentType.CENTER }),
        p(`प्रति: ${resHi}`),
        p(`मेरे पक्षकार ${petHi} के निर्देशानुसार सूचित किया जाता है कि आपने चेक क्र. ${mpExtra.chequeNo || '____'} दिनांक ${mpExtra.chequeDate || '____'} राशि ₹${mpExtra.chequeAmount || '____'} बैंक ${mpExtra.chequeBank} जारी किया, जो बैंक रिटर्न मेमो दिनांक ${mpExtra.returnMemoDate || '____'} को अनादरित हो गया।`),
        p(`अतः इस नोटिस प्राप्ति के 15 दिवस के भीतर राशि ₹${mpExtra.chequeAmount || '____'} अदा करें, अन्यथा धारा 138/142 NI Act में परिवाद प्रस्तुत किया जाएगा।`, { bold: true }),
      );
    } else if (templateId === 'maintenance_144') {
      children.push(
        p('धारा 144 भारतीय नागरिक सुरक्षा संहिता, 2023 (पूर्व धारा 125 CrPC) — भरण-पोषण आवेदन', { bold: true }),
        p(`1. प्रार्थीगण (${mpExtra.dependentsDetail}) अनावेदक के विधिपूर्ण आश्रित हैं एवं स्वयं के भरण-पोषण में असमर्थ हैं।`),
        p('2. अनावेदक बिना पर्याप्त कारण के भरण-पोषण से इनकार/उपेक्षा कर रहा है।'),
        p('3. माननीय सर्वोच्च न्यायालय के निर्णय Rajnesh v. Neha के अनुरूप शपथपत्र संलग्न है।'),
        p(`प्रार्थना: अनावेदक को प्रतिमाह ₹${mpExtra.monthlyMaintenance} भरण-पोषण देने का आदेश पारित करें।`, { bold: true }),
      );
    } else if (templateId === 'razinama') {
      children.push(
        p('संयुक्त राजीनामा / समझौता आवेदन पत्र (धारा 359 BNSS / आदेश 23 नियम 3 CPC)', { bold: true, align: AlignmentType.CENTER }),
        p(`${mpExtra.compromiseTerms}`),
        p('अतः राजीनामा स्वीकार कर प्रकरण समाप्त / दोषमुक्त करने का आदेश पारित करें।', { bold: true }),
        p(`हस्ताक्षर प्रथम पक्ष: ________________          हस्ताक्षर द्वितीय पक्ष: ________________`),
      );
    } else if (templateId === 'talwana_memo') {
      children.push(
        p(`तलवाना मेमो (प्रोसेस फीस स्टाम्प: ₹${mpExtra.processFeeAmount})`, { bold: true, align: AlignmentType.CENTER }),
        p(`आदेशिका / प्राप्तकर्ता विवरण: ${mpExtra.talwanaRecipients}`),
        p('समन एवं वाद-पत्र की अतिरिक्त प्रतियाँ संलग्न कर प्रस्तुत की जा रही हैं।'),
      );
    }
  }

  if (includeAdvocateFooter) {
    children.push(
      p('', { spacingAfter: 160 }),
      p(`${advHi}`, { align: AlignmentType.RIGHT, bold: true, spacingAfter: 40 }),
      p(`Bar Enrollment: ${fields.barCouncilNo} | ${fields.advocatePhone}`, {
        align: AlignmentType.RIGHT,
        size: 20,
        spacingAfter: 40,
      }),
      p(fields.chamberAddressHi || fields.chamberAddressEn || '', {
        align: AlignmentType.RIGHT,
        size: 19,
      }),
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: pageWidth, height: pageHeight },
            margin: {
              top: INCH,
              bottom: INCH,
              right: Math.round(0.75 * INCH),
              left: leftMargin,
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeSlug = (fields.caseNumber || templateId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `NyayPatra_${templateId}_${safeSlug}_${paperSize.toUpperCase()}.docx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}
