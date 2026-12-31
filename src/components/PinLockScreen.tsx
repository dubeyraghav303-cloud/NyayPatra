import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck, Check } from 'lucide-react';
import type { AdvocateProfile } from '../types/models';
import { hashPin } from '../db/db';
import { useI18n } from '../i18n/I18nContext';
import { BrandMark } from './BrandMark';
import { SlidingLangToggle } from './SlidingLangToggle';

interface PinLockScreenProps {
  profile: AdvocateProfile;
  onUnlock: (enterDemo?: boolean) => void;
  onBackToLanding: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  profile,
  onUnlock,
  onBackToLanding,
}) => {
  const { lang, t } = useI18n();
  const isHi = lang === 'hi';
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [verified, setVerified] = useState(false);
  const [focused, setFocused] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [lockoutRemaining, setLockoutRemaining] = useState<number>(0);
  const [isDefaultPin, setIsDefaultPin] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void hashPin('1234').then((defaultHash) => {
      if (active) setIsDefaultPin(!profile.pin_hash || profile.pin_hash === defaultHash);
    });
    return () => { active = false; };
  }, [profile.pin_hash]);

  useEffect(() => {
    if (lockoutUntil <= Date.now()) {
      setLockoutRemaining(0);
      return;
    }
    const id = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      setLockoutRemaining(rem);
      if (rem === 0) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [lockoutUntil]);

  const triggerShake = () => {
    setShaking(false);
    requestAnimationFrame(() => setShaking(true));
  };

  const verifyPin = useCallback(
    async (candidate: string) => {
      if (lockoutUntil > Date.now()) {
        setError(
          isHi
            ? `अनेक गलत प्रयास। ${Math.ceil((lockoutUntil - Date.now()) / 1000)} सेकंड प्रतीक्षा करें।`
            : `Too many wrong attempts. Wait ${Math.ceil((lockoutUntil - Date.now()) / 1000)}s.`,
        );
        return;
      }
      if (candidate.trim().length !== 4) {
        setError(t('pin.invalid'));
        triggerShake();
        return;
      }

      setChecking(true);
      setError('');
      try {
        const enteredHash = await hashPin(candidate);
        if (profile.pin_hash && enteredHash === profile.pin_hash) {
          setFailedAttempts(0);
          setVerified(true);
          window.setTimeout(() => {
            onUnlock(false);
          }, 280);
        } else if (!profile.pin_hash && candidate === '1234') {
          setVerified(true);
          window.setTimeout(() => {
            onUnlock(false);
          }, 280);
        } else {
          const nextFails = failedAttempts + 1;
          setFailedAttempts(nextFails);
          if (nextFails >= 5) {
            setLockoutUntil(Date.now() + 30_000);
            setLockoutRemaining(30);
            setFailedAttempts(0);
            setError(isHi ? '5 गलत प्रयास — 30 सेकंड के लिए लॉक।' : '5 wrong attempts — locked for 30 seconds.');
          } else {
            setError(`${t('pin.invalid')} (${5 - nextFails} ${isHi ? 'प्रयास शेष' : 'left'})`);
          }
          setPin('');
          triggerShake();
          inputRef.current?.focus();
        }
      } finally {
        setChecking(false);
      }
    },
    [failedAttempts, isHi, lockoutUntil, onUnlock, profile.pin_hash, t],
  );

  useEffect(() => {
    if (pin.length !== 4 || checking || verified) return;
    const timer = window.setTimeout(() => {
      void verifyPin(pin);
    }, 110);
    return () => window.clearTimeout(timer);
  }, [pin, checking, verified, verifyPin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checking || verified) return;
    await verifyPin(pin);
  };

  const advocateName = isHi
    ? profile.full_name_hi || profile.full_name_en
    : profile.full_name_en || profile.full_name_hi;

  return (
    <div className="vd-page-reveal flex min-h-screen flex-col bg-[#F7F7F5] text-[#141413]">
      <header className="vd-glass h-14 border-x-0 border-t-0">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onBackToLanding();
            }}
            className="flex items-center gap-2.5 text-left hover:opacity-85"
          >
            <BrandMark className="h-7 w-7" />
            <div>
              <div className="text-sm font-semibold leading-none tracking-[-0.02em] text-[#141413]">
                {t('app.name')}
              </div>
              <div className="mt-0.5 text-[11px] leading-none text-[#6E6E68]">
                {t('app.tagline')}
              </div>
            </div>
          </a>

          <SlidingLangToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-[400px] border border-[#E4E4DF] border-t-2 border-t-[#141413] bg-white p-8 shadow-[0_20px_50px_-24px_rgba(20,20,19,0.12)]">
          <div>
            <h1
              className={`text-xl font-semibold tracking-[-0.025em] text-[#141413] ${
                isHi ? 'lang-hi' : ''
              }`}
            >
              {advocateName}
            </h1>
            <p className={`mt-1.5 text-[13px] leading-relaxed text-[#575752] ${isHi ? 'lang-hi' : ''}`}>
              {t('pin.subtitle')}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <label htmlFor="security-pin" className="text-xs font-medium text-[#3A3A36]">
                  {isHi ? '4-अंकीय सुरक्षा पिन' : '4-Digit Security PIN'}
                </label>
                {isDefaultPin && (
                  <span className="text-[11px] text-[#6E6E68] tabular-nums-strict">
                    {t('pin.defaultHint')}
                  </span>
                )}
              </div>

              <div
                className={`relative ${shaking ? 'vd-shake' : ''}`}
                onAnimationEnd={() => setShaking(false)}
                onClick={() => inputRef.current?.focus()}
              >
                <div className="grid grid-cols-4 gap-3" aria-hidden="true">
                  {[0, 1, 2, 3].map((idx) => {
                    const isFilled = idx < pin.length;
                    const isActive = focused && !verified && idx === Math.min(pin.length, 3) && !isFilled;
                    const hasError = Boolean(error);

                    return (
                      <div
                        key={idx}
                        style={{ animationDelay: verified ? `${idx * 45}ms` : '0ms' }}
                        className={`flex h-14 items-center justify-center rounded-[3px] border transition-all duration-150 ${
                          verified
                            ? 'vd-pin-unlock-pop border-[#14532D] bg-[#F1F9F4]'
                            : hasError
                              ? 'border-[#8C1D18] bg-[#FDF3F2]'
                              : isActive
                                ? 'border-[#141413] bg-white ring-2 ring-[#141413]/10'
                                : isFilled
                                  ? 'border-[#222220] bg-white'
                                  : 'border-[#D1D1CA] bg-[#F7F7F5]'
                        }`}
                      >
                        {verified ? (
                          <Check className="h-4 w-4 text-[#14532D] stroke-[2.5]" />
                        ) : isFilled ? (
                          <span className="h-2 w-2 rounded-[1px] bg-[#141413]" />
                        ) : isActive ? (
                          <span className="h-5 w-[1.5px] bg-[#141413]" />
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                <input
                  ref={inputRef}
                  id="security-pin"
                  name="pin"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  autoComplete="one-time-code"
                  autoFocus
                  value={pin}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onChange={(e) => {
                    if (verified) return;
                    setError('');
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  aria-label={isHi ? '4-अंकीय सुरक्षा पिन दर्ज करें' : 'Enter 4-digit security PIN'}
                  aria-invalid={error ? 'true' : undefined}
                  className="absolute inset-0 h-full w-full cursor-text opacity-0"
                />
              </div>

              {error && (
                <p role="alert" className="mt-2 text-xs font-medium text-[#8C1D18]">
                  {error}
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              <button
                type="submit"
                disabled={checking || verified || lockoutRemaining > 0}
                className={`h-10 w-full rounded-[3px] px-4 text-sm font-medium text-white disabled:opacity-70 ${
                  verified ? 'bg-[#14532D]' : 'bg-[#141413] hover:bg-[#2A2A28]'
                }`}
              >
                {verified
                  ? isHi
                    ? 'सत्यापित...'
                    : 'Verified — Opening...'
                  : lockoutRemaining > 0
                    ? isHi ? `${lockoutRemaining} सेकंड प्रतीक्षा करें` : `Locked (${lockoutRemaining}s)`
                    : t('pin.unlock')}
              </button>

              {isDefaultPin && (
                <button
                  type="button"
                  disabled={verified}
                  onClick={() => onUnlock(true)}
                  className="h-10 w-full rounded-[3px] border border-[#D1D1CA] bg-white px-4 text-sm font-medium text-[#141413] hover:border-[#141413] hover:bg-[#F7F7F5]"
                >
                  {t('pin.skipDemo')}
                </button>
              )}
            </div>
          </form>

          <div className="mt-6 flex items-center gap-2 border-t border-[#E4E4DF] pt-4 text-[11px] leading-snug text-[#6E6E68]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#14532D]" />
            <span>{t('pin.privacyNote')}</span>
          </div>
        </div>
      </main>
    </div>
  );
};
