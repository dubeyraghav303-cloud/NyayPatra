import type { CaseErrand } from '../types/models';

const ERRANDS_STORAGE_KEY = 'nyaypatra_errands_v1';

export function loadErrands(): CaseErrand[] {
  try {
    const raw = localStorage.getItem(ERRANDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CaseErrand[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveErrands(errands: CaseErrand[]): void {
  try {
    localStorage.setItem(ERRANDS_STORAGE_KEY, JSON.stringify(errands));
  } catch {
    // Ignore storage quota errors
  }
}

export function addErrand(
  input: Omit<CaseErrand, 'id' | 'status' | 'created_at'>,
): CaseErrand[] {
  const existing = loadErrands();
  const created: CaseErrand = {
    ...input,
    id: `err_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    status: 'pending',
    created_at: new Date().toISOString(),
  };
  const next = [created, ...existing];
  saveErrands(next);
  return next;
}

export function toggleErrandStatus(id: string): CaseErrand[] {
  const existing = loadErrands();
  const next: CaseErrand[] = existing.map((e) =>
    e.id === id ? { ...e, status: e.status === 'pending' ? 'done' : 'pending' } : e,
  );
  saveErrands(next);
  return next;
}

export function deleteErrand(id: string): CaseErrand[] {
  const existing = loadErrands();
  const next = existing.filter((e) => e.id !== id);
  saveErrands(next);
  return next;
}
