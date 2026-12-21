import React, { useId, useState } from 'react';
import { Check } from 'lucide-react';
import { transliterateWord } from '../utils/transliterate';

interface BilingualInputProps {
  label?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  defaultMode?: 'en' | 'hi';
  required?: boolean;
  name?: string;
  className?: string;
  helperText?: string;
  showValidTick?: boolean;
}

/**
 * Reusable BilingualInput with inline `अ / A` phonetic transliteration toggle
 * and Micro-interaction #5 (subtle inline Forest Green checkmark as you type valid content).
 */
export const BilingualInput: React.FC<BilingualInputProps> = ({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 3,
  defaultMode = 'en',
  required = false,
  name,
  className = '',
  helperText,
  showValidTick = true,
}) => {
  const inputId = useId();
  const helperId = useId();
  const [mode, setMode] = useState<'en' | 'hi'>(defaultMode);
  const [dirty, setDirty] = useState(false);

  const isValid = showValidTick && dirty && value.trim().length >= 2;

  // Live preview of the trailing Latin token being typed in Hindi mode
  const trailingLatinMatch = mode === 'hi' ? value.match(/([a-zA-Z]+)$/) : null;
  const livePreview = trailingLatinMatch ? transliterateWord(trailingLatinMatch[1]) : '';

  const handleChange = (nextRaw: string) => {
    setDirty(true);
    if (mode !== 'hi') {
      onChange(nextRaw);
      return;
    }

    const converted = nextRaw.replace(
      /([a-zA-Z]+)([\s.,;:!?()/\-\n])/g,
      (_, word: string, sep: string) => `${transliterateWord(word)}${sep}`,
    );
    onChange(converted);
  };

  const handleBlur = () => {
    if (mode === 'hi' && /[a-zA-Z]+$/.test(value)) {
      const converted = value.replace(/([a-zA-Z]+)$/, (word) => transliterateWord(word));
      onChange(converted);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (mode === 'hi' && e.key === 'Enter' && !multiline && /[a-zA-Z]+$/.test(value)) {
      const converted = value.replace(/([a-zA-Z]+)$/, (word) => transliterateWord(word));
      onChange(converted);
    }
  };

  const baseInputClasses =
    'w-full rounded border border-[#D1D1CA] bg-white px-3 py-2 pr-8 text-sm text-[#141413] placeholder:text-[#8A8A82] hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors';

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex h-5 items-center justify-between gap-2">
        {label ? (
          <label htmlFor={inputId} className="truncate text-xs font-medium text-[#3A3A36]">
            {label}
            {required && (
              <span aria-hidden="true" className="ml-0.5 text-[#991B1B]">
                *
              </span>
            )}
          </label>
        ) : (
          <span />
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          {livePreview && (
            <span
              className="inline-flex h-5 max-w-[160px] items-center truncate rounded bg-[#F2F2EE] px-1.5 text-[11px] font-medium text-[#222220]"
              aria-live="polite"
            >
              {trailingLatinMatch?.[1]} → {livePreview}
            </span>
          )}

          <div
            key={mode}
            role="group"
            aria-label="Input script"
            className="vd-squash-pop inline-flex h-5 items-center rounded border border-[#D1D1CA] bg-[#F7F7F5] p-0.5 text-[10px] font-semibold"
          >
            <button
              type="button"
              onClick={() => setMode('en')}
              aria-pressed={mode === 'en'}
              title="English script input"
              className={`inline-flex h-full items-center rounded-[2px] px-1.5 leading-none transition-colors ${
                mode === 'en'
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#6E6E68] hover:text-[#141413]'
              }`}
            >
              A
            </button>
            <button
              type="button"
              onClick={() => setMode('hi')}
              aria-pressed={mode === 'hi'}
              title="Hindi phonetic mode (Hinglish to Devanagari)"
              className={`inline-flex h-full items-center rounded-[2px] px-1.5 leading-none transition-colors ${
                mode === 'hi'
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#6E6E68] hover:text-[#141413]'
              }`}
            >
              अ
            </button>
          </div>
        </div>
      </div>

      <div className="relative">
        {multiline ? (
          <textarea
            id={inputId}
            name={name}
            rows={rows}
            value={value}
            required={required}
            placeholder={placeholder}
            aria-describedby={helperText ? helperId : undefined}
            onChange={(e) => handleChange(e.target.value)}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className={`${baseInputClasses} resize-y ${mode === 'hi' ? 'lang-hi' : ''}`}
          />
        ) : (
          <input
            id={inputId}
            type="text"
            name={name}
            value={value}
            required={required}
            placeholder={placeholder}
            aria-describedby={helperText ? helperId : undefined}
            onChange={(e) => handleChange(e.target.value)}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className={`${baseInputClasses} ${mode === 'hi' ? 'lang-hi' : ''}`}
          />
        )}

        {isValid && (
          <span
            aria-label="Valid field"
            className={`pointer-events-none absolute right-2.5 inline-flex items-center justify-center text-[#166534] ${
              multiline ? 'top-2.5' : 'top-1/2 -translate-y-1/2'
            }`}
          >
            <Check className="h-3.5 w-3.5 stroke-[2.25]" />
          </span>
        )}
      </div>

      {helperText && (
        <span id={helperId} className="text-[11px] text-[#6E6E68]">
          {helperText}
        </span>
      )}
    </div>
  );
};
