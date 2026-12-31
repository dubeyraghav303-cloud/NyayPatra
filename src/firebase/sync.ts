import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from './config';
import type { AdvocateProfile, CaseErrand, CaseRecord } from '../types/models';

export interface FeeLedgerEntry {
  id: string;
  case_id: number;
  case_number: string;
  client_name: string;
  client_phone: string;
  entry_type: 'agreed' | 'received' | 'expense';
  amount: number;
  description: string;
  entry_date: string;
  payment_mode?: 'cash' | 'upi' | 'neft' | 'cheque';
  payment_ref?: string;
  receipt_no?: string;
  created_at: string;
}

/**
 * Removes undefined keys recursively so Firestore never rejects writes.
 */
function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

export async function syncProfileToFirestore(
  uid: string,
  profile: AdvocateProfile,
): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return false;
  try {
    // SECURITY: Never sync local 4-digit pin_hash to Firestore.
    await setDoc(
      doc(db, 'users', uid),
      {
        full_name_en: profile.full_name_en,
        full_name_hi: profile.full_name_hi,
        bar_council_no: profile.bar_council_no,
        chamber_address_en: profile.chamber_address_en,
        chamber_address_hi: profile.chamber_address_hi,
        phone: profile.phone,
        updated_at: new Date().toISOString(),
      },
      { merge: true },
    );
    return true;
  } catch (err) {
    console.warn('[NyayPatra Sync] Profile sync failed:', err);
    return false;
  }
}

export async function syncCaseToFirestore(uid: string, record: CaseRecord): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return false;
  try {
    const clean = stripUndefined(record as unknown as Record<string, unknown>);
    await setDoc(doc(db, 'users', uid, 'cases', String(record.id)), clean, { merge: true });
    return true;
  } catch (err) {
    console.warn(`[NyayPatra Sync] Case ${record.case_number} sync failed:`, err);
    return false;
  }
}

export async function deleteCaseFromFirestore(uid: string, caseId: number): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return false;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cases', String(caseId)));
    return true;
  } catch (err) {
    console.warn(`[NyayPatra Sync] Delete case ${caseId} failed:`, err);
    return false;
  }
}

export async function syncFeeEntryToFirestore(
  uid: string,
  entry: FeeLedgerEntry,
): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return false;
  try {
    const clean = stripUndefined(entry as unknown as Record<string, unknown>);
    await setDoc(doc(db, 'users', uid, 'fee_entries', entry.id), clean, { merge: true });
    return true;
  } catch (err) {
    console.warn(`[NyayPatra Sync] Fee entry ${entry.id} sync failed:`, err);
    return false;
  }
}

export async function deleteFeeEntryFromFirestore(
  uid: string,
  entryId: string,
): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return false;
  try {
    await deleteDoc(doc(db, 'users', uid, 'fee_entries', entryId));
    return true;
  } catch (err) {
    console.warn(`[NyayPatra Sync] Delete fee ${entryId} failed:`, err);
    return false;
  }
}

export async function syncErrandToFirestore(uid: string, errand: CaseErrand): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return false;
  try {
    const clean = stripUndefined(errand as unknown as Record<string, unknown>);
    await setDoc(doc(db, 'users', uid, 'errands', errand.id), clean, { merge: true });
    return true;
  } catch (err) {
    console.warn(`[NyayPatra Sync] Errand ${errand.id} sync failed:`, err);
    return false;
  }
}

export async function deleteErrandFromFirestore(uid: string, errandId: string): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return false;
  try {
    await deleteDoc(doc(db, 'users', uid, 'errands', errandId));
    return true;
  } catch (err) {
    console.warn(`[NyayPatra Sync] Delete errand ${errandId} failed:`, err);
    return false;
  }
}

export async function pullCloudChamberSnapshot(uid: string): Promise<{
  profile: Partial<AdvocateProfile> | null;
  cases: CaseRecord[];
  fees: FeeLedgerEntry[];
  errands: CaseErrand[];
} | null> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return null;

  try {
    const [profileSnap, casesSnap, feesSnap, errandsSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDocs(collection(db, 'users', uid, 'cases')),
      getDocs(collection(db, 'users', uid, 'fee_entries')),
      getDocs(collection(db, 'users', uid, 'errands')),
    ]);

    return {
      profile: profileSnap.exists() ? (profileSnap.data() as Partial<AdvocateProfile>) : null,
      cases: casesSnap.docs.map((d) => d.data() as CaseRecord),
      fees: feesSnap.docs.map((d) => d.data() as FeeLedgerEntry),
      errands: errandsSnap.docs.map((d) => d.data() as CaseErrand),
    };
  } catch (err) {
    console.warn('[NyayPatra Sync] Cloud snapshot pull failed:', err);
    return null;
  }
}
