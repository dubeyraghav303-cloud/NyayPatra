import React, { useEffect, useMemo, useState } from 'react';
import { Search, Scale, Copy, Check, FileText } from 'lucide-react';
import type { FormTemplateId, StatuteMapping } from '../types/models';
import { listStatutes } from '../db/db';
import { useI18n } from '../i18n/I18nContext';
import { CountUpNumber } from '../components/MicroInteractions';

type ActFilter = 'ALL' | 'IPC' | 'CrPC' | 'IEA';

interface StatuteConverterModuleProps {
  onOpenFormTemplate?: (templateId: FormTemplateId) => void;
}

function getLinkedTemplate(s: StatuteMapping): FormTemplateId | null {
  if (s.new_act === 'BSA' && s.new_section === '63') return 'sec_63_bsa';
  if (s.new_act === 'BNSS' && s.new_section === '144') return 'maintenance_144';
  if (s.new_act === 'BNSS' && (s.new_section === '480' || s.new_section === '483')) return 'bail_application';
  if (s.new_act === 'BNSS' && s.new_section === '355') return 'haziri_maafi';
  if (s.new_act === 'BNSS' && s.new_section === '359') return 'razinama';
  return null;
}

export const StatuteConverterModule: React.FC<StatuteConverterModuleProps> = ({
  onOpenFormTemplate,
}) => {
  const { lang, t } = useI18n();
  const isHi = lang === 'hi';
  const [query, setQuery] = useState('');
  const [actFilter, setActFilter] = useState<ActFilter>('ALL');
  const [items, setItems] = useState<StatuteMapping[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const res = await listStatutes(query);
      if (active) setItems(res);
    };
    void load();
    return () => {
      active = false;
    };
  }, [query]);

  const visible = useMemo(() => {
    if (actFilter === 'ALL') return items;
    return items.filter((item) => item.old_act === actFilter);
  }, [items, actFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4DF] pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#141413]">
            {isHi ? 'IPC / CrPC / IEA ↔ BNS / BNSS / BSA संहिता' : 'IPC / CrPC / IEA ↔ BNS / BNSS / BSA Concordance'}
          </h1>
          <p className="mt-0.5 text-sm text-[#575752]">
            {isHi
              ? 'तीनों नवीन भारतीय आपराधिक संहिताओं (2023) का त्वरित ऑफ़लाइन मिलान।'
              : 'Instant offline cross-reference across all three 2023 Indian criminal codes.'}
          </p>
        </div>

        <div className="text-xs font-medium text-[#575752] tabular-nums-strict">
          <CountUpNumber value={visible.length} className="text-sm font-semibold text-[#141413]" />{' '}
          {lang === 'hi' ? 'प्रमाणित धाराएँ' : 'verified statutory mappings'}
        </div>
      </div>

      {/* Unified h-9 Search Expand + Segmented Act Filter Toggle Squash */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <search className="group relative flex-1 max-w-lg focus-within:max-w-2xl transition-[max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E68] transition-colors group-focus-within:text-[#141413]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('converter.searchPlaceholder')}
            aria-label={t('converter.searchPlaceholder')}
            className="h-9 w-full rounded border border-[#D1D1CA] bg-white pl-9 pr-3 text-sm text-[#141413] placeholder:text-[#8A8A82] hover:border-[#8A8A82] focus:border-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/10 transition-colors"
          />
        </search>

        <div
          key={actFilter}
          role="group"
          aria-label="Filter by statute"
          className="vd-squash-pop inline-flex h-9 shrink-0 items-center rounded border border-[#D1D1CA] bg-[#F7F7F5] p-0.5"
        >
          {(['ALL', 'IPC', 'CrPC', 'IEA'] as ActFilter[]).map((f) => {
            const active = actFilter === f;
            const label =
              f === 'ALL'
                ? t('converter.filterAll')
                : f === 'IPC'
                  ? t('converter.filterIpc')
                  : f === 'CrPC'
                    ? t('converter.filterCrpc')
                    : lang === 'hi'
                      ? 'IEA → BSA'
                      : 'IEA → BSA';
            return (
              <button
                key={f}
                type="button"
                onClick={() => setActFilter(f)}
                aria-pressed={active}
                className={`h-full rounded-[3px] px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#6E6E68] hover:text-[#141413]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="border-y border-[#E4E4DF] bg-[#F7F7F5] p-10 text-center text-sm text-[#6E6E68]">
          {t('converter.noMatches')}
        </div>
      ) : (
        /* Swiss Statutory Concordance Table */
        <div className="border-y border-[#E4E4DF] bg-white">
          <div className="hidden border-b border-[#E4E4DF] bg-[#F7F7F5] px-3 py-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#6E6E68] lg:grid lg:grid-cols-12 lg:gap-5">
            <div className="lg:col-span-3">{isHi ? 'पूर्व → नवीन धारा' : 'OLD → NEW STATUTE'}</div>
            <div className="lg:col-span-5">{isHi ? 'अपराध एवं प्रावधान' : 'OFFENCE & PROVISION'}</div>
            <div className="lg:col-span-2">{isHi ? 'वर्गीकरण' : 'CLASSIFICATION'}</div>
            <div className="lg:col-span-2 lg:text-right">{isHi ? 'विचारणीय न्यायालय' : 'TRIABLE BY'}</div>
          </div>

          <div className="divide-y divide-[#E4E4DF]">
            {visible.map((s) => {
              const isNonBailable = s.bailable === 'Non-Bailable';
              const isBailable = s.bailable === 'Bailable';
              const rowKey = `${s.old_act}-${s.old_section}-${s.new_section}`;
              const linkedTpl = getLinkedTemplate(s);
              const citationText = `${s.new_act} Sec. ${s.new_section} (Old ${s.old_act} Sec. ${s.old_section}) — ${s.title_en}`;
              return (
                <article
                  key={rowKey}
                  className="grid grid-cols-1 gap-3 px-3 py-3.5 hover:bg-[#F7F7F5] transition-colors lg:grid-cols-12 lg:items-start lg:gap-5"
                >
                  {/* De-boxed Old -> New Statute */}
                  <div className="space-y-1.5 lg:col-span-3">
                    <div className="flex flex-wrap items-baseline gap-1.5 font-sans text-[13px] tabular-nums-strict">
                      <span className="font-medium text-[#6E6E68]">
                        {s.old_act} {s.old_section}
                      </span>
                      <span aria-hidden="true" className="text-[#6E6E68]">
                        →
                      </span>
                      <span className="font-semibold text-[#141413]">
                        {s.new_act} {s.new_section}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(citationText);
                            setCopiedKey(rowKey);
                            setTimeout(() => setCopiedKey(null), 1500);
                          } catch {
                            // ignore
                          }
                        }}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-[3px] border border-[#E4E4DF] bg-white px-2 py-0.5 text-xs font-medium text-[#575752] hover:border-[#141413] hover:text-[#141413]"
                      >
                        {copiedKey === rowKey ? <Check className="h-3 w-3 text-[#14532D]" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedKey === rowKey ? (isHi ? 'कॉपी हुआ' : 'Copied') : isHi ? 'संदर्भ' : 'Cite'}</span>
                      </button>
                      {linkedTpl && onOpenFormTemplate && (
                        <button
                          type="button"
                          onClick={() => onOpenFormTemplate(linkedTpl)}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-[3px] border border-[#141413] bg-white px-2 py-0.5 text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white"
                        >
                          <FileText className="h-3 w-3" />
                          <span>{isHi ? 'प्रपत्र' : 'Draft'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Offence & Provision */}
                  <div className="space-y-0.5 lg:col-span-5">
                    <h2 className="text-sm font-semibold text-[#141413]">
                      {isHi ? s.title_hi : s.title_en}
                    </h2>
                    <div className={`${isHi ? '' : 'lang-hi'} text-xs text-[#6E6E68]`}>
                      {isHi ? s.title_en : s.title_hi}
                    </div>
                    <p className={`pt-0.5 text-xs leading-relaxed text-[#3A3A36] ${isHi ? 'lang-hi' : ''}`}>
                      {isHi ? s.summary_hi : s.summary_en}
                    </p>
                  </div>

                  {/* Classification */}
                  <div className="flex flex-wrap items-center gap-2 lg:col-span-2 lg:flex-col lg:items-start lg:gap-1">
                    {isNonBailable ? (
                      <span className="inline-flex items-center rounded-[3px] border border-[#E6B8B5] bg-[#FDF3F2] px-2 py-0.5 text-xs font-medium text-[#8C1D18]">
                        {s.bailable}
                      </span>
                    ) : isBailable ? (
                      <span className="text-xs font-semibold text-[#14532D]">{s.bailable}</span>
                    ) : (
                      <span className="text-xs font-medium text-[#575752]">{s.bailable}</span>
                    )}
                    {s.cognizable !== 'Procedural' && (
                      <span className="text-xs text-[#6E6E68]">{s.cognizable}</span>
                    )}
                  </div>

                  {/* Triable By */}
                  <div className="text-xs text-[#575752] lg:col-span-2 lg:text-right">
                    {s.triable_by}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 border-t border-[#E4E4DF] pt-3 text-xs text-[#6E6E68]">
        <Scale className="h-3.5 w-3.5 shrink-0 text-[#141413]" />
        <span>
          {isHi
            ? 'ऑफ़लाइन विधिक संहिता (BNS, BNSS एवं BSA 2023)। शून्य बाहरी AI API कॉल।'
            : 'Offline statutory concordance index (BNS, BNSS & BSA 2023). Zero external AI calls.'}
        </span>
      </div>
    </div>
  );
};
