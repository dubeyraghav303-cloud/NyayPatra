import type { CourtFormFieldValues } from '../templates/registry';
import { formatHearingDate } from './whatsapp';

export interface AutoMappedFieldMeta {
  token: string;
  labelEn: string;
  labelHi: string;
  source: 'case_db' | 'advocate_profile';
}

export interface CustomExtraField {
  key: string;
  label: string;
  defaultValue: string;
}

export interface SynthesizedCourtForm {
  id: string;
  shortCode: string;
  nameEn: string;
  nameHi: string;
  courtCategory: string;
  bodyTemplate: string;
  rawOcrText: string;
  createdAt: string;
  autoMappedTokens: string[];
  extraFields: CustomExtraField[];
  detectedFields?: Partial<{
    caseNumber: string;
    courtName: string;
    actSection: string;
  }>;
}

export const ALL_DATABASE_FIELD_TOKENS: AutoMappedFieldMeta[] = [
  { token: '{{COURT_NAME}}', labelEn: 'Court Name', labelHi: 'न्यायालय का नाम', source: 'case_db' },
  { token: '{{CASE_NUMBER}}', labelEn: 'Case Number', labelHi: 'प्रकरण क्रमांक', source: 'case_db' },
  { token: '{{ACT_SECTION}}', labelEn: 'Act & Sections', labelHi: 'अधिनियम एवं धाराएँ', source: 'case_db' },
  { token: '{{PETITIONER}}', labelEn: 'Petitioner', labelHi: 'वादी / परिवादी', source: 'case_db' },
  { token: '{{RESPONDENT}}', labelEn: 'Respondent', labelHi: 'प्रतिवादी / अभियुक्त', source: 'case_db' },
  { token: '{{HEARING_DATE}}', labelEn: 'Hearing Date', labelHi: 'सुनवाई दिनांक', source: 'case_db' },
  { token: '{{ADVOCATE_NAME}}', labelEn: 'Advocate Name', labelHi: 'अधिवक्ता का नाम', source: 'advocate_profile' },
  { token: '{{BAR_COUNCIL_NO}}', labelEn: 'Bar Enrollment No.', labelHi: 'बार पंजीयन क्र.', source: 'advocate_profile' },
  { token: '{{CHAMBER_ADDRESS}}', labelEn: 'Office Address', labelHi: 'कार्यालय पता', source: 'advocate_profile' },
  { token: '{{ADVOCATE_PHONE}}', labelEn: 'Advocate Phone', labelHi: 'अधिवक्ता मोबाइल', source: 'advocate_profile' },
];

const CUSTOM_FORMS_STORAGE_KEY = 'vakildesk_synthesized_forms_v2';

export function loadSynthesizedForms(): SynthesizedCourtForm[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FORMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SynthesizedCourtForm[]) : [];
  } catch {
    return [];
  }
}

export function saveSynthesizedForms(forms: SynthesizedCourtForm[]): void {
  try {
    localStorage.setItem(CUSTOM_FORMS_STORAGE_KEY, JSON.stringify(forms));
  } catch {
    // ignore quota errors
  }
}

/**
 * Enhances a photographed court form on an offscreen canvas (high-contrast grayscale)
 * to improve local OCR accuracy on mobile camera shots.
 */
