import React from 'react';
import { ShieldCheck, Languages } from 'lucide-react';
import type { AppLanguage } from '../types/models';
import { BrandMark } from './BrandMark';

export const LanguageTransitionOverlay: React.FC<{
  targetLang: AppLanguage | null;
}> = ({ targetLang }) => {
  if (!targetLang) return null;

  const isHi = targetLang === 'hi';

  return (
    <div
      key={`lang-veil-${targetLang}`}
      aria-hidden="true"
      className="no-print vd-curtain-sweep fixed inset-0 z-[100] flex items-center justify-center bg-white/90 backdrop-blur-xl"
    >
      <div className="vd-aperture-card flex min-w-[280px] flex-col items-center border border-[#E4E4DF] bg-white px-8 py-6 text-center shadow-lg">
        <div className="flex h-10 w-10 items-center justify-center rounded-[3px] bg-[#141413] text-white">
          <Languages className="h-5 w-5" />
        </div>
        <div className={`mt-3 text-xl font-semibold tracking-tight text-[#141413] ${isHi ? 'lang-hi' : ''}`}>
          {isHi ? 'हिन्दी भाषा मोड' : 'English Interface Mode'}
        </div>
        <div className="mt-1 text-xs text-[#6E6E68]">
          {isHi ? 'देवनागरी लिपि सक्रिय हो रही है' : 'Switching interface to English'}
        </div>
        <div className="mt-4 h-[2px] w-32 overflow-hidden bg-[#E4E4DF]">
          <div className="vd-line-draw h-full w-full bg-[#8C1D18]" />
        </div>
      </div>
    </div>
  );
};

export type StageTransitionKind = 'to-pin' | 'unlock' | null;

export const ChamberStageOverlay: React.FC<{
  kind: StageTransitionKind;
  lang: AppLanguage;
}> = ({ kind, lang }) => {
  if (!kind) return null;

  const isHi = lang === 'hi';
  const isUnlock = kind === 'unlock';

  return (
    <div
      key={`stage-veil-${kind}`}
      aria-hidden="true"
      className="no-print vd-curtain-sweep fixed inset-0 z-[110] flex items-center justify-center bg-white/92 backdrop-blur-xl"
    >
      <div className="vd-aperture-card flex min-w-[300px] flex-col items-center border border-[#E4E4DF] bg-white px-9 py-7 text-center shadow-lg">
        {isUnlock ? (
          <div className="flex h-11 w-11 items-center justify-center rounded-[3px] bg-[#14532D] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
        ) : (
          <BrandMark className="h-10 w-10" />
        )}

        <div className={`mt-3.5 text-lg font-semibold tracking-tight text-[#141413] ${isHi ? 'lang-hi' : ''}`}>
          {isUnlock
            ? isHi
              ? 'कार्यक्षेत्र अनलॉक हुआ'
              : 'Workspace Unlocked'
            : isHi
              ? 'सुरक्षित प्रवेश खुल रहा है'
              : 'Opening Advocate Portal'}
        </div>

        <div className={`mt-1 text-xs text-[#6E6E68] ${isHi ? 'lang-hi' : ''}`}>
          {isUnlock
            ? isHi
              ? 'आपका स्थानीय केस रजिस्टर तैयार हो रहा है'
              : 'Preparing your litigation register and verified court forms'
            : isHi
              ? '4-अंकीय सुरक्षा सत्यापन'
              : 'Encrypted session verification'}
        </div>

        <div className="mt-4 h-[2px] w-36 overflow-hidden bg-[#E4E4DF]">
          <div
            className={`vd-line-draw h-full w-full ${
              isUnlock ? 'bg-[#14532D]' : 'bg-[#8A6D3B]'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
