import type {
  AdvocateProfile,
  CaseErrand,
  CaseRecord,
  ConflictMatch,
  NewCaseInput,
  StatuteMapping,
} from '../types/models';
import { STATUTES_SEED } from '../data/statutesSeed';
import { buildDemoCasesSeed } from '../data/demoCasesSeed';
import { loadErrands, saveErrands } from './errands';
import { loadFeeEntries, saveFeeEntries, type FeeLedgerEntry } from './fees';
import { loadSynthesizedForms, saveSynthesizedForms, type SynthesizedCourtForm } from '../utils/formSynthesizer';

const STORAGE_KEYS = {
  PROFILE: 'vakildesk_profile_v1',
  CASES: 'vakildesk_cases_v1',
  STATUTES: 'vakildesk_statutes_v3',
  NEXT_CASE_ID: 'vakildesk_next_case_id_v1',
  LAST_BACKUP_AT: 'vakildesk_last_backup_at_v1',
};

const DEFAULT_PROFILE: AdvocateProfile = {
  id: 1,
  full_name_en: 'Adv. Rajeshwar Prasad Dubey',
  full_name_hi: 'अधिवक्ता राजेश्वर प्रसाद दुबे',
  bar_council_no: 'MP/1842/2014',
  chamber_address_en: 'Office 42, District Court Complex, MG Road, Indore (M.P.)',
  chamber_address_hi: 'कार्यालय क्र. 42, जिला न्यायालय परिसर, एम.जी. रोड, इंदौर (म.प्र.)',
  phone: '+91 98260 44110',
  pin_hash: '',
};

interface TauriSqlDatabase {
  execute(query: string, bindValues?: unknown[]): Promise<{ rowsAffected: number; lastInsertId?: number }>;
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
}

let tauriDb: TauriSqlDatabase | null = null;
let initialized = false;
let runtimeMode: 'sqlite-tauri' | 'browser-local' = 'browser-local';

export function getRuntimeMode(): 'sqlite-tauri' | 'browser-local' {
  return runtimeMode;
}

function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

/**
 * Local SHA-256 PIN hashing (deterministic, zero network).
 */