async function preprocessImageForOcr(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1800;
        const scale = Math.min(1.5, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(url);
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.35 + 128));
          d[i] = contrasted;
          d[i + 1] = contrasted;
          d[i + 2] = contrasted;
        }
        ctx.putImageData(imgData, 0, 0);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function suggestFormNameFromOcr(text: string): { suggestedEn: string; suggestedHi: string } {
  const lower = text.toLowerCase();
  if (lower.includes('bail') || text.includes('जमानत')) {
    return { suggestedEn: 'Bail Application', suggestedHi: 'जमानत प्रार्थना पत्र' };
  }
  if (lower.includes('vakalatnama') || text.includes('वकालतनामा')) {
    return { suggestedEn: 'Vakalatnama (Verified Format)', suggestedHi: 'वकालतनामा (सत्यापित प्रारूप)' };
  }
  if (lower.includes('haziri') || lower.includes('exemption') || text.includes('हाजिरी')) {
    return { suggestedEn: 'Haziri Maafi Application', suggestedHi: 'हाजिरी माफी प्रार्थना पत्र' };
  }
  if (lower.includes('nakal') || lower.includes('certified copy') || text.includes('नकल')) {
    return { suggestedEn: 'Nakal Arji', suggestedHi: 'नकल अर्जी' };
  }
  if (lower.includes('fehrist') || lower.includes('list of documents') || text.includes('फेहरिस्त')) {
    return { suggestedEn: 'Fehrist (List of Documents)', suggestedHi: 'फेहरिस्त (दस्तावेज़ सूची)' };
  }
  if (lower.includes('adjournment') || text.includes('स्थगन')) {
    return { suggestedEn: 'Adjournment Application', suggestedHi: 'स्थगन प्रार्थना पत्र' };
  }
  if (lower.includes('affidavit') || text.includes('शपथपत्र')) {
    return { suggestedEn: 'Sworn Affidavit', suggestedHi: 'शपथपत्र' };
  }
  if (lower.includes('surety') || lower.includes('bond') || text.includes('जमानतनामा')) {
    return { suggestedEn: 'Surety Bond', suggestedHi: 'जमानतनामा / मुचलका' };
  }
  return { suggestedEn: '', suggestedHi: '' };
}

export interface DraftSynthesizedForm {
  suggestedNameEn: string;
  suggestedNameHi: string;
  bodyTemplate: string;
  rawOcrText: string;
  autoMappedTokens: string[];
  extraFields: CustomExtraField[];
  ocrSucceeded: boolean;
  detectedFields?: Partial<{
    caseNumber: string;
    courtName: string;
    actSection: string;
  }>;
}

/**
 * Automatically replaces physical form blanks & labels with live database tokens
 * ({{COURT_NAME}}, {{CASE_NUMBER}}, {{ACT_SECTION}}, {{PETITIONER}}, {{RESPONDENT}},
 * {{HEARING_DATE}}, {{ADVOCATE_NAME}}, {{BAR_COUNCIL_NO}}, {{CHAMBER_ADDRESS}}, {{ADVOCATE_PHONE}})
 * and guarantees core database fields are cleanly inserted into the synthesized form.
 */
