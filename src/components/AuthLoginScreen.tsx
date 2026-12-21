import React, { useEffect, useState } from 'react';
import {
  Mail,
  Lock,
  User,
  ShieldCheck,
  Cloud,
  CloudOff,
  MailCheck,
  RefreshCw,
  ArrowLeft,
} from 'lucide-react';
import {
  EmailVerificationRequiredError,
  checkEmailVerifiedAndContinue,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  resendVerificationEmail,
  sendChamberPasswordReset,
  signOutChamber,
  type ChamberAuthUser,
} from '../firebase/auth';
import { isFirebaseConfigured } from '../firebase/config';
import { useI18n } from '../i18n/I18nContext';
import { BrandMark } from './BrandMark';
import { SlidingLangToggle } from './SlidingLangToggle';

interface AuthLoginScreenProps {
  onAuthenticated: (user: ChamberAuthUser) => void;
  onEnterDemo: () => void;
  onBackToLanding: () => void;
  notify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

export const AuthLoginScreen: React.FC<AuthLoginScreenProps> = ({
  onAuthenticated,
  onEnterDemo,
  onBackToLanding,
  notify,
}) => {
  const { lang, t } = useI18n();
  const isHi = lang === 'hi';
  const firebaseReady = isFirebaseConfigured();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Mandatory Email Verification Gate state
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || password.length < 6) {
      setError(
        isHi
          ? 'कृपया वैध ईमेल और कम से कम 6 अक्षरों का पासवर्ड दर्ज करें।'
          : 'Please enter a valid email and a password of at least 6 characters.',
      );
      return;
    }

