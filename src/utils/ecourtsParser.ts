import type { NewCaseInput } from '../types/models';

export interface ParsedEcourtsCase extends NewCaseInput {
  cnr: string;
  sourceFormat: 'myCases.txt' | 'CNR' | 'eCourts Text' | 'CSV';
}

/**
 * Deterministic MP & UP District Establishment Code lookup from 16-char eCourts CNR prefix.
 * Format of CNR: [STATE:2][DISTRICT:2][EST:2][SERIAL:6][YEAR:4], e.g. MPIN010048212025
 */
const DISTRICT_PREFIX_MAP: Record<string, { en: string; hi: string }> = {
  MPIN: {
    en: 'District & Sessions Court Complex, Indore (M.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, इंदौर (म.प्र.)',
  },
  MPBP: {
    en: 'District & Sessions Court Complex, Bhopal (M.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, भोपाल (म.प्र.)',
  },
  MPJB: {
    en: 'District & Sessions Court Complex, Jabalpur (M.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, जबलपुर (म.प्र.)',
  },
  MPGW: {
    en: 'District & Sessions Court Complex, Gwalior (M.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, ग्वालियर (म.प्र.)',
  },
  MPUJ: {
    en: 'District & Sessions Court Complex, Ujjain (M.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, उज्जैन (म.प्र.)',
  },
  MPSG: {
    en: 'District & Sessions Court Complex, Sagar (M.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, सागर (म.प्र.)',
  },
  MPRW: {
    en: 'District & Sessions Court Complex, Rewa (M.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, रीवा (म.प्र.)',
  },
  MPRT: {
    en: 'District & Sessions Court Complex, Ratlam (M.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, रतलाम (म.प्र.)',
  },
  MPDW: {
    en: 'District & Sessions Court Complex, Dewas (M.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, देवास (म.प्र.)',
  },
  UPLK: {
    en: 'District & Sessions Court Complex, Lucknow (U.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, लखनऊ (उ.प्र.)',
  },
  UPAL: {
    en: 'District & Sessions Court Complex, Prayagraj (U.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, प्रयागराज (उ.प्र.)',
  },
  UPVR: {
    en: 'District & Sessions Court Complex, Varanasi (U.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, वाराणसी (उ.प्र.)',
  },
  UPKN: {
    en: 'District & Sessions Court Complex, Kanpur Nagar (U.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, कानपुर नगर (उ.प्र.)',
  },
  UPAG: {
    en: 'District & Sessions Court Complex, Agra (U.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, आगरा (उ.प्र.)',
  },
  UPGB: {
    en: 'District & Sessions Court Complex, Gautam Buddha Nagar (U.P.)',
    hi: 'जिला एवं सत्र न्यायालय परिसर, गौतम बुद्ध नगर (उ.प्र.)',
  },
};

function resolveCourtFromCnr(cnr: string): { en: string; hi: string } {
  const clean = cnr.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const prefix4 = clean.slice(0, 4);
  if (DISTRICT_PREFIX_MAP[prefix4]) {
    return DISTRICT_PREFIX_MAP[prefix4];
  }
  const state2 = clean.slice(0, 2);
  if (state2 === 'MP') {
    return {
      en: `District & Sessions Court (${prefix4}), Madhya Pradesh`,
      hi: `जिला एवं सत्र न्यायालय (${prefix4}), मध्य प्रदेश`,
    };
  }
  if (state2 === 'UP') {
    return {
      en: `District & Sessions Court (${prefix4}), Uttar Pradesh`,
      hi: `जिला एवं सत्र न्यायालय (${prefix4}), उत्तर प्रदेश`,
    };
  }
  return {
    en: `District Court Establishment (${prefix4 || 'eCourts'})`,
    hi: `जिला न्यायालय परिसर (${prefix4 || 'ई-कोर्ट्स'})`,
  };
}

function normalizeDateToIso(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
      return trimmed;
    }
    return '';
  }

  // DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY with strict calendar validation
  const dmy = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return '';
  }

  return '';
}

/**
 * RFC-4180 aware line splitter so quoted fields with commas (e.g. "Court of JMFC, Indore")
 * never shift columns.
 */
