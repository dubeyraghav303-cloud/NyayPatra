import React, { useRef, useState } from 'react';
import {
  Save,
  KeyRound,
  Database,
  Check,
  Download,
  Upload,
  ShieldCheck,
  Lock,
  AlertTriangle,
  X,
  HardDrive,
} from 'lucide-react';
import type { AdvocateProfile } from '../types/models';
import {
  getLastBackupAt,
  hashPin,
  restoreChamberData,
  saveAdvocateProfile,
  seedDemoCases,
  type ChamberBackupPayload,
  type RestoreMode,
} from '../db/db';
import {
  BackupError,
  createChamberBackup,
  decryptBackupPayload,
  parseBackupEnvelope,
  triggerBackupDownload,
  type BackupEnvelope,
} from '../utils/backup';
import { useI18n } from '../i18n/I18nContext';
import { BilingualInput } from '../components/BilingualInput';

interface SettingsModuleProps {
  profile: AdvocateProfile;
  casesCount: number;
  onProfileUpdated: (updated: AdvocateProfile) => void;
  onCasesSeeded: () => Promise<void>;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

function formatBackupTimestamp(iso: string, lang: 'en' | 'hi'): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const now = new Date();
  const isSameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();

  const timeStr = dt.toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });

  if (isSameDay) {
    return lang === 'hi' ? `आज, ${timeStr}` : `Today, ${timeStr}`;
  }

  const dateStr = dt.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${dateStr}, ${timeStr}`;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  profile,
  casesCount,
  onProfileUpdated,
  onCasesSeeded,
  notify,
}) => {
  const { lang, t } = useI18n();
  const [form, setForm] = useState<Omit<AdvocateProfile, 'id'>>({
    full_name_en: profile.full_name_en,
    full_name_hi: profile.full_name_hi,
    bar_council_no: profile.bar_council_no,
    chamber_address_en: profile.chamber_address_en,
    chamber_address_hi: profile.chamber_address_hi,
    phone: profile.phone,
    pin_hash: profile.pin_hash,
  });

  const [newPin, setNewPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveTicked, setSaveTicked] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Backup & Restore State
  const [lastBackupAt, setLastBackupAtState] = useState<string | null>(() => getLastBackupAt());
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportTicked, setExportTicked] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const restoreDialogRef = useRef<HTMLDialogElement>(null);
  const [pendingEnvelope, setPendingEnvelope] = useState<BackupEnvelope | null>(null);
  const [decryptedPayload, setDecryptedPayload] = useState<ChamberBackupPayload | null>(null);
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const [decryptError, setDecryptError] = useState('');
  const [decrypting, setDecrypting] = useState(false);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [restoring, setRestoring] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await saveAdvocateProfile(form);
      onProfileUpdated(updated);
      setSaveTicked(true);
      setTimeout(() => setSaveTicked(false), 1500);
      notify(t('settings.savedToast'), 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      notify(t('settings.pinError'), 'warning');
      return;
    }
    const pin_hash = await hashPin(newPin);
    const updated = await saveAdvocateProfile({ ...form, pin_hash });
    setForm((prev) => ({ ...prev, pin_hash }));
    onProfileUpdated(updated);
    setNewPin('');
    notify(t('settings.pinUpdated'), 'success');
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const { inserted } = await seedDemoCases();
      await onCasesSeeded();
      notify(
        inserted > 0
          ? `Loaded ${inserted} Madhya Pradesh and Uttar Pradesh district court demo cases into your local diary.`
          : 'All 6 MP/UP demo cases are already present in your Case Diary.',
        'success',
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleExportBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setExporting(true);
    try {
      const { jsonString, filename, exportedAt } = await createChamberBackup(exportPassphrase);
      triggerBackupDownload(jsonString, filename);
      setLastBackupAtState(exportedAt);
      setExportPassphrase('');
      setExportTicked(true);
      setTimeout(() => setExportTicked(false), 1500);
      notify(`${t('settings.backup.exportedToast')}: ${filename}`, 'success');
    } catch (err) {
      if (err instanceof BackupError) {
        notify(t(`settings.backup.errors.${err.code}`), 'warning');
      } else {
        notify('Backup export failed.', 'warning');
      }
    } finally {
      setExporting(false);
    }
  };

  const closeRestoreDialog = () => {
    restoreDialogRef.current?.close();
    setPendingEnvelope(null);
    setDecryptedPayload(null);
    setDecryptPassphrase('');
    setDecryptError('');
    setRestoreMode('merge');
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so re-selecting the same file still fires onChange
    e.target.value = '';
    if (!file) return;

    try {
      const rawText = await file.text();
      const envelope = parseBackupEnvelope(rawText);
      setPendingEnvelope(envelope);
      setDecryptPassphrase('');
      setDecryptError('');
      setRestoreMode('merge');
      if (envelope.encrypted) {
        setDecryptedPayload(null);
      } else {
        setDecryptedPayload(envelope.data);
      }
      restoreDialogRef.current?.showModal();
    } catch (err) {
      if (err instanceof BackupError) {
        notify(t(`settings.backup.errors.${err.code}`), 'warning');
      } else {
        notify(t('settings.backup.errors.INVALID_JSON'), 'warning');
      }
    }
  };

  const handleDecryptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEnvelope || !pendingEnvelope.encrypted) return;
    setDecryptError('');
    setDecrypting(true);
    try {
      const payload = await decryptBackupPayload(pendingEnvelope, decryptPassphrase);
      setDecryptedPayload(payload);
    } catch (err) {
      if (err instanceof BackupError) {
        setDecryptError(t(`settings.backup.errors.${err.code}`));
      } else {
        setDecryptError(t('settings.backup.errors.WRONG_PASSPHRASE'));
      }
    } finally {
      setDecrypting(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!decryptedPayload) return;
    setRestoring(true);
    try {
      const result = await restoreChamberData(decryptedPayload, restoreMode);
      onProfileUpdated(result.profile);
      setForm({
        full_name_en: result.profile.full_name_en,
        full_name_hi: result.profile.full_name_hi,
        bar_council_no: result.profile.bar_council_no,
        chamber_address_en: result.profile.chamber_address_en,
        chamber_address_hi: result.profile.chamber_address_hi,
        phone: result.profile.phone,
        pin_hash: result.profile.pin_hash,
      });
      await onCasesSeeded();
      closeRestoreDialog();
      notify(
        restoreMode === 'replace'
          ? `Archive restored verbatim (${result.totalCases} matters). Search index refreshed.`
          : `Merged backup: ${result.added} added, ${result.skipped} duplicates skipped (${result.totalCases} total cases).`,
        'success',
      );
    } finally {
      setRestoring(false);
    }
  };

  const neverBackedUpUrgent = !lastBackupAt && casesCount > 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#141413]">
          {t('settings.title')}
        </h1>
        <p className="mt-1 text-sm text-[#575752]">{t('settings.subtitle')}</p>
      </div>

      {/* Linear/Stripe-style Two-Column Hairline Bands directly on #FFFFFF */}
      <div className="divide-y divide-[#E4E4DF] border-t border-[#E4E4DF]">
        {/* Band 1: Advocate Profile */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-12">
          <div className="space-y-1 md:col-span-4">
            <h2 className="text-sm font-semibold text-[#141413]">
              {lang === 'hi' ? 'अधिवक्ता प्रोफ़ाइल' : 'Advocate Profile'}
            </h2>
            <p className="text-xs leading-relaxed text-[#6E6E68]">
              {lang === 'hi'
                ? 'आपके कोर्ट फ़ॉर्म और वकालतनामा पर स्वतः मुद्रित होने वाला विवरण।'
                : 'Appears automatically on printed court forms, Vakalatnamas, and exported backups.'}
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4 md:col-span-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <BilingualInput
                label={t('settings.fields.nameEn')}
                value={form.full_name_en}
                onChange={(val) => setForm({ ...form, full_name_en: val })}
                defaultMode="en"
                required
              />
              <BilingualInput
                label={t('settings.fields.nameHi')}
                value={form.full_name_hi}
                onChange={(val) => setForm({ ...form, full_name_hi: val })}
                defaultMode="hi"
                helperText="Type Hinglish (e.g. adhivakta rajesh) + Space"
              />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="bar-council-no" className="text-xs font-medium text-[#3A3A36]">
                  {t('settings.fields.barNo')}
                </label>
                <input
                  id="bar-council-no"
                  type="text"
                  value={form.bar_council_no}
                  onChange={(e) => setForm({ ...form, bar_council_no: e.target.value })}
                  placeholder="MP/1842/2014 or UP/09412/2018"
                  className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="advocate-phone" className="text-xs font-medium text-[#3A3A36]">
                  {t('settings.fields.phone')}
                </label>
                <input
                  id="advocate-phone"
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98260 00000"
                  className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] tabular-nums-strict hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors"
                />
              </div>

              <BilingualInput
                label={t('settings.fields.chamberEn')}
                value={form.chamber_address_en}
                onChange={(val) => setForm({ ...form, chamber_address_en: val })}
                defaultMode="en"
                multiline
                rows={2}
              />
              <BilingualInput
                label={t('settings.fields.chamberHi')}
                value={form.chamber_address_hi}
                onChange={(val) => setForm({ ...form, chamber_address_hi: val })}
                defaultMode="hi"
                multiline
                rows={2}
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className={`inline-flex h-9 items-center gap-2 rounded px-3.5 text-[13px] font-medium text-white transition-colors disabled:opacity-60 ${
                  saveTicked ? 'bg-[#166534]' : 'bg-[#222220] hover:bg-[#141413]'
                }`}
              >
                {saveTicked ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>{lang === 'hi' ? 'सहेजा गया' : 'Saved'}</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>{t('settings.saveProfile')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Band 2: Data Backup & Restore */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-12">
          <div className="space-y-2.5 md:col-span-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#141413]">
              <HardDrive className="h-4 w-4 text-[#222220]" />
              <h2>{t('settings.backup.title')}</h2>
            </div>
            <p className="text-xs leading-relaxed text-[#6E6E68]">
              {t('settings.backup.subtitle')}
            </p>
            <div className="pt-0.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium tabular-nums-strict ${
                  neverBackedUpUrgent
                    ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                    : 'border-[#E4E4DF] bg-[#F7F7F5] text-[#575752]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {lastBackupAt
                    ? `${t('settings.backup.lastBackedUp')}: ${formatBackupTimestamp(lastBackupAt, lang)}`
                    : t('settings.backup.neverBackedUp')}
                </span>
              </span>
            </div>
          </div>

          <div className="space-y-4 md:col-span-8">
            <form onSubmit={handleExportBackup} className="space-y-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="backup-passphrase"
                  className="text-xs font-medium text-[#3A3A36]"
                >
                  {t('settings.backup.passphraseLabel')}
                </label>
                <input
                  id="backup-passphrase"
                  type="password"
                  autoComplete="new-password"
                  value={exportPassphrase}
                  onChange={(e) => setExportPassphrase(e.target.value)}
                  placeholder={t('settings.backup.passphrasePlaceholder')}
                  className="w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 text-sm text-[#141413] placeholder:text-[#8A8A82] hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors"
                />
                <span className="text-[11px] text-[#6E6E68]">
                  {t('settings.backup.passphraseHint')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={exporting}
                  className={`inline-flex h-9 items-center gap-2 rounded px-3.5 text-[13px] font-medium text-white transition-colors disabled:opacity-60 ${
                    exportTicked ? 'bg-[#166534]' : 'bg-[#222220] hover:bg-[#141413]'
                  }`}
                >
                  {exportTicked ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{lang === 'hi' ? 'निर्यात हुआ' : 'Exported'}</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      <span>{t('settings.backup.exportBtn')}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-2 rounded border border-[#D1D1CA] bg-white px-3.5 text-[13px] font-medium text-[#222220] hover:border-[#141413] hover:bg-[#F7F7F5] transition-colors"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{t('settings.backup.restoreBtn')}</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileSelected}
                  className="hidden"
                  aria-label={t('settings.backup.restoreBtn')}
                />
              </div>
            </form>

            <div className="space-y-1.5 border-t border-[#F2F2EE] pt-3 text-xs text-[#6E6E68]">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 tabular-nums-strict">
                <div>
                  {lang === 'hi' ? 'प्रकरण संख्या' : 'Stored Cases'}:{' '}
                  <strong className="font-semibold text-[#141413]">{casesCount}</strong>
                </div>
                <div>
                  {lang === 'hi' ? 'फ़ाइल प्रारूप' : 'Format'}:{' '}
                  <span className="font-sans font-medium text-[#3A3A36]">.json / .npbak.json</span>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-[#575752]">
                {lang === 'hi'
                  ? 'बैकअप में आपकी प्रोफ़ाइल, प्रकरण, मुंशी कार्य, फीस लेजर और कस्टम फ़ॉर्म शामिल होते हैं। केस फ़ाइल वॉल्ट की मूल PDF/इमेज फ़ाइलें गोपनीयता व आकार के कारण केवल इसी उपकरण (IndexedDB) पर सुरक्षित रहती हैं।'
                  : 'Backups include your Advocate Profile, Cases, Court Errands, Fee Ledger, and Custom Forms. Binary attachments inside Case File Vault (PDFs/images) remain on-device in IndexedDB.'}
              </p>
            </div>
          </div>
        </section>

        {/* Band 3: Chamber PIN Lock */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-12">
          <div className="space-y-1 md:col-span-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#141413]">
              <KeyRound className="h-4 w-4 text-[#222220]" />
              <h2>{t('settings.pinSection')}</h2>
            </div>
            <p className="text-xs leading-relaxed text-[#6E6E68]">
              {lang === 'hi'
                ? 'स्थानीय वॉल्ट को लॉक करने के लिए 4-अंकीय पिन।'
                : '4-digit local security lock stored as a salted hash on this device.'}
            </p>
          </div>

          <form onSubmit={handleUpdatePin} className="md:col-span-8">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-full max-w-[200px]">
                <label htmlFor="new-pin" className="mb-1.5 block text-xs font-medium text-[#3A3A36]">
                  {t('settings.newPinLabel')}
                </label>
                <input
                  id="new-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  pattern="[0-9]{4}"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="0000"
                  className="h-9 w-full rounded border border-[#D1D1CA] bg-white px-3 text-sm tracking-[0.35em] text-[#141413] tabular-nums-strict placeholder:tracking-[0.2em] placeholder:text-[#8A8A82] hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded border border-[#222220] bg-white px-3.5 text-[13px] font-medium text-[#222220] hover:bg-[#222220] hover:text-white transition-colors"
              >
                <Check className="h-4 w-4" />
                <span>{t('settings.updatePin')}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Band 4: Compact Single-Row Demo Data Utility */}
        <section className="flex flex-wrap items-center justify-between gap-4 py-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#141413]">
              <Database className="h-4 w-4 text-[#6E6E68]" />
              <h2>{t('settings.demoSection')}</h2>
            </div>
            <p className="mt-0.5 text-xs text-[#6E6E68]">{t('settings.demoDesc')}</p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeed}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded border border-[#D1D1CA] bg-white px-3.5 text-[13px] font-medium text-[#222220] hover:border-[#141413] hover:bg-[#F7F7F5] transition-colors disabled:opacity-60"
          >
            <Database className="h-3.5 w-3.5" />
            <span>{t('diary.seedDemo')}</span>
          </button>
        </section>
      </div>

      {/* Native <dialog> Restore Preview Modal */}
      <dialog
        ref={restoreDialogRef}
        aria-labelledby="restore-dialog-heading"
        onCancel={closeRestoreDialog}
        className="m-auto w-[calc(100vw-1.25rem)] max-w-lg rounded-md border border-[#D1D1CA] bg-white p-0 text-[#141413] shadow-xl"
      >
        {pendingEnvelope && (
          <div className="flex flex-col">
            <div className="flex items-start justify-between border-b border-[#E4E4DF] px-6 py-4">
              <div>
                <h2 id="restore-dialog-heading" className="text-base font-semibold text-[#141413]">
                  {t('settings.backup.modalTitle')}
                </h2>
                <span className="mt-1 inline-flex items-center gap-1 rounded border border-[#E4E4DF] bg-[#F7F7F5] px-2 py-0.5 text-[11px] font-medium text-[#3A3A36]">
                  {pendingEnvelope.encrypted ? (
                    <>
                      <Lock className="h-3 w-3 text-[#222220]" />
                      {t('settings.backup.encryptedBadge')}
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3 w-3 text-[#222220]" />
                      {t('settings.backup.plainBadge')}
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={closeRestoreDialog}
                aria-label="Close restore modal"
                className="rounded p-1.5 text-[#6E6E68] hover:bg-[#F2F2EE] hover:text-[#141413]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              {/* Step 1: Decrypt if encrypted and not yet decrypted */}
              {pendingEnvelope.encrypted && !decryptedPayload ? (
                <form onSubmit={handleDecryptSubmit} className="space-y-4">
                  <p className="text-xs leading-relaxed text-[#575752]">
                    {t('settings.backup.decryptPrompt')}
                  </p>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="decrypt-passphrase"
                      className="text-xs font-medium text-[#3A3A36]"
                    >
                      {t('settings.backup.decryptPassphraseLabel')}
                    </label>
                    <input
                      id="decrypt-passphrase"
                      type="password"
                      autoFocus
                      required
                      value={decryptPassphrase}
                      onChange={(e) => {
                        setDecryptError('');
                        setDecryptPassphrase(e.target.value);
                      }}
                      className="rounded border border-[#D1D1CA] px-3 py-2 text-sm text-[#141413] hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10"
                    />
                    {decryptError && (
                      <p role="alert" className="mt-1 text-xs font-medium text-[#991B1B]">
                        {decryptError}
                      </p>
                    )}
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={closeRestoreDialog}
                      className="inline-flex h-9 items-center rounded border border-[#D1D1CA] bg-white px-3.5 text-[13px] font-medium text-[#575752] hover:text-[#141413]"
                    >
                      {t('settings.backup.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={decrypting}
                      className="inline-flex h-9 items-center rounded bg-[#222220] px-3.5 text-[13px] font-medium text-white hover:bg-[#141413] disabled:opacity-60"
                    >
                      {t('settings.backup.decryptBtn')}
                    </button>
                  </div>
                </form>
              ) : decryptedPayload ? (
                /* Step 2: Restore Preview + Mode Selection */
                <>
                  <div className="grid grid-cols-1 gap-3 rounded border border-[#E4E4DF] bg-[#F7F7F5] p-4 sm:grid-cols-3">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E68]">
                        {t('settings.backup.backupDate')}
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-[#141413] tabular-nums-strict">
                        {formatBackupTimestamp(pendingEnvelope.exportedAt, lang)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E68]">
                        {t('settings.backup.advocateName')}
                      </div>
                      <div className="mt-0.5 truncate text-xs font-semibold text-[#141413]">
                        {lang === 'hi'
                          ? decryptedPayload.advocate_profile.full_name_hi ||
                            decryptedPayload.advocate_profile.full_name_en ||
                            '—'
                          : decryptedPayload.advocate_profile.full_name_en ||
                            decryptedPayload.advocate_profile.full_name_hi ||
                            '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E68]">
                        {t('settings.backup.caseCount')}
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-[#222220] tabular-nums-strict">
                        {decryptedPayload.cases.length}
                      </div>
                    </div>
                  </div>

                  <fieldset className="space-y-2.5">
                    <legend className="text-xs font-semibold uppercase tracking-wider text-[#6E6E68]">
                      {t('settings.backup.modeHeading')}
                    </legend>

                    <label
                      className={`flex cursor-pointer items-start gap-3 rounded border p-3.5 transition-colors ${
                        restoreMode === 'merge'
                          ? 'border-[#141413] bg-[#F7F7F5]'
                          : 'border-[#E4E4DF] bg-white hover:border-[#D1D1CA]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="restore-mode"
                        value="merge"
                        checked={restoreMode === 'merge'}
                        onChange={() => setRestoreMode('merge')}
                        className="mt-0.5 accent-[#222220]"
                      />
                      <div>
                        <div className="text-xs font-semibold text-[#141413]">
                          {t('settings.backup.mergeTitle')}
                        </div>
                        <p className="mt-0.5 text-xs text-[#575752]">
                          {t('settings.backup.mergeDesc')}
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex cursor-pointer items-start gap-3 rounded border p-3.5 transition-colors ${
                        restoreMode === 'replace'
                          ? 'border-[#991B1B] bg-[#FEF2F2]/60'
                          : 'border-[#E4E4DF] bg-white hover:border-[#D1D1CA]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="restore-mode"
                        value="replace"
                        checked={restoreMode === 'replace'}
                        onChange={() => setRestoreMode('replace')}
                        className="mt-0.5 accent-[#991B1B]"
                      />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#141413]">
                            {t('settings.backup.replaceTitle')}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#991B1B]">
                            <AlertTriangle className="h-3 w-3" />
                            Overwrite
                          </span>
                        </div>
                        <p className="text-xs text-[#991B1B]">
                          {t('settings.backup.replaceWarning')}
                        </p>
                      </div>
                    </label>
                  </fieldset>
                </>
              ) : null}
            </div>

            {decryptedPayload && (
              <div className="flex justify-end gap-2 border-t border-[#E4E4DF] bg-[#F7F7F5] px-6 py-3.5">
                <button
                  type="button"
                  onClick={closeRestoreDialog}
                  className="inline-flex h-9 items-center rounded border border-[#D1D1CA] bg-white px-3.5 text-[13px] font-medium text-[#575752] hover:text-[#141413]"
                >
                  {t('settings.backup.cancel')}
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={handleConfirmRestore}
                  className={`inline-flex h-9 items-center rounded px-3.5 text-[13px] font-medium text-white disabled:opacity-60 ${
                    restoreMode === 'replace'
                      ? 'bg-[#991B1B] hover:bg-[#7F1D1D]'
                      : 'bg-[#222220] hover:bg-[#141413]'
                  }`}
                >
                  {t('settings.backup.confirmRestore')}
                </button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
};