export async function hashPin(pin: string): Promise<string> {
  const salted = `vakildesk::chamber::${pin.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(salted);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic FNV-1a fallback if crypto.subtle is unavailable
  let h = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

// ============================================================================
// SQLite Migrations (Tauri v2 @tauri-apps/plugin-sql)
// ============================================================================
async function runSqliteMigrations(db: TauriSqlDatabase): Promise<void> {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS advocate_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      full_name_en TEXT NOT NULL DEFAULT '',
      full_name_hi TEXT NOT NULL DEFAULT '',
      bar_council_no TEXT NOT NULL DEFAULT '',
      chamber_address_en TEXT NOT NULL DEFAULT '',
      chamber_address_hi TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      pin_hash TEXT NOT NULL DEFAULT ''
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_number TEXT NOT NULL,
      court_name_en TEXT NOT NULL DEFAULT '',
      court_name_hi TEXT NOT NULL DEFAULT '',
      petitioner_en TEXT NOT NULL DEFAULT '',
      petitioner_hi TEXT NOT NULL DEFAULT '',
      respondent_en TEXT NOT NULL DEFAULT '',
      respondent_hi TEXT NOT NULL DEFAULT '',
      act_section TEXT NOT NULL DEFAULT '',
      case_stage TEXT NOT NULL DEFAULT '',
      next_hearing_date TEXT NOT NULL DEFAULT '',
      previous_hearing_date TEXT NOT NULL DEFAULT '',
      client_phone TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disposed')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // FTS5 virtual table for sub-5ms offline full-text search
  await db.execute(`
    CREATE VIRTUAL TABLE IF NOT EXISTS cases_fts USING fts5(
      case_number,
      court_name_en,
      court_name_hi,
      petitioner_en,
      petitioner_hi,
      respondent_en,
      respondent_hi,
      act_section,
      content='cases',
      content_rowid='id'
    );
  `);

  // Triggers to keep cases_fts synchronized with cases
  await db.execute(`
    CREATE TRIGGER IF NOT EXISTS cases_ai AFTER INSERT ON cases BEGIN
      INSERT INTO cases_fts(
        rowid, case_number, court_name_en, court_name_hi,
        petitioner_en, petitioner_hi, respondent_en, respondent_hi, act_section
      ) VALUES (
        new.id, new.case_number, new.court_name_en, new.court_name_hi,
        new.petitioner_en, new.petitioner_hi, new.respondent_en, new.respondent_hi, new.act_section
      );
    END;
  `);

  await db.execute(`
    CREATE TRIGGER IF NOT EXISTS cases_ad AFTER DELETE ON cases BEGIN
      INSERT INTO cases_fts(
        cases_fts, rowid, case_number, court_name_en, court_name_hi,
        petitioner_en, petitioner_hi, respondent_en, respondent_hi, act_section
      ) VALUES (
        'delete', old.id, old.case_number, old.court_name_en, old.court_name_hi,
        old.petitioner_en, old.petitioner_hi, old.respondent_en, old.respondent_hi, old.act_section
      );
    END;
  `);

  await db.execute(`
    CREATE TRIGGER IF NOT EXISTS cases_au AFTER UPDATE ON cases BEGIN
      INSERT INTO cases_fts(
        cases_fts, rowid, case_number, court_name_en, court_name_hi,
        petitioner_en, petitioner_hi, respondent_en, respondent_hi, act_section
      ) VALUES (
        'delete', old.id, old.case_number, old.court_name_en, old.court_name_hi,
        old.petitioner_en, old.petitioner_hi, old.respondent_en, old.respondent_hi, old.act_section
      );
      INSERT INTO cases_fts(
        rowid, case_number, court_name_en, court_name_hi,
        petitioner_en, petitioner_hi, respondent_en, respondent_hi, act_section
      ) VALUES (
        new.id, new.case_number, new.court_name_en, new.court_name_hi,
        new.petitioner_en, new.petitioner_hi, new.respondent_en, new.respondent_hi, new.act_section
      );
    END;
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS statutes_mapping (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      old_act TEXT NOT NULL,
      old_section TEXT NOT NULL,
      new_act TEXT NOT NULL,
      new_section TEXT NOT NULL,
      title_en TEXT NOT NULL,
      title_hi TEXT NOT NULL,
      bailable TEXT NOT NULL,
      cognizable TEXT NOT NULL,
      triable_by TEXT NOT NULL,
      summary_en TEXT NOT NULL,
      summary_hi TEXT NOT NULL
    );
  `);

  // Ensure default advocate profile row exists
  const profiles = await db.select<AdvocateProfile[]>('SELECT * FROM advocate_profile WHERE id = 1');
  if (profiles.length === 0) {
    const defaultPinHash = await hashPin('1234');
    await db.execute(
      `INSERT INTO advocate_profile (
        id, full_name_en, full_name_hi, bar_council_no,
        chamber_address_en, chamber_address_hi, phone, pin_hash
      ) VALUES (1, $1, $2, $3, $4, $5, $6, $7)`,
      [
        DEFAULT_PROFILE.full_name_en,
        DEFAULT_PROFILE.full_name_hi,
        DEFAULT_PROFILE.bar_council_no,
        DEFAULT_PROFILE.chamber_address_en,
        DEFAULT_PROFILE.chamber_address_hi,
        DEFAULT_PROFILE.phone,
        defaultPinHash,
      ],
    );
  }

  // Seed statutes_mapping if empty
  const countRows = await db.select<{ count: number }[]>(
    'SELECT COUNT(*) as count FROM statutes_mapping',
  );
  if (!countRows[0] || countRows[0].count === 0) {
    for (const s of STATUTES_SEED) {
      await db.execute(
        `INSERT INTO statutes_mapping (
          old_act, old_section, new_act, new_section,
          title_en, title_hi, bailable, cognizable, triable_by,
          summary_en, summary_hi
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          s.old_act,
          s.old_section,
          s.new_act,
          s.new_section,
          s.title_en,
          s.title_hi,
          s.bailable,
          s.cognizable,
          s.triable_by,
          s.summary_en,
          s.summary_hi,
        ],
      );
    }
  }
}

// ============================================================================
// Browser Fallback Storage Helpers
// ============================================================================
function readLocalCases(): CaseRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CASES);
    if (!raw) return [];
    return JSON.parse(raw) as CaseRecord[];
  } catch {
    return [];
  }
}

