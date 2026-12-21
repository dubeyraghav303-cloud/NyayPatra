import React, { useEffect, useMemo, useState } from 'react';
import { Search, Scale } from 'lucide-react';
import type { StatuteMapping } from '../types/models';
import { listStatutes } from '../db/db';
import { useI18n } from '../i18n/I18nContext';
import { CountUpNumber } from '../components/MicroInteractions';

type ActFilter = 'ALL' | 'IPC' | 'CrPC';

export const StatuteConverterModule: React.FC = () => {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState('');
  const [actFilter, setActFilter] = useState<ActFilter>('ALL');
  const [items, setItems] = useState<StatuteMapping[]>([]);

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
            {t('converter.title')}
          </h1>
          <p className="mt-0.5 text-sm text-[#575752]">{t('converter.subtitle')}</p>
        </div>

        <div className="text-xs font-medium text-[#575752] tabular-nums-strict">
          <CountUpNumber value={visible.length} className="text-sm font-semibold text-[#141413]" />{' '}
          {lang === 'hi' ? 'प्रमाणित धाराएँ' : 'verified statutory mappings'}
        </div>
      </div>

      {/* Unified h-9 Search Expand + Segmented Act Filter Toggle Squash */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <search className="group relative flex-1 max-w-md focus-within:max-w-2xl transition-[max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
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
          {(['ALL', 'IPC', 'CrPC'] as ActFilter[]).map((f) => {
            const active = actFilter === f;
            const label =
              f === 'ALL'
                ? t('converter.filterAll')
                : f === 'IPC'
                  ? t('converter.filterIpc')
                  : t('converter.filterCrpc');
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
          <div className="hidden border-b border-[#E4E4DF] bg-[#F7F7F5] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6E6E68] lg:grid lg:grid-cols-12 lg:gap-5">
            <div className="lg:col-span-3">OLD → NEW STATUTE</div>
            <div className="lg:col-span-5">OFFENCE &amp; PROVISION</div>
            <div className="lg:col-span-2">CLASSIFICATION</div>
            <div className="lg:col-span-2 lg:text-right">TRIABLE BY</div>
          </div>

          <div className="divide-y divide-[#E4E4DF]">
            {visible.map((s) => {
              const isNonBailable = s.bailable === 'Non-Bailable';
              const isBailable = s.bailable === 'Bailable';
              return (
                <article
                  key={`${s.old_act}-${s.old_section}-${s.new_section}`}
                  className="grid grid-cols-1 gap-3 px-3 py-3.5 hover:bg-[#F7F7F5] transition-colors lg:grid-cols-12 lg:items-start lg:gap-5"
                >
                  {/* De-boxed Old -> New Statute */}
                  <div className="flex flex-wrap items-baseline gap-1.5 font-sans text-[13px] tabular-nums-strict lg:col-span-3">
                    <span className="font-medium text-[#6E6E68]">
                      {s.old_act} {s.old_section}
                    </span>
                    <span aria-hidden="true" className="text-[#8A8A82]">
                      →
                    </span>
                    <span className="font-semibold text-[#141413]">
                      {s.new_act} {s.new_section}
                    </span>
                  </div>

                  {/* Offence & Provision */}
                  <div className="space-y-0.5 lg:col-span-5">
                    <h2 className="text-sm font-semibold text-[#141413]">
                      {lang === 'hi' ? s.title_hi : s.title_en}
                    </h2>
                    <div className="lang-hi text-xs text-[#6E6E68]">
                      {lang === 'hi' ? s.title_en : s.title_hi}
                    </div>
                    <p
                      className={`pt-0.5 text-xs leading-relaxed text-[#3A3A36] ${
                        lang === 'hi' ? 'lang-hi' : ''
                      }`}
                    >
                      {lang === 'hi' ? s.summary_hi : s.summary_en}
                    </p>
                  </div>

                  {/* Classification */}
                  <div className="flex flex-wrap items-center gap-2 lg:col-span-2 lg:flex-col lg:items-start lg:gap-1">
                    {isNonBailable ? (
                      <span className="inline-flex items-center rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#991B1B]">
                        {s.bailable}
                      </span>
                    ) : isBailable ? (
                      <span className="text-xs font-semibold text-[#166534]">{s.bailable}</span>
                    ) : (
                      <span className="text-xs font-medium text-[#575752]">{s.bailable}</span>
                    )}
                    {s.cognizable !== 'Procedural' && (
                      <span className="text-[11px] text-[#6E6E68]">{s.cognizable}</span>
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
        <Scale className="h-3.5 w-3.5 shrink-0 text-[#222220]" />
        <span>
          Local SQLite statutory mapping table (BNS 2023 and BNSS 2023 First Schedule). Zero external AI calls.
        </span>
      </div>
    </div>
  );
};