export function buildAutoMappedDraft(rawText: string, formNameHint = ''): DraftSynthesizedForm {
  const cleanedLines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);

  const joined = cleanedLines.join('\n');
  const suggested = suggestFormNameFromOcr(joined);

  const caseMatch = joined.match(/\b([A-Z]{2,8}(?:\.[A-Z]+)?\s*\/\s*\d{1,6}\s*\/\s*\d{2,4})\b/);
  const actMatch = joined.match(/(?:u\/s|under\s+section|धारा)\s*[:.-]?\s*([A-Za-z0-9\s(),/.-]{2,45})/i);
  const courtLine = cleanedLines.find(
    (l) => /court\s+of|न्यायालय|magistrate|sessions|judge/i.test(l) && l.length < 110,
  );

  const extraFields: CustomExtraField[] = [];
  const addExtra = (key: string, label: string) => {
    if (!extraFields.some((f) => f.key === key)) {
      extraFields.push({ key, label, defaultValue: '' });
    }
  };

  let transformedLines = cleanedLines.map((line) => {
    let next = line;
    const blankRe = /_{3,}|\.{4,}|-{4,}/g;

    if (/(?:court\s+of|in\s+the\s+court|न्यायालय)/i.test(next) && blankRe.test(next)) {
      next = next.replace(blankRe, '{{COURT_NAME}}');
    } else if (/(?:case\s*no|crime\s*no|प्रकरण\s*क्र|वाद\s*क्र)/i.test(next)) {
      next = blankRe.test(next)
        ? next.replace(blankRe, '{{CASE_NUMBER}}')
        : `${next}: {{CASE_NUMBER}}`;
    } else if (/(?:under\s*section|u\/s|धारा|अधिनियम)/i.test(next)) {
      next = blankRe.test(next)
        ? next.replace(blankRe, '{{ACT_SECTION}}')
        : `${next} ({{ACT_SECTION}})`;
    } else if (/(?:petitioner|complainant|plaintiff|applicant|वादी|परिवादी|आवेदक)/i.test(next) && blankRe.test(next)) {
      next = next.replace(blankRe, '{{PETITIONER}}');
    } else if (/(?:respondent|accused|defendant|opposite\s*party|प्रतिवादी|अभियुक्त|अनावेदक)/i.test(next) && blankRe.test(next)) {
      next = next.replace(blankRe, '{{RESPONDENT}}');
    } else if (/(?:date|dated|tarikh|दिनांक|तारीख)/i.test(next) && blankRe.test(next)) {
      next = next.replace(blankRe, '{{HEARING_DATE}}');
    } else if (/(?:bar\s*council|enrollment|पंजीयन)/i.test(next) && blankRe.test(next)) {
      next = next.replace(blankRe, '{{BAR_COUNCIL_NO}}');
    } else if (/(?:chamber|address|चैम्बर|पता)/i.test(next) && blankRe.test(next)) {
      next = next.replace(blankRe, '{{CHAMBER_ADDRESS}}');
    } else if (/(?:mobile|phone|मोबाइल|दूरभाष)/i.test(next) && blankRe.test(next)) {
      next = next.replace(blankRe, '{{ADVOCATE_PHONE}}');
    } else if (/(?:advocate|counsel|अधिवक्ता)/i.test(next) && blankRe.test(next)) {
      next = next.replace(blankRe, '{{ADVOCATE_NAME}}');
    } else if (/(?:police\s*station|p\.s\.|थाना)/i.test(next)) {
      addExtra('POLICE_STATION', 'Police Station / थाना');
      next = blankRe.test(next)
        ? next.replace(blankRe, '{{CUSTOM_POLICE_STATION}}')
        : next;
    } else if (/(?:fir\s*no|अपराध\s*क्र)/i.test(next)) {
      addExtra('FIR_NO', 'FIR / Crime No.');
      next = blankRe.test(next) ? next.replace(blankRe, '{{CUSTOM_FIR_NO}}') : next;
    } else if (/(?:surety|जमानतदार)/i.test(next) && blankRe.test(next)) {
      addExtra('SURETY_NAME', 'Surety Name / जमानतदार');
      next = next.replace(blankRe, '{{CUSTOM_SURETY_NAME}}');
    } else if (blankRe.test(next)) {
      const idx = extraFields.length + 1;
      const key = `FIELD_${idx}`;
      addExtra(key, `Form Field ${idx}`);
      next = next.replace(blankRe, `{{CUSTOM_${key}}}`);
    }

    return next;
  });

  // If OCR returned minimal or no structured text, synthesize a clean auto-mapped court form body
  // with all database fields automatically wired in
  let bodyTemplate = transformedLines.join('\n\n').trim();
  const hasRealText = transformedLines.join(' ').replace(/[^a-zA-Z0-9\u0900-\u097F]/g, '').length >= 24;

  if (!hasRealText) {
    const label = formNameHint || suggested.suggestedEn || 'Application';
    addExtra('RELIEF_GROUNDS', 'Specific Grounds / Relief Sought');
    bodyTemplate = [
      `Most Respectfully Showeth (${label}):`,
      '1. That the above-numbered matter ({{CASE_NUMBER}}) under {{ACT_SECTION}} is pending before {{COURT_NAME}} and is fixed for hearing on {{HEARING_DATE}}.',
      '2. That {{PETITIONER}} / {{RESPONDENT}} respectfully submits the following grounds for the kind consideration of this Honourable Court: {{CUSTOM_RELIEF_GROUNDS}}',
      '3. That this filing is submitted through enrolled counsel {{ADVOCATE_NAME}} (Bar Enrollment: {{BAR_COUNCIL_NO}}, {{CHAMBER_ADDRESS}}, Tel: {{ADVOCATE_PHONE}}).',
      'PRAYER: It is therefore most humbly prayed that this Honourable Court may graciously be pleased to allow the present submission in the interest of justice.',
    ].join('\n\n');
  } else {
    // Ensure key database fields are present in the synthesized body so selecting a case auto-fills them
    const missingContextLines: string[] = [];
    if (!bodyTemplate.includes('{{CASE_NUMBER}}') && !bodyTemplate.includes('{{COURT_NAME}}')) {
      missingContextLines.push(
        'Matter Reference: {{CASE_NUMBER}} ({{ACT_SECTION}}) before {{COURT_NAME}} | Next Date: {{HEARING_DATE}}',
      );
    }
    if (!bodyTemplate.includes('{{PETITIONER}}') && !bodyTemplate.includes('{{RESPONDENT}}')) {
      missingContextLines.push('Parties: {{PETITIONER}} vs. {{RESPONDENT}}');
    }
    if (!bodyTemplate.includes('{{ADVOCATE_NAME}}')) {
      missingContextLines.push(
        'Filed through Counsel: {{ADVOCATE_NAME}} ({{BAR_COUNCIL_NO}})',
      );
    }
    if (missingContextLines.length > 0) {
      bodyTemplate = `${missingContextLines.join('\n')}\n\n${bodyTemplate}`;
    }
  }

  const autoMappedTokens = ALL_DATABASE_FIELD_TOKENS.map((m) => m.token).filter((token) =>
    bodyTemplate.includes(token),
  );

  return {
    suggestedNameEn: suggested.suggestedEn,
    suggestedNameHi: suggested.suggestedHi,
    bodyTemplate,
    rawOcrText: joined,
    autoMappedTokens,
    extraFields,
    ocrSucceeded: hasRealText,
    detectedFields: {
      caseNumber: caseMatch?.[1]?.replace(/\s+/g, ''),
      courtName: courtLine,
      actSection: actMatch?.[1]?.trim(),
    },
  };
}

