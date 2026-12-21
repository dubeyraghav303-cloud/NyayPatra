import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from './config';
import type { AdvocateProfile, CaseRecord } from '../types/models';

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
  created_at: string;
}

export async function syncProfileToFirestore(
  uid: string,
  profile: AdvocateProfile,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return;
  await setDoc(
    doc(db, 'users', uid),
    {
      full_name_en: profile.full_name_en,
      full_name_hi: profile.full_name_hi,
      bar_council_no: profile.bar_council_no,
      chamber_address_en: profile.chamber_address_en,
      chamber_address_hi: profile.chamber_address_hi,
      phone: profile.phone,
      pin_hash: profile.pin_hash,
      updated_at: new Date().toISOString(),
    },
    { merge: true },
  );
}

export async function syncCaseToFirestore(uid: string, record: CaseRecord): Promise<void> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return;
  await setDoc(doc(db, 'users', uid, 'cases', String(record.id)), record, { merge: true });
}

export async function deleteCaseFromFirestore(uid: string, caseId: number): Promise<void> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return;
  await deleteDoc(doc(db, 'users', uid, 'cases', String(caseId)));
}

export async function syncFeeEntryToFirestore(
  uid: string,
  entry: FeeLedgerEntry,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return;
  await setDoc(doc(db, 'users', uid, 'fee_entries', entry.id), entry, { merge: true });
}

export async function deleteFeeEntryFromFirestore(
  uid: string,
  entryId: string,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return;
  await deleteDoc(doc(db, 'users', uid, 'fee_entries', entryId));
}

export async function pullCloudChamberSnapshot(uid: string): Promise<{
  profile: Partial<AdvocateProfile> | null;
  cases: CaseRecord[];
  fees: FeeLedgerEntry[];
} | null> {
  const db = getFirebaseDb();
  if (!db || uid.startsWith('local_')) return null;

  const [profileSnap, casesSnap, feesSnap] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDocs(collection(db, 'users', uid, 'cases')),
    getDocs(collection(db, 'users', uid, 'fee_entries')),
  ]);

  return {
    profile: profileSnap.exists() ? (profileSnap.data() as Partial<AdvocateProfile>) : null,
    cases: casesSnap.docs.map((d) => d.data() as CaseRecord),
    fees: feesSnap.docs.map((d) => d.data() as FeeLedgerEntry),
  };
}