function splitDelimitedLine(line: string, sep: string): string[] {
  if (sep !== ',') {
    return line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
  }
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function splitParties(versusRaw: string): { petitioner: string; respondent: string } {
  const parts = versusRaw.split(/\s+(?:vs\.?|v\/s\.?|versus|बनाम|विरुद्ध)\s+/i);
  if (parts.length >= 2) {
    return {
      petitioner: parts[0].trim(),
      respondent: parts.slice(1).join(' vs. ').trim(),
    };
  }
  return { petitioner: versusRaw.trim(), respondent: '' };
}

/**
 * Deterministic parser for:
 * 1) Official eCourts Services mobile app `myCases.txt` export (JSON array/objects or pipe/tilde-delimited lines)
 * 2) CSV exports (CNR, Case No, Court, Petitioner, Respondent, Next Date, Stage, Act)
 * 3) Pasted eCourts Case Status / Daily Cause List blocks from services.ecourts.gov.in
 * 4) Raw lists of 16-character CNR numbers (e.g. MPIN010048212025 or MPBP02-001940-2024)
 */
export function parseEcourtsImportInput(rawInput: string): ParsedEcourtsCase[] {
  const text = rawInput.trim();
  if (!text) return [];

  // 1. Try JSON (`myCases.txt` v4+ JSON array or object wrapper)
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const arr: Array<Record<string, unknown>> = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.cases)
          ? parsed.cases
          : Array.isArray(parsed.myCases)
            ? parsed.myCases
            : [parsed];

      const out: ParsedEcourtsCase[] = [];
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const cnr = String(item.cnr || item.cino || item.CNR || item.cnr_number || '')
          .replace(/[^A-Z0-9]/gi, '')
          .toUpperCase();
        const courtFallback = resolveCourtFromCnr(cnr);
        const caseNo = String(
          item.case_no ||
            item.case_number ||
            item.reg_no ||
            item.type_name ||
            (cnr ? `CNR/${cnr.slice(6, 12)}/${cnr.slice(12, 16)}` : ''),
        ).trim();
        if (!caseNo && !cnr) continue;

        const pet = String(item.pet_name || item.petitioner || item.petitioner_en || 'Petitioner').trim();
        const res = String(item.res_name || item.respondent || item.respondent_en || 'Respondent').trim();

        out.push({
          cnr,
          sourceFormat: 'myCases.txt',
          case_number: caseNo,
          court_name_en: String(item.court_name || item.establishment_name || courtFallback.en),
          court_name_hi: String(item.court_name_hi || courtFallback.hi),
          petitioner_en: pet,
          petitioner_hi: '',
          respondent_en: res,
          respondent_hi: '',
          act_section: String(item.act_section || item.under_acts || 'Imported from eCourts'),
          case_stage: String(item.purpose_name || item.stage || item.case_stage || 'Next Hearing'),
          next_hearing_date: normalizeDateToIso(String(item.next_hearing_date || item.date_next_list || '')),
          previous_hearing_date: item.date_last_list ? normalizeDateToIso(String(item.date_last_list)) : '',
          client_phone: '',
          notes: cnr ? `Migrated from eCourts India Services (CNR: ${cnr})` : 'Migrated from eCourts India Services',
          status: String(item.disp_nature || item.status || '').toLowerCase().includes('disp')
            ? 'disposed'
            : 'active',
        });
      }
      if (out.length > 0) return out;
    } catch {
      // Fall through to text/CSV/CNR parsers
    }
  }

  // 2. Check for multi-line key-value eCourts web portal paste (e.g. "CNR Number : MPIN01..." / "Registration Number : ...")
  if (/(?:CNR\s*Number|Registration\s*Number|Next\s*Hearing\s*Date|Case\s*Stage)/i.test(text)) {
    const blocks = text.split(/\n{2,}(?=(?:Case\s*Type|CNR\s*Number|Court\s*Number))/i);
    const parsedBlocks: ParsedEcourtsCase[] = [];

    for (const block of blocks) {
      const cnrMatch = block.match(/([A-Z]{4}\d{2}[- ]?\d{6}[- ]?\d{4})/i);
      const cnr = cnrMatch ? cnrMatch[1].replace(/[^A-Z0-9]/gi, '').toUpperCase() : '';
      const regMatch = block.match(/(?:Registration\s*Number|Case\s*Number|Filing\s*Number)\s*[:\-]\s*([^\n]+)/i);
      const courtMatch = block.match(/(?:Court\s*Number\s*and\s*Judge|Court\s*Name|In\s*the\s*Court\s*of)\s*[:\-]\s*([^\n]+)/i);
      const nextDateMatch = block.match(/(?:Next\s*Hearing\s*Date|Next\s*Listing\s*Date)\s*[:\-]\s*([^\n]+)/i);
      const stageMatch = block.match(/(?:Case\s*Stage|Purpose\s*of\s*Hearing|Stage)\s*[:\-]\s*([^\n]+)/i);
      const actMatch = block.match(/(?:Under\s*Act\(s\)|Act\s*&\s*Section|Under\s*Section\(s\))\s*[:\-]\s*([^\n]+)/i);
      const petMatch = block.match(/(?:Petitioner(?:\s*and\s*Advocate)?)\s*[:\-]\s*([^\n]+)/i);
      const resMatch = block.match(/(?:Respondent(?:\s*and\s*Advocate)?)\s*[:\-]\s*([^\n]+)/i);
      const versusLine = block
        .split('\n')
        .find((l) => /\s+(?:vs\.?|v\/s\.?|versus|बनाम)\s+/i.test(l));

      const courtFallback = resolveCourtFromCnr(cnr);
      const split = versusLine ? splitParties(versusLine) : { petitioner: '', respondent: '' };
      const caseNo =
        regMatch?.[1]?.trim() ||
        (cnr ? `CNR/${cnr.slice(6, 12)}/${cnr.slice(12, 16)}` : '');

      if (caseNo || cnr) {
        parsedBlocks.push({
          cnr,
          sourceFormat: 'eCourts Text',
          case_number: caseNo,
          court_name_en: courtMatch?.[1]?.trim() || courtFallback.en,
          court_name_hi: courtFallback.hi,
          petitioner_en: petMatch?.[1]?.replace(/\d+\)\s*/, '').trim() || split.petitioner || 'Petitioner (Verify from Order Sheet)',
          petitioner_hi: '',
          respondent_en: resMatch?.[1]?.replace(/\d+\)\s*/, '').trim() || split.respondent || 'Respondent (Verify from Order Sheet)',
          respondent_hi: '',
          act_section: actMatch?.[1]?.trim() || 'eCourts Imported Matter',
          case_stage: stageMatch?.[1]?.trim() || 'Scheduled Hearing',
          next_hearing_date: normalizeDateToIso(nextDateMatch?.[1] || ''),
          previous_hearing_date: '',
          client_phone: '',
          notes: cnr ? `Imported from eCourts Case Status (CNR: ${cnr})` : 'Imported from eCourts Case Status',
          status: 'active',
        });
      }
    }
    if (parsedBlocks.length > 0) return parsedBlocks;
  }

  // 3. Delimited lines (`myCases.txt` pipe `|` / tilde `~`, CSV `,`, or TSV `\t`)
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const delimitedOut: ParsedEcourtsCase[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    // Skip obvious CSV header row
    if (idx === 0 && /(?:cnr|case_number|case no|petitioner)/i.test(line) && /[,|\t~]/.test(line)) {
      continue;
    }

    const sep = line.includes('|')
      ? '|'
      : line.includes('~')
        ? '~'
        : line.includes('\t')
          ? '\t'
          : line.includes(',')
            ? ','
            : null;

    if (sep) {
      const cols = splitDelimitedLine(line, sep);
      if (cols.length >= 3) {
        const cnrCandidate = cols.find((c) => /^[A-Z]{4}\d{2}[- ]?\d{6}[- ]?\d{4}$/i.test(c)) || '';
        const cnr = cnrCandidate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
        const courtFallback = resolveCourtFromCnr(cnr);

        // Extract date column (last valid date token prefers hearing date over filing date)
        const nonCnrCols = cols.filter((c) => c !== cnrCandidate);
        const dateIdx = nonCnrCols.findIndex((c) => normalizeDateToIso(c) !== '');
        const dateCol = dateIdx >= 0 ? nonCnrCols[dateIdx] : '';
        const remaining = nonCnrCols.filter((_, i) => i !== dateIdx);

        const currentYear = new Date().getFullYear();
        const caseNo =
          remaining[0] || (cnr ? `CNR/${cnr.slice(6, 12)}/${cnr.slice(12, 16)}` : `EC/${idx + 1}/${currentYear}`);

        const combinedParties = /\s+(?:vs\.?|v\/s\.?|versus|बनाम|विरुद्ध)\s+/i.test(remaining[1] || '');
        let petitioner = remaining[1] || 'Petitioner';
        let respondent = remaining[2] || 'Respondent';
        let stageCol = '';
        let courtCol = '';
        let actCol = '';

        if (combinedParties) {
          // Combined format: [CaseNo, "Pet vs Res", Stage, Court, Act?]
          const sp = splitParties(remaining[1]);
          petitioner = sp.petitioner;
          respondent = sp.respondent || 'Respondent';
          stageCol = remaining[2] || 'Hearing';
          courtCol = remaining[3] || courtFallback.en;
          actCol = remaining[4] || '';
        } else {
          // Separate format: [CaseNo, Petitioner, Respondent, Stage, Court, Act?]
          stageCol = remaining[3] || 'Hearing';
          courtCol = remaining[4] || courtFallback.en;
          actCol = remaining[5] || '';
        }

        // Guard against swapped Court vs Act heuristic if courtCol looks purely like an act section
        if (!actCol && /\b(?:IPC|BNS|CrPC|BNSS|IEA|BSA|CPC|NI Act)\b/i.test(courtCol) && /\b(?:court|jmfc|cjm|sessions|district|judge|tribunal|sdm)\b/i.test(stageCol)) {
          const tmp = stageCol;
          stageCol = 'Hearing';
          actCol = courtCol;
          courtCol = tmp;
        }

        delimitedOut.push({
          cnr,
          sourceFormat: sep === '|' || sep === '~' ? 'myCases.txt' : 'CSV',
          case_number: caseNo,
          court_name_en: courtCol || courtFallback.en,
          court_name_hi: courtFallback.hi,
          petitioner_en: petitioner,
          petitioner_hi: '',
          respondent_en: respondent,
          respondent_hi: '',
          act_section: actCol || 'eCourts Migrated Record',
          case_stage: stageCol || 'Hearing',
          next_hearing_date: normalizeDateToIso(dateCol),
          previous_hearing_date: '',
          client_phone: '',
          notes: cnr ? `Migrated from eCourts file (CNR: ${cnr})` : 'Migrated from eCourts CSV/text file',
          status: 'active',
        });
        continue;
      }
    }

    // 4. Standalone 16-character CNR numbers anywhere on the line
    const cnrMatches = line.match(/[A-Z]{4}\d{2}[- ]?\d{6}[- ]?\d{4}/gi);
    if (cnrMatches) {
      for (const rawCnr of cnrMatches) {
        const cnr = rawCnr.replace(/[^A-Z0-9]/gi, '').toUpperCase();
        const serial = String(Number(cnr.slice(6, 12)) || cnr.slice(6, 12));
        const year = cnr.slice(12, 16);
        const court = resolveCourtFromCnr(cnr);
        delimitedOut.push({
          cnr,
          sourceFormat: 'CNR',
          case_number: `CNR-${serial}/${year}`,
          court_name_en: court.en,
          court_name_hi: court.hi,
          petitioner_en: 'eCourts Imported Party (Edit Name)',
          petitioner_hi: '',
          respondent_en: 'Opposite Party',
          respondent_hi: '',
          act_section: `CNR ${cnr}`,
          case_stage: 'Awaiting Cause-List Sync',
          next_hearing_date: '',
          previous_hearing_date: '',
          client_phone: '',
          notes: `Imported via 16-digit eCourts CNR: ${cnr}`,
          status: 'active',
        });
      }
    }
  }

  return delimitedOut;
}

export const SAMPLE_ECOURTS_EXPORT = `MPIN010048922025|RCT/4892/2025|State of M.P. (P.S. Tukoganj) vs. Deepak Malhotra|28-12-2026|Framing of Charge|Court of JMFC, Indore|BNS 318(4), 336(2)
MPBP020017402025|CS/1740/2025|Narmada Traders vs. Shivam Infra Pvt. Ltd.|04-01-2027|Written Statement|3rd Civil Judge Senior Division, Bhopal|Order 37 CPC Summary Suit
UPLK010033192025|CRL.APPEAL/331/2025|Suresh Chandra Dubey vs. State of U.P.|08-01-2027|Arguments on Suspension of Sentence|Additional Sessions Judge-II, Lucknow|BNSS 430 (Old CrPC 389)
MPGW010021052024|MACC/2105/2024|Smt. Kavita Tomar vs. National Insurance Co. Ltd.|12-01-2027|Claimant Evidence|Motor Accident Claims Tribunal, Gwalior|MV Act Sec. 166`;