function writeLocalCases(cases: CaseRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CASES, JSON.stringify(cases));
  } catch (err) {
    throw new Error(
      err instanceof Error && err.name === 'QuotaExceededError'
        ? 'Local storage is full (5 MB browser limit). Export a backup and clear disposed matters.'
        : 'Failed to save case data locally.',
    );
  }
}

function allocateLocalCaseId(existing: CaseRecord[]): number {
  const stored = Number(localStorage.getItem(STORAGE_KEYS.NEXT_CASE_ID) || '0');
  const maxExisting = existing.reduce((max, c) => Math.max(max, c.id), 0);
  const next = Math.max(stored, maxExisting) + 1;
  localStorage.setItem(STORAGE_KEYS.NEXT_CASE_ID, String(next));
  return next;
}

async function initBrowserStorage(): Promise<void> {
  if (!localStorage.getItem(STORAGE_KEYS.PROFILE)) {
    const defaultPinHash = await hashPin('1234');
    localStorage.setItem(
      STORAGE_KEYS.PROFILE,
      JSON.stringify({ ...DEFAULT_PROFILE, pin_hash: defaultPinHash }),
    );
  }
  if (!localStorage.getItem(STORAGE_KEYS.STATUTES)) {
    const withIds = STATUTES_SEED.map((s, idx) => ({ ...s, id: idx + 1 }));
    localStorage.setItem(STORAGE_KEYS.STATUTES, JSON.stringify(withIds));
  }
  if (!localStorage.getItem(STORAGE_KEYS.CASES)) {
    localStorage.setItem(STORAGE_KEYS.CASES, JSON.stringify([]));
  }
}

// ============================================================================
// Public Database API
// ============================================================================
export async function initDatabase(): Promise<void> {
  if (initialized) return;

  if (isTauriRuntime()) {
    try {
      const sqlMod = await import('@tauri-apps/plugin-sql');
      const db = await sqlMod.default.load('sqlite:vakildesk.db');
      await runSqliteMigrations(db as unknown as TauriSqlDatabase);
      tauriDb = db as unknown as TauriSqlDatabase;
      runtimeMode = 'sqlite-tauri';
      initialized = true;
      return;
    } catch (err) {
      console.warn('[NyayPatra] SQLite plugin unavailable, falling back to browser storage:', err);
    }
  }

  await initBrowserStorage();
  runtimeMode = 'browser-local';
  initialized = true;
}

export async function getAdvocateProfile(): Promise<AdvocateProfile> {
  await initDatabase();
  const sanitizeLegacyAddress = (p: AdvocateProfile): AdvocateProfile => ({
    ...p,
    chamber_address_en: p.chamber_address_en
      .replace(/\bChamber\s+No\./gi, 'Office')
      .replace(/\bChamber\b/gi, 'Office'),
    chamber_address_hi: p.chamber_address_hi
      .replace(/चैम्बर\s*क्र\./g, 'कार्यालय क्र.')
      .replace(/चैम्बर/g, 'कार्यालय'),
  });
  if (tauriDb) {
    const rows = await tauriDb.select<AdvocateProfile[]>(
      'SELECT * FROM advocate_profile WHERE id = 1',
    );
    return sanitizeLegacyAddress(rows[0] ?? DEFAULT_PROFILE);
  }
  const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
  if (!raw) return DEFAULT_PROFILE;
  const parsed = sanitizeLegacyAddress(JSON.parse(raw) as AdvocateProfile);
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(parsed));
  return parsed;
}

export async function saveAdvocateProfile(
  profile: Omit<AdvocateProfile, 'id'>,
): Promise<AdvocateProfile> {
  await initDatabase();
  const full: AdvocateProfile = { id: 1, ...profile };
  if (tauriDb) {
    await tauriDb.execute(
      `UPDATE advocate_profile
       SET full_name_en = $1, full_name_hi = $2, bar_council_no = $3,
           chamber_address_en = $4, chamber_address_hi = $5, phone = $6, pin_hash = $7
       WHERE id = 1`,
      [
        full.full_name_en,
        full.full_name_hi,
        full.bar_council_no,
        full.chamber_address_en,
        full.chamber_address_hi,
        full.phone,
        full.pin_hash,
      ],
    );
    return full;
  }
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(full));
  return full;
}

