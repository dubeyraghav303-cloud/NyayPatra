import React, { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

/**
 * Requirements #5 & #6: Persistent EN | हिन्दी toggle with tactile toggle squash-and-stretch thumb.
 */
export const SlidingLangToggle: React.FC = () => {
  const { lang, setLang } = useI18n();
  const [squashing, setSquashing] = useState(false);

  useEffect(() => {
    setSquashing(true);
    const t = window.setTimeout(() => setSquashing(false), 340);
    return () => window.clearTimeout(t);
  }, [lang]);

  return (
    <div
      role="group"
      aria-label="Language selector"
      className="relative inline-grid grid-cols-2 items-center rounded-md border border-[#E4E4DF] bg-[#F2F2EE]/90 p-[3px]"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)] rounded-[4px] border border-[#E4E4DF] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)] transition-transform duration-200 ease-out ${
          squashing ? 'vd-toggle-thumb-squash' : ''
        }`}
        style={
          {
            '--toggle-x': lang === 'hi' ? '100%' : '0%',
            transform: lang === 'hi' ? 'translateX(100%)' : 'translateX(0%)',
          } as React.CSSProperties
        }
      />
      <button
        type="button"
        data-no-magnet="true"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`relative z-10 flex h-7 min-w-[54px] items-center justify-center text-[11px] font-semibold leading-none transition-colors ${
          lang === 'en' ? 'text-[#141413]' : 'text-[#6E6E68] hover:text-[#141413]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        data-no-magnet="true"
        onClick={() => setLang('hi')}
        aria-pressed={lang === 'hi'}
        className={`relative z-10 flex h-7 min-w-[54px] items-center justify-center text-[11px] font-semibold leading-none transition-colors ${
          lang === 'hi' ? 'text-[#141413]' : 'text-[#6E6E68] hover:text-[#141413]'
        }`}
      >
        हिन्दी
      </button>
    </div>
  );
};