/**
 * Runs 100% browser-local Tesseract.js OCR (Hindi + English) and produces a draft
 * with automatically inserted database tokens, ready for the lawyer to name & save as a new Form Type.
 */
export async function analyzeFormPhotoForNewType(
  file: File,
  onProgress?: (percent: number, stage: string) => void,
): Promise<DraftSynthesizedForm> {
  onProgress?.(10, 'Preparing high-contrast scan...');
  const processedDataUrl = await preprocessImageForOcr(file);

  try {
    onProgress?.(22, 'Reading Hindi & English text locally...');
    const tesseract = await import('tesseract.js');
    const worker = await tesseract.createWorker('eng+hin', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && typeof m.progress === 'number') {
          onProgress?.(Math.round(35 + m.progress * 58), 'Detecting form fields locally...');
        }
      },
    });

    const result = await worker.recognize(processedDataUrl);
    await worker.terminate();
    onProgress?.(96, 'Auto-mapping Case Diary & Advocate Profile fields...');

    const draft = buildAutoMappedDraft(result.data.text || '');
    onProgress?.(100, 'Ready to name and save');
    return draft;
  } catch {
    onProgress?.(100, 'Ready to name and save');
    return buildAutoMappedDraft('');
  }
}

/**
 * Finalizes a lawyer-named DraftSynthesizedForm into a saved SynthesizedCourtForm type.
 */