export async function listCases(): Promise<CaseRecord[]> {
  await initDatabase();
  if (tauriDb) {
    return tauriDb.select<CaseRecord[]>(
      `SELECT * FROM cases ORDER BY
         CASE WHEN status = 'active' THEN 0 ELSE 1 END,
         next_hearing_date ASC,
         updated_at DESC`,
    );
  }
  const all = readLocalCases();
  return [...all].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    return a.next_hearing_date.localeCompare(b.next_hearing_date);
  });
}

export async function searchCasesFts(query: string): Promise<CaseRecord[]> {
  await initDatabase();
  const trimmed = query.trim();
  if (!trimmed) return listCases();

  if (tauriDb) {
    // Sanitize for FTS5 MATCH prefix search
    const tokens = trimmed
      .replace(/["'*()]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => `"${t}"*`);
    if (tokens.length === 0) return listCases();
    const matchExpr = tokens.join(' AND ');
    try {
      return await tauriDb.select<CaseRecord[]>(
        `SELECT c.* FROM cases c
         JOIN cases_fts f ON c.id = f.rowid
         WHERE cases_fts MATCH $1
         ORDER BY c.next_hearing_date ASC`,
        [matchExpr],
      );
    } catch {
      // Fallback LIKE search if FTS query syntax encounters special Devanagari punctuation
      const like = `%${trimmed}%`;
      return tauriDb.select<CaseRecord[]>(
        `SELECT * FROM cases
         WHERE case_number LIKE $1 OR court_name_en LIKE $1 OR court_name_hi LIKE $1
            OR petitioner_en LIKE $1 OR petitioner_hi LIKE $1
            OR respondent_en LIKE $1 OR respondent_hi LIKE $1
            OR act_section LIKE $1
         ORDER BY next_hearing_date ASC`,
        [like],
      );
    }
  }

  // Browser FTS5-equivalent tokenized search
  const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const all = await listCases();
  return all.filter((c) => {
    const haystack = [
      c.case_number,
      c.court_name_en,
      c.court_name_hi,
      c.petitioner_en,
      c.petitioner_hi,
      c.respondent_en,
      c.respondent_hi,
      c.act_section,
      c.case_stage,
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
}

export async function createCase(input: NewCaseInput): Promise<CaseRecord> {
  await initDatabase();
  const now = new Date().toISOString();
  if (tauriDb) {
    const res = await tauriDb.execute(
      `INSERT INTO cases (
        case_number, court_name_en, court_name_hi,
        petitioner_en, petitioner_hi, respondent_en, respondent_hi,
        act_section, case_stage, next_hearing_date, previous_hearing_date,
        client_phone, notes, status, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        input.case_number,
        input.court_name_en,
        input.court_name_hi,
        input.petitioner_en,
        input.petitioner_hi,
        input.respondent_en,
        input.respondent_hi,
        input.act_section,
        input.case_stage,
        input.next_hearing_date,
        input.previous_hearing_date,
        input.client_phone,
        input.notes,
        input.status,
        now,
        now,
      ],
    );
    return {
      id: res.lastInsertId ?? Date.now(),
      ...input,
      created_at: now,
      updated_at: now,
    };
  }

  const all = readLocalCases();
  const created: CaseRecord = {
    id: allocateLocalCaseId(all),
    ...input,
    created_at: now,
    updated_at: now,
  };
  writeLocalCases([created, ...all]);
  return created;
}

export async function updateCase(record: CaseRecord): Promise<CaseRecord> {
  await initDatabase();
  const updated: CaseRecord = {
    ...record,
    updated_at: new Date().toISOString(),
  };

  if (tauriDb) {
    await tauriDb.execute(
      `UPDATE cases SET
        case_number = $1, court_name_en = $2, court_name_hi = $3,
        petitioner_en = $4, petitioner_hi = $5, respondent_en = $6, respondent_hi = $7,
        act_section = $8, case_stage = $9, next_hearing_date = $10,
        previous_hearing_date = $11, client_phone = $12, notes = $13,
        status = $14, updated_at = $15
       WHERE id = $16`,
      [
        updated.case_number,
        updated.court_name_en,
        updated.court_name_hi,
        updated.petitioner_en,
        updated.petitioner_hi,
        updated.respondent_en,
        updated.respondent_hi,
        updated.act_section,
        updated.case_stage,
        updated.next_hearing_date,
        updated.previous_hearing_date,
        updated.client_phone,
        updated.notes,
        updated.status,
        updated.updated_at,
        updated.id,
      ],
    );
    return updated;
  }

  const all = readLocalCases();
  const next = all.map((c) => (c.id === updated.id ? updated : c));
  writeLocalCases(next);
  return updated;
}

export async function deleteCase(id: number): Promise<void> {
  await initDatabase();
  if (tauriDb) {
    await tauriDb.execute('DELETE FROM cases WHERE id = $1', [id]);
    return;
  }
  const all = readLocalCases();
  writeLocalCases(all.filter((c) => c.id !== id));
}

export async function seedDemoCases(): Promise<{ inserted: number }> {
  await initDatabase();
  const existing = await listCases();
  const existingNums = new Set(existing.map((c) => c.case_number));
  const seedList = buildDemoCasesSeed();

  let inserted = 0;
  for (const item of seedList) {
    if (!existingNums.has(item.case_number)) {
      await createCase(item);
      inserted += 1;
    }
  }
  return { inserted };
}

export async function listStatutes(query = ''): Promise<StatuteMapping[]> {
  await initDatabase();
  const trimmed = query.trim().toLowerCase();

  if (tauriDb) {
    if (!trimmed) {
      return tauriDb.select<StatuteMapping[]>(
        'SELECT * FROM statutes_mapping ORDER BY old_act ASC, id ASC',
      );
    }
    const like = `%${trimmed}%`;
    return tauriDb.select<StatuteMapping[]>(
      `SELECT * FROM statutes_mapping
       WHERE lower(old_section) LIKE $1
          OR lower(new_section) LIKE $1
          OR lower(old_act) LIKE $1
          OR lower(new_act) LIKE $1
          OR lower(title_en) LIKE $1
          OR title_hi LIKE $1
          OR lower(summary_en) LIKE $1
          OR summary_hi LIKE $1
       ORDER BY old_act ASC, id ASC`,
      [like],
    );
  }

  const raw = localStorage.getItem(STORAGE_KEYS.STATUTES);
  const all: StatuteMapping[] = raw ? (JSON.parse(raw) as StatuteMapping[]) : STATUTES_SEED;
  if (!trimmed) return all;

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return all.filter((s) => {
    const blob = [
      s.old_act,
      s.old_section,
      `${s.old_act} ${s.old_section}`,
      s.new_act,
      s.new_section,
      `${s.new_act} ${s.new_section}`,
      s.title_en,
      s.title_hi,
      s.bailable,
      s.cognizable,
      s.triable_by,
      s.summary_en,
      s.summary_hi,
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((t) => blob.includes(t));
  });
}

export async function findConflictMatches(
  partyName: string,
  excludeCaseId?: number,
): Promise<ConflictMatch[]> {
  const cleaned = partyName.trim().toLowerCase();
  if (cleaned.length < 3) return [];
  const stopWords = new Set(['state', 'madhya', 'pradesh', 'uttar', 'india', 'govt', 'government', 'bank', 'ltd', 'pvt', 'kumar', 'singh', 'sharma', 'verma', 'devi', 'राम', 'सिंह', 'राज्य', 'स्टेट', 'मध्य', 'प्रदेश', 'बैंक', 'प्राइवेट', 'लिमिटेड']);
  const tokens = cleaned
    .split(/[\s,./()]+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));
  if (tokens.length === 0) return [];

  const all = await listCases();
  const matches: ConflictMatch[] = [];

  for (const c of all) {
    if (excludeCaseId && c.id === excludeCaseId) continue;
    const petBlob = `${c.petitioner_en} ${c.petitioner_hi}`.toLowerCase();
    const resBlob = `${c.respondent_en} ${c.respondent_hi}`.toLowerCase();

    if (petBlob.includes(cleaned) || (tokens.length >= 2 && tokens.every((t) => petBlob.includes(t))) || (tokens.length === 1 && tokens[0].length >= 4 && petBlob.includes(tokens[0]))) {
      matches.push({
        case_id: c.id,
        case_number: c.case_number,
        matched_name: c.petitioner_en || c.petitioner_hi,
        matched_role: 'petitioner',
        status: c.status,
      });
    } else if (resBlob.includes(cleaned) || (tokens.length >= 2 && tokens.every((t) => resBlob.includes(t))) || (tokens.length === 1 && tokens[0].length >= 4 && resBlob.includes(tokens[0]))) {
      matches.push({
        case_id: c.id,
        case_number: c.case_number,
        matched_name: c.respondent_en || c.respondent_hi,
        matched_role: 'respondent',
        status: c.status,
      });
    }
  }
  return matches.slice(0, 6);
}

// ============================================================================
// Chamber Backup & Restore (excludes static statutes_mapping)
// ============================================================================
export interface ChamberBackupPayload {
  advocate_profile: AdvocateProfile;
  cases: CaseRecord[];
  errands?: CaseErrand[];
  fee_entries?: FeeLedgerEntry[];
  custom_forms?: SynthesizedCourtForm[];
}

export type RestoreMode = 'merge' | 'replace';

export interface RestoreResult {
  added: number;
  skipped: number;
  totalCases: number;
  profile: AdvocateProfile;
}

export function getLastBackupAt(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.LAST_BACKUP_AT);
  } catch {
    return null;
  }
}

export function setLastBackupAt(isoTimestamp: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_BACKUP_AT, isoTimestamp);
  } catch {
    // ignore storage errors
  }
}

function caseDedupeKey(c: Pick<CaseRecord, 'case_number' | 'court_name_en'>): string {
  return `${(c.case_number || '').trim().toLowerCase()}||${(c.court_name_en || '').trim().toLowerCase()}`;
}

export async function exportChamberData(): Promise<ChamberBackupPayload> {
  await initDatabase();
  const [advocate_profile, cases] = await Promise.all([
    getAdvocateProfile(),
    listCases(),
  ]);
  const errands = loadErrands();
  const fee_entries = loadFeeEntries();
  const custom_forms = loadSynthesizedForms();
  return { advocate_profile, cases, errands, fee_entries, custom_forms };
}

export async function restoreChamberData(
  payload: ChamberBackupPayload,
  mode: RestoreMode,
): Promise<RestoreResult> {
  await initDatabase();

  const currentProfile = await getAdvocateProfile();
  const incomingProfile = payload.advocate_profile;
  const incomingCases = Array.isArray(payload.cases) ? payload.cases : [];

  let finalProfile: AdvocateProfile;
  if (mode === 'replace') {
    finalProfile = await saveAdvocateProfile({
      full_name_en: incomingProfile.full_name_en ?? '',
      full_name_hi: incomingProfile.full_name_hi ?? '',
      bar_council_no: incomingProfile.bar_council_no ?? '',
      chamber_address_en: incomingProfile.chamber_address_en ?? '',
      chamber_address_hi: incomingProfile.chamber_address_hi ?? '',
      phone: incomingProfile.phone ?? '',
      pin_hash: incomingProfile.pin_hash || currentProfile.pin_hash,
    });
  } else {
    // Merge: preserve existing profile, filling only empty fields from backup
    finalProfile = await saveAdvocateProfile({
      full_name_en: currentProfile.full_name_en || incomingProfile.full_name_en || '',
      full_name_hi: currentProfile.full_name_hi || incomingProfile.full_name_hi || '',
      bar_council_no: currentProfile.bar_council_no || incomingProfile.bar_council_no || '',
      chamber_address_en:
        currentProfile.chamber_address_en || incomingProfile.chamber_address_en || '',
      chamber_address_hi:
        currentProfile.chamber_address_hi || incomingProfile.chamber_address_hi || '',
      phone: currentProfile.phone || incomingProfile.phone || '',
      pin_hash: currentProfile.pin_hash || incomingProfile.pin_hash || '',
    });
  }

  let added = 0;
  let skipped = 0;

  // Restore errands, fee entries, and custom synthesized forms BEFORE any runtime branch returns
  if (Array.isArray(payload.errands)) {
    if (mode === 'replace') {
      saveErrands(payload.errands);
    } else {
      const currErrands = loadErrands();
      const ids = new Set(currErrands.map((e) => e.id));
      saveErrands([...currErrands, ...payload.errands.filter((e) => !ids.has(e.id))]);
    }
  }
  if (Array.isArray(payload.fee_entries)) {
    if (mode === 'replace') {
      saveFeeEntries(payload.fee_entries);
    } else {
      const currFees = loadFeeEntries();
      const ids = new Set(currFees.map((f) => f.id));
      saveFeeEntries([...currFees, ...payload.fee_entries.filter((f) => !ids.has(f.id))]);
    }
  }
  if (Array.isArray(payload.custom_forms)) {
    if (mode === 'replace') {
      saveSynthesizedForms(payload.custom_forms);
    } else {
      const currForms = loadSynthesizedForms();
      const ids = new Set(currForms.map((f) => f.id));
      saveSynthesizedForms([...currForms, ...payload.custom_forms.filter((f) => !ids.has(f.id))]);
    }
  }

  const normalizeStatus = (s: unknown): CaseRecord['status'] =>
    s === 'disposed' || s === 'reserved' || s === 'sine_die' ? s : 'active';

  const toNormalizedInput = (item: Partial<CaseRecord>): NewCaseInput => ({
    case_number: item.case_number ?? '',
    court_name_en: item.court_name_en ?? '',
    court_name_hi: item.court_name_hi ?? '',
    petitioner_en: item.petitioner_en ?? '',
    petitioner_hi: item.petitioner_hi ?? '',
    respondent_en: item.respondent_en ?? '',
    respondent_hi: item.respondent_hi ?? '',
    act_section: item.act_section ?? '',
    case_stage: item.case_stage ?? '',
    next_hearing_date: item.next_hearing_date ?? '',
    previous_hearing_date: item.previous_hearing_date ?? '',
    client_phone: item.client_phone ?? '',
    notes: item.notes ?? '',
    status: normalizeStatus(item.status),
    item_number: item.item_number,
    board_status: item.board_status,
    opposing_counsel_name: item.opposing_counsel_name,
    opposing_counsel_phone: item.opposing_counsel_phone,
    representing_side: item.representing_side,
    cnr_number: item.cnr_number,
    assigned_junior: item.assigned_junior,
    fir_number: item.fir_number,
    police_station: item.police_station,
    zimni_history: Array.isArray(item.zimni_history) ? item.zimni_history : undefined,
    exhibits: Array.isArray(item.exhibits) ? item.exhibits : undefined,
    argument_notes: item.argument_notes,
  });

  if (tauriDb) {
    if (mode === 'replace') {
      await tauriDb.execute('DELETE FROM cases');
      for (const item of incomingCases) {
        await createCase(toNormalizedInput(item));
        added += 1;
      }
    } else {
      const existing = await listCases();
      const existingKeys = new Set(existing.map(caseDedupeKey));
      for (const item of incomingCases) {
        const key = caseDedupeKey(item);
        if (existingKeys.has(key)) {
          skipped += 1;
          continue;
        }
        await createCase(toNormalizedInput(item));
        existingKeys.add(key);
        added += 1;
      }
    }

    // Rebuild SQLite FTS5 index immediately after restore
    await tauriDb.execute("INSERT INTO cases_fts(cases_fts) VALUES('rebuild')");
    const allAfter = await listCases();
    return { added, skipped, totalCases: allAfter.length, profile: finalProfile };
  }

  // Browser fallback storage
  const now = new Date().toISOString();
  if (mode === 'replace') {
    const rebuilt: CaseRecord[] = incomingCases.map((item, idx) => ({
      ...toNormalizedInput(item),
      id: idx + 1,
      created_at: item.created_at || now,
      updated_at: item.updated_at || now,
    }));
    writeLocalCases(rebuilt);
    localStorage.setItem(STORAGE_KEYS.NEXT_CASE_ID, String(rebuilt.length));
    added = rebuilt.length;
    return { added, skipped: 0, totalCases: rebuilt.length, profile: finalProfile };
  }

  const existing = readLocalCases();
  const existingKeys = new Set(existing.map(caseDedupeKey));
  const merged = [...existing];
  let nextId = existing.reduce((max, c) => Math.max(max, c.id), 0);

  for (const item of incomingCases) {
    const key = caseDedupeKey(item);
    if (existingKeys.has(key)) {
      skipped += 1;
      continue;
    }
    nextId += 1;
    merged.push({
      ...toNormalizedInput(item),
      id: nextId,
      created_at: item.created_at || now,
      updated_at: item.updated_at || now,
    });
    existingKeys.add(key);
    added += 1;
  }

  writeLocalCases(merged);
  localStorage.setItem(STORAGE_KEYS.NEXT_CASE_ID, String(nextId));
  return { added, skipped, totalCases: merged.length, profile: finalProfile };
}
