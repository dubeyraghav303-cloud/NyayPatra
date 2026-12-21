import type { FeeLedgerEntry } from '../firebase/sync';

export type { FeeLedgerEntry };

const FEE_STORAGE_KEY = 'vakildesk_fee_entries_v1';

export function loadFeeEntries(): FeeLedgerEntry[] {
  try {
    const raw = localStorage.getItem(FEE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FeeLedgerEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFeeEntries(entries: FeeLedgerEntry[]): void {
  try {
    localStorage.setItem(FEE_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota errors
  }
}