export function finalizeNewFormType(
  draft: DraftSynthesizedForm,
  nameEn: string,
  nameHi: string,
  editedBody: string,
  indexNumber: number,
): SynthesizedCourtForm {
  const cleanEn = nameEn.trim() || 'Custom Court Form';
  const cleanHi = nameHi.trim() || cleanEn;
  const codePrefix = cleanEn
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'F');

  const autoMappedTokens = ALL_DATABASE_FIELD_TOKENS.map((m) => m.token).filter((token) =>
    editedBody.includes(token),
  );

  return {
    id: `custom_${Date.now()}`,
    shortCode: `${codePrefix}-${String(indexNumber).padStart(2, '0')}`,
    nameEn: cleanEn,
    nameHi: cleanHi,
    courtCategory: 'Custom Scanned Court Format (Auto-Filled)',
    bodyTemplate: editedBody,
    rawOcrText: draft.rawOcrText,
    createdAt: new Date().toISOString(),
    autoMappedTokens,
    extraFields: draft.extraFields,
    detectedFields: draft.detectedFields,
  };
}

/**
 * Resolves all database tokens ({{CASE_NUMBER}}, {{COURT_NAME}}, {{PETITIONER}},
 * {{RESPONDENT}}, {{ACT_SECTION}}, {{HEARING_DATE}}, {{ADVOCATE_NAME}}, {{BAR_COUNCIL_NO}},
 * {{CHAMBER_ADDRESS}}, {{ADVOCATE_PHONE}}) AND any custom form-specific fields live!
 */
export function resolveSynthesizedBody(
  templateBody: string,
  fields: CourtFormFieldValues,
  previewLang: 'en' | 'hi',
  customValues: Record<string, string> = {},
): string {
  const court =
    previewLang === 'hi'
      ? fields.courtNameHi || fields.courtNameEn || 'माननीय न्यायालय'
      : fields.courtNameEn || fields.courtNameHi || 'Honourable Court';
  const petitioner =
    previewLang === 'hi'
      ? fields.petitionerHi || fields.petitionerEn || 'वादी / परिवादी'
      : fields.petitionerEn || fields.petitionerHi || 'Petitioner';
  const respondent =
    previewLang === 'hi'
      ? fields.respondentHi || fields.respondentEn || 'प्रतिवादी / अभियुक्त'
      : fields.respondentEn || fields.respondentHi || 'Respondent';
  const advocate =
    previewLang === 'hi'
      ? fields.advocateNameHi || fields.advocateNameEn || 'अधिवक्ता'
      : fields.advocateNameEn || fields.advocateNameHi || 'Advocate';
  const chamberAddress =
    previewLang === 'hi'
      ? fields.chamberAddressHi || fields.chamberAddressEn || ''
      : fields.chamberAddressEn || fields.chamberAddressHi || '';
  const dateText = formatHearingDate(fields.hearingDate, previewLang);

  let resolved = templateBody
    .replace(/\{\{COURT_NAME\}\}/g, court)
    .replace(/\{\{CASE_NUMBER\}\}/g, fields.caseNumber || '___ / 2026')
    .replace(/\{\{PETITIONER\}\}/g, petitioner)
    .replace(/\{\{RESPONDENT\}\}/g, respondent)
    .replace(/\{\{HEARING_DATE\}\}/g, dateText)
    .replace(/\{\{ADVOCATE_NAME\}\}/g, advocate)
    .replace(/\{\{BAR_COUNCIL_NO\}\}/g, fields.barCouncilNo || '___')
    .replace(/\{\{CHAMBER_ADDRESS\}\}/g, chamberAddress || '___')
    .replace(/\{\{ADVOCATE_PHONE\}\}/g, fields.advocatePhone || '___')
    .replace(/\{\{ACT_SECTION\}\}/g, fields.actSection || '___');

  // Resolve any custom form-specific fields
  resolved = resolved.replace(/\{\{CUSTOM_([A-Z0-9_]+)\}\}/g, (_, key: string) => {
    const val = customValues[key]?.trim();
    return val ? val : `[${key.replace(/_/g, ' ')}]`;
  });

  return resolved;
}