    setBusy(true);
    try {
      const user =
        mode === 'signup'
          ? await registerWithEmail(fullName, email, password)
          : await loginWithEmail(email, password);
      notify(
        mode === 'signup'
          ? `Account created for ${user.email}`
          : `Signed in as ${user.email}`,
        'success',
      );
      onAuthenticated(user);
    } catch (err) {
      if (err instanceof EmailVerificationRequiredError) {
        setPendingVerificationEmail(err.email);
        if (err.justSent) {
          setResendCooldown(60);
          notify(
            isHi
              ? `सत्यापन ईमेल ${err.email} पर भेजा गया है।`
              : `Verification link sent to ${err.email}.`,
            'info',
          );
        }
        return;
      }
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setError('');
    setBusy(true);
    try {
      const verifiedUser = await checkEmailVerifiedAndContinue();
      if (verifiedUser) {
        notify(
          isHi
            ? `ईमेल सत्यापित हुआ — ${verifiedUser.email}`
            : `Email verified — signed in as ${verifiedUser.email}`,
          'success',
        );
        setPendingVerificationEmail(null);
        onAuthenticated(verifiedUser);
      } else {
        setError(
          isHi
            ? 'ईमेल अभी सत्यापित नहीं हुआ है। कृपया अपने इनबॉक्स (या Spam फ़ोल्डर) में आए लिंक पर क्लिक करें और पुनः जाँचें।'
            : 'Email is not verified yet. Please click the verification link in your inbox (or spam folder), then click Continue.',
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification check failed.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0) return;
    setError('');
    setBusy(true);
    try {
      await resendVerificationEmail();
      setResendCooldown(60);
      notify(
        isHi
          ? `सत्यापन ईमेल पुनः ${pendingVerificationEmail} पर भेजा गया।`
          : `Verification email resent to ${pendingVerificationEmail}.`,
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not resend verification email.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  };

  const handleBackFromVerification = async () => {
    await signOutChamber();
    setPendingVerificationEmail(null);
    setError('');
  };

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      const user = await loginWithGoogle();
      notify(`Signed in with Google (${user.email})`, 'success');
      onAuthenticated(user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in unavailable.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setError(
        isHi
          ? 'पासवर्ड रीसेट के लिए पहले ऊपर अपना ईमेल दर्ज करें।'
          : 'Enter your email address above first to reset your password.',
      );
      return;
    }
    try {
      await sendChamberPasswordReset(email);
      notify(`Password reset link sent to ${email.trim()}`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email.');
    }
  };

  return (
    <div className="vd-page-reveal flex min-h-[100dvh] flex-col bg-[#F7F7F5] text-[#141413]">
      <header className="vd-glass h-14 border-x-0 border-t-0">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6">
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

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-10">
        <div className="w-full max-w-[430px] border border-[#E4E4DF] border-t-2 border-t-[#141413] bg-white p-6 sm:p-8 shadow-[0_20px_50px_-24px_rgba(20,20,19,0.12)]">
          {pendingVerificationEmail ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] bg-[#141413] text-white">
                  <MailCheck className="h-5 w-5" />
                </div>
                <div>
                  <h1 className={`text-lg font-semibold tracking-[-0.02em] text-[#141413] ${isHi ? 'lang-hi' : ''}`}>
                    {isHi ? 'अपना ईमेल सत्यापित करें' : 'Verify Your Email Address'}
                  </h1>
                  <p className="mt-1 text-xs leading-relaxed text-[#575752]">
                    {isHi
                      ? `हमने ${pendingVerificationEmail} पर एक सत्यापन लिंक भेजा है। आगे बढ़ने के लिए कृपया उस लिंक पर क्लिक करें।`
                      : `We sent a verification link to ${pendingVerificationEmail}. Please open your inbox (or spam folder) and click the link to confirm this email belongs to you.`}
                  </p>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-[2px] border border-[#E6B8B5] bg-[#FDF3F2] px-3 py-2 text-xs font-medium text-[#8C1D18]">
                  {error}
                </p>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckVerified}
                  className="h-10 w-full rounded-[2px] bg-[#141413] px-4 text-sm font-medium text-white hover:bg-[#2A2A28] disabled:opacity-60"
                >
                  {isHi ? 'मैंने सत्यापित कर लिया — आगे बढ़ें' : "I've Verified — Continue"}
                </button>

                <button
                  type="button"
                  disabled={busy || resendCooldown > 0}
                  onClick={handleResendVerification}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[2px] border border-[#D1D1CA] bg-white px-4 text-xs font-medium text-[#141413] hover:border-[#141413] disabled:opacity-55"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>
                    {resendCooldown > 0
                      ? isHi
                        ? `पुनः भेजें (${resendCooldown}s)`
                        : `Resend Email (${resendCooldown}s)`
                      : isHi
                        ? 'सत्यापन ईमेल पुनः भेजें'
                        : 'Resend Verification Email'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleBackFromVerification}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 text-xs font-medium text-[#575752] hover:text-[#141413]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{isHi ? 'साइन इन पर लौटें' : 'Back to Sign In'}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className={`text-xl font-semibold tracking-[-0.025em] text-[#141413] ${isHi ? 'lang-hi' : ''}`}>
                    {mode === 'signin'
                      ? isHi
                        ? 'अधिवक्ता पोर्टल में साइन इन करें'
                        : 'Sign in to NyayPatra'
                      : isHi
                        ? 'नया अधिवक्ता खाता बनाएँ'
                        : 'Create advocate account'}
                  </h1>
                  <p className="mt-1 text-xs text-[#6E6E68]">
                    {isHi ? 'ईमेल सत्यापन या Google खाते से सुरक्षित प्रवेश' : 'Verified email or Google sign-in'}
                  </p>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10px] font-medium ${
                    firebaseReady
                      ? 'border-[#B8DEC6] bg-[#F1F9F4] text-[#14532D]'
                      : 'border-[#E4E4DF] bg-[#F7F7F5] text-[#575752]'
                  }`}
                >
                  {firebaseReady ? <Cloud className="h-3 w-3" /> : <CloudOff className="h-3 w-3" />}
                  {firebaseReady ? 'Firebase Sync' : 'Local Auth'}
                </span>
              </div>

              <div
                key={mode}
                role="group"
                aria-label="Authentication mode"
                className="vd-squash-pop mt-5 grid grid-cols-2 rounded-[3px] border border-[#E4E4DF] bg-[#F2F2EE] p-0.5 text-xs font-medium"
              >
                <button
                  type="button"
                  data-no-magnet="true"
                  onClick={() => {
                    setError('');
                    setMode('signin');
                  }}
                  className={`h-8 rounded-[2px] transition-colors ${
                    mode === 'signin'
                      ? 'bg-white font-semibold text-[#141413] shadow-xs'
                      : 'text-[#6E6E68] hover:text-[#141413]'
                  }`}
                >
                  {isHi ? 'साइन इन' : 'Sign In'}
                </button>
                <button
                  type="button"
                  data-no-magnet="true"
                  onClick={() => {
                    setError('');
                    setMode('signup');
                  }}
                  className={`h-8 rounded-[2px] transition-colors ${
                    mode === 'signup'
                      ? 'bg-white font-semibold text-[#141413] shadow-xs'
                      : 'text-[#6E6E68] hover:text-[#141413]'
                  }`}
                >
                  {isHi ? 'नया खाता' : 'Create Account'}
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                {mode === 'signup' && (
                  <div className="flex flex-col gap-1">
                    <label htmlFor="auth-fullname" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'अधिवक्ता का पूरा नाम' : 'Advocate Full Name'}
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E68]" />
                      <input
                        id="auth-fullname"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Adv. Rajeshwar Prasad Dubey"
                        className="h-10 w-full rounded-[3px] border border-[#D1D1CA] bg-white pl-9 pr-3 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <label htmlFor="auth-email" className="text-xs font-medium text-[#3A3A36]">
                    {isHi ? 'ईमेल पता' : 'Email Address'}
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E68]" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="advocate@nyaypatra.in"
                      className="h-10 w-full rounded-[3px] border border-[#D1D1CA] bg-white pl-9 pr-3 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="auth-password" className="text-xs font-medium text-[#3A3A36]">
                      {isHi ? 'पासवर्ड' : 'Password'}
                    </label>
                    {mode === 'signin' && firebaseReady && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-[11px] font-medium text-[#575752] hover:text-[#141413] hover:underline"
                      >
                        {isHi ? 'पासवर्ड भूल गए?' : 'Forgot password?'}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E68]" />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="h-10 w-full rounded-[3px] border border-[#D1D1CA] bg-white pl-9 pr-3 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <p role="alert" className="rounded-[2px] border border-[#E6B8B5] bg-[#FDF3F2] px-3 py-2 text-xs font-medium text-[#8C1D18]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 w-full rounded-[2px] bg-[#141413] px-4 text-sm font-medium text-white hover:bg-[#2A2A28] disabled:opacity-60"
                >
                  {mode === 'signin'
                    ? isHi
                      ? 'ईमेल से साइन इन करें'
                      : 'Continue with Email'
                    : isHi
                      ? 'खाता बनाएँ व सत्यापन ईमेल भेजें'
                      : 'Create Account & Send Verification'}
                </button>
              </form>

              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="h-10 w-full rounded-[2px] border border-[#D1D1CA] bg-white px-4 text-sm font-medium text-[#141413] hover:border-[#141413] hover:bg-[#F7F7F5] disabled:opacity-60"
                >
                  {isHi ? 'Google खाते से साइन इन करें' : 'Continue with Google'}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={onEnterDemo}
                  className="h-10 w-full rounded-[2px] border border-[#E4E4DF] bg-[#F7F7F5] px-4 text-xs font-medium text-[#575752] hover:border-[#141413] hover:text-[#141413]"
                >
                  {isHi ? 'बिना साइन-इन लाइव डेमो देखें' : 'Skip Sign-In / Explore Live Demo'}
                </button>
              </div>
            </>
          )}

          <div className="mt-5 flex items-start gap-2 border-t border-[#E4E4DF] pt-4 text-[11px] leading-snug text-[#6E6E68]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14532D]" />
            <span>
              {firebaseReady
                ? isHi
                  ? 'ईमेल स्वामित्व सत्यापन सक्रिय है। आपका डेटा Firebase Cloud Firestore के साथ सुरक्षित सिंक रहता है।'
                  : 'Email ownership verification enforced. Offline-first cache synced securely to Firebase Cloud Firestore.'
                : isHi
                  ? 'स्थानीय ऑफ़लाइन मोड सक्रिय है। क्लाउड सिंक हेतु .env में Firebase कुंजियाँ जोड़ें।'
                  : 'Running in local offline auth mode. Add VITE_FIREBASE_* keys in .env when ready to connect Firebase.'}
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};
