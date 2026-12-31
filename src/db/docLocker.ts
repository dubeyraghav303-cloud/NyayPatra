import type { CaseDocumentMeta } from '../types/models';

const DB_NAME = 'nyaypatra_doc_locker_v1';
const DB_VERSION = 1;
const STORE_META = 'documents_meta';
const STORE_BLOBS = 'documents_blobs';
export const MAX_LOCKER_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per file safety cap

function openLockerDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        const metaStore = db.createObjectStore(STORE_META, { keyPath: 'id' });
        metaStore.createIndex('case_id', 'case_id', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open offline document vault.'));
  });
}

export async function computeFileSha256(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuf = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  return 'SHA256-UNAVAILABLE-NON-HTTPS';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function saveCaseDocument(
  caseId: number,
  file: File,
  title: string,
  docType: CaseDocumentMeta['doc_type'],
): Promise<CaseDocumentMeta> {
  if (file.size > MAX_LOCKER_FILE_BYTES) {
    throw new Error('File exceeds 15 MB local vault limit. Compress the PDF/photo first.');
  }
  const sha256 = await computeFileSha256(file);
  const meta: CaseDocumentMeta = {
    id: `doc_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    case_id: caseId,
    title: title.trim() || file.name,
    doc_type: docType,
    file_name: file.name,
    mime_type: file.type || 'application/octet-stream',
    size_bytes: file.size,
    sha256,
    added_at: new Date().toISOString(),
  };

  const db = await openLockerDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).put(meta);
    tx.objectStore(STORE_BLOBS).put({ id: meta.id, blob: file });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to store file locally.'));
  });
  db.close();
  return meta;
}

export async function listCaseDocuments(caseId: number): Promise<CaseDocumentMeta[]> {
  try {
    const db = await openLockerDb();
    const rows = await new Promise<CaseDocumentMeta[]>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const idx = tx.objectStore(STORE_META).index('case_id');
      const req = idx.getAll(caseId);
      req.onsuccess = () => resolve((req.result as CaseDocumentMeta[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows.sort((a, b) => (b.added_at || '').localeCompare(a.added_at || ''));
  } catch {
    return [];
  }
}

export async function getCaseDocumentBlobUrl(id: string): Promise<string | null> {
  try {
    const db = await openLockerDb();
    const rec = await new Promise<{ id: string; blob: Blob } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(id);
      req.onsuccess = () => resolve(req.result as { id: string; blob: Blob } | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!rec?.blob) return null;
    return URL.createObjectURL(rec.blob);
  } catch {
    return null;
  }
}

export async function deleteCaseDocument(id: string): Promise<void> {
  const db = await openLockerDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete file.'));
  });
  db.close();
}
