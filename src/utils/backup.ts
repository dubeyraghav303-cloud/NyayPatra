import {
  exportChamberData,
  setLastBackupAt,
  type ChamberBackupPayload,
} from '../db/db';

import { BRAND } from '../config/brand';

export const BACKUP_APP_ID = BRAND.backupAppId;
export const SUPPORTED_SCHEMA_VERSION = 1;
const PBKDF2_ITERATIONS = 150_000;

export interface BackupCryptoMeta {
  kdf: 'PBKDF2';
  hash: 'SHA-256';
  iterations: number;
  cipher: 'AES-GCM';
  salt: string; // base64
  iv: string; // base64
}

export interface PlainBackupEnvelope {
  app: string;
  schemaVersion: 1;
  exportedAt: string;
  encrypted: false;
  counts: { cases: number };
  data: ChamberBackupPayload;
}

export interface EncryptedBackupEnvelope {
  app: string;
  schemaVersion: 1;
  exportedAt: string;
  encrypted: true;
  counts: { cases: number };
  crypto: BackupCryptoMeta;
  data: string; // base64 AES-GCM ciphertext
}

export type BackupEnvelope = PlainBackupEnvelope | EncryptedBackupEnvelope;

export type BackupErrorCode =
  | 'INVALID_JSON'
  | 'INVALID_FORMAT'
  | 'UNSUPPORTED_VERSION'
  | 'CRYPTO_UNAVAILABLE'
  | 'WRONG_PASSPHRASE';

export class BackupError extends Error {
  code: BackupErrorCode;
  constructor(code: BackupErrorCode, message: string) {
    super(message);
    this.name = 'BackupError';
    this.code = code;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new BackupError(
      'CRYPTO_UNAVAILABLE',
      'Web Crypto API is unavailable in this browser context.',
    );
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export async function encryptPayload(
  payload: ChamberBackupPayload,
  passphrase: string,
): Promise<{ cryptoMeta: BackupCryptoMeta; ciphertext: string }> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new BackupError(
      'CRYPTO_UNAVAILABLE',
      'Web Crypto API is unavailable in this browser context.',
    );
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS, ['encrypt']);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  return {
    cryptoMeta: {
      kdf: 'PBKDF2',
      hash: 'SHA-256',
      iterations: PBKDF2_ITERATIONS,
      cipher: 'AES-GCM',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
    },
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
  };
}

export async function decryptBackupPayload(
  envelope: EncryptedBackupEnvelope,
  passphrase: string,
): Promise<ChamberBackupPayload> {
  if (!passphrase) {
    throw new BackupError('WRONG_PASSPHRASE', 'Passphrase is required.');
  }

  try {
    const salt = base64ToBytes(envelope.crypto.salt);
    const iv = base64ToBytes(envelope.crypto.iv);
    const cipherBytes = base64ToBytes(envelope.data);
    const key = await deriveAesKey(
      passphrase,
      salt,
      envelope.crypto.iterations || PBKDF2_ITERATIONS,
      ['decrypt'],
    );
    const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
    const decoded = new TextDecoder().decode(decryptedBuf);
    const parsed = JSON.parse(decoded) as ChamberBackupPayload;
    validateChamberPayload(parsed);
    return parsed;
  } catch (err) {
    if (err instanceof BackupError) throw err;
    throw new BackupError(
      'WRONG_PASSPHRASE',
      'Incorrect passphrase or corrupted encrypted backup.',
    );
  }
}

function validateChamberPayload(payload: unknown): asserts payload is ChamberBackupPayload {
  if (!payload || typeof payload !== 'object') {
    throw new BackupError('INVALID_FORMAT', 'Backup data payload is missing.');
  }
  const obj = payload as Record<string, unknown>;
  if (!obj.advocate_profile || typeof obj.advocate_profile !== 'object') {
    throw new BackupError('INVALID_FORMAT', 'Backup is missing advocate_profile.');
  }
  if (!Array.isArray(obj.cases)) {
    throw new BackupError('INVALID_FORMAT', 'Backup is missing cases array.');
  }
}

export function parseBackupEnvelope(rawText: string): BackupEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new BackupError('INVALID_JSON', 'Selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new BackupError('INVALID_FORMAT', 'Invalid NyayPatra backup structure.');
  }

  const env = parsed as Record<string, unknown>;
  if (
    env.app !== BRAND.backupAppId &&
    !(BRAND.legacyBackupAppIds as readonly string[]).includes(String(env.app))
  ) {
    throw new BackupError('INVALID_FORMAT', 'This file is not a NyayPatra backup.');
  }
  if (env.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
    throw new BackupError(
      'UNSUPPORTED_VERSION',
      `Unsupported backup schema version: ${String(env.schemaVersion)}`,
    );
  }
  if (typeof env.exportedAt !== 'string' || typeof env.encrypted !== 'boolean') {
    throw new BackupError('INVALID_FORMAT', 'Backup metadata is incomplete.');
  }

  if (env.encrypted) {
    const c = env.crypto as Record<string, unknown> | undefined;
    if (
      !c ||
      c.kdf !== 'PBKDF2' ||
      c.cipher !== 'AES-GCM' ||
      typeof c.salt !== 'string' ||
      typeof c.iv !== 'string' ||
      typeof env.data !== 'string'
    ) {
      throw new BackupError('INVALID_FORMAT', 'Encrypted backup metadata is invalid.');
    }
    return env as unknown as EncryptedBackupEnvelope;
  }

  validateChamberPayload(env.data);
  return env as unknown as PlainBackupEnvelope;
}

export function buildBackupFilename(encrypted: boolean, isoDate?: string): string {
  const datePart = (isoDate || new Date().toISOString()).slice(0, 10);
  return encrypted
    ? `nyaypatra-backup-${datePart}.npbak.json`
    : `nyaypatra-backup-${datePart}.json`;
}

export async function createChamberBackup(passphrase = ''): Promise<{
  envelope: BackupEnvelope;
  jsonString: string;
  filename: string;
  exportedAt: string;
}> {
  const payload = await exportChamberData();
  const exportedAt = new Date().toISOString();
  const trimmedPass = passphrase.trim();
  const counts = { cases: payload.cases.length };

  let envelope: BackupEnvelope;
  if (trimmedPass.length > 0) {
    const { cryptoMeta, ciphertext } = await encryptPayload(payload, trimmedPass);
    envelope = {
      app: BACKUP_APP_ID,
      schemaVersion: SUPPORTED_SCHEMA_VERSION,
      exportedAt,
      encrypted: true,
      counts,
      crypto: cryptoMeta,
      data: ciphertext,
    };
  } else {
    envelope = {
      app: BACKUP_APP_ID,
      schemaVersion: SUPPORTED_SCHEMA_VERSION,
      exportedAt,
      encrypted: false,
      counts,
      data: payload,
    };
  }

  const jsonString = JSON.stringify(envelope, null, 2);
  const filename = buildBackupFilename(envelope.encrypted, exportedAt);
  setLastBackupAt(exportedAt);

  return { envelope, jsonString, filename, exportedAt };
}

export function triggerBackupDownload(jsonString: string, filename: string): void {
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
