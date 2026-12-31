import { describe, expect, it } from 'vitest';
import {
  BACKUP_APP_ID,
  BackupError,
  decryptBackupPayload,
  encryptPayload,
  parseBackupEnvelope,
  type EncryptedBackupEnvelope,
} from '../backup';
import type { ChamberBackupPayload } from '../../db/db';

const samplePayload: ChamberBackupPayload = {
  advocate_profile: {
    id: 1,
    full_name_en: 'Adv. Priya Sharma',
    full_name_hi: 'अधिवक्ता प्रिया शर्मा',
    bar_council_no: 'MP/2048/2018',
    chamber_address_en: 'Office 12, Indore District Court',
    chamber_address_hi: 'कार्यालय 12, जिला न्यायालय इंदौर',
    phone: '+91 98260 11223',
    pin_hash: '',
  },
  cases: [
    {
      id: 1,
      case_number: 'RCT/101/2026',
      court_name_en: 'JMFC Indore',
      court_name_hi: 'न्यायालय प्रथम श्रेणी, इंदौर',
      petitioner_en: 'State of M.P.',
      petitioner_hi: 'म.प्र. शासन',
      respondent_en: 'Vikram Singh',
      respondent_hi: 'विक्रम सिंह',
      act_section: 'BNS 318(4)',
      case_stage: 'Arguments',
      next_hearing_date: '2026-12-30',
      previous_hearing_date: '2026-12-15',
      client_phone: '9826011223',
      notes: 'Test matter',
      status: 'active',
      created_at: '2026-12-01T10:00:00.000Z',
      updated_at: '2026-12-15T10:00:00.000Z',
    },
  ],
};

describe('backup utilities', () => {
  it('rejects invalid JSON with INVALID_JSON', () => {
    try {
      parseBackupEnvelope('{not json');
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(BackupError);
      expect((err as BackupError).code).toBe('INVALID_JSON');
    }
  });

  it('rejects foreign backup format with INVALID_FORMAT', () => {
    try {
      parseBackupEnvelope(
        JSON.stringify({ app: 'OtherApp', schemaVersion: 1, exportedAt: '2026-01-01', encrypted: false, data: {} }),
      );
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(BackupError);
      expect((err as BackupError).code).toBe('INVALID_FORMAT');
    }
  });

  it('rejects unsupported schemaVersion with UNSUPPORTED_VERSION', () => {
    try {
      parseBackupEnvelope(
        JSON.stringify({
          app: BACKUP_APP_ID,
          schemaVersion: 99,
          exportedAt: '2026-12-01T00:00:00.000Z',
          encrypted: false,
          counts: { cases: 0 },
          data: samplePayload,
        }),
      );
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(BackupError);
      expect((err as BackupError).code).toBe('UNSUPPORTED_VERSION');
    }
  });

  it('round-trips AES-GCM encrypted payload and rejects wrong passphrase', async () => {
    const { cryptoMeta, ciphertext } = await encryptPayload(samplePayload, 'court-secret-2026');
    const envelope: EncryptedBackupEnvelope = {
      app: BACKUP_APP_ID,
      schemaVersion: 1,
      exportedAt: '2026-12-30T10:00:00.000Z',
      encrypted: true,
      counts: { cases: samplePayload.cases.length },
      crypto: cryptoMeta,
      data: ciphertext,
    };

    const parsed = parseBackupEnvelope(JSON.stringify(envelope));
    expect(parsed.encrypted).toBe(true);

    const decrypted = await decryptBackupPayload(
      parsed as EncryptedBackupEnvelope,
      'court-secret-2026',
    );
    expect(decrypted.advocate_profile.full_name_en).toBe('Adv. Priya Sharma');
    expect(decrypted.cases[0].case_number).toBe('RCT/101/2026');

    try {
      await decryptBackupPayload(parsed as EncryptedBackupEnvelope, 'wrong-passphrase');
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(BackupError);
      expect((err as BackupError).code).toBe('WRONG_PASSPHRASE');
    }
  });
});
