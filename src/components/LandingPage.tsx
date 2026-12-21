import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { BRAND } from '../config/brand';
import { BrandMark } from './BrandMark';
import { SlidingLangToggle } from './SlidingLangToggle';
import { CountUpNumber, ScrollRiseSection } from './MicroInteractions';

const PracticeJourneyCanvas = lazy(() =>
  import('./ChamberJourneyCanvas').then((m) => ({ default: m.ChamberJourneyCanvas })),
);

interface LandingPageProps {
  onOpenWorkspace: () => void;
  onEnterDemo: () => void;
  onNavigatePath: (path: string) => void;
  statuteCount: number;
  caseCount: number;
}

const CHAPTER_IDS = ['overview', 'docket', 'statutes', 'stationery', 'security'] as const;

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenWorkspace,
  onEnterDemo,
  onNavigatePath,
  statuteCount,
  caseCount,
}) => {
  const { lang } = useI18n();
  const isHi = lang === 'hi';

  const scrollProgressRef = useRef(0);
  const [scrollPercent, setScrollPercent] = useState(0);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  const chapterLabels = isHi
    ? [
        'विधिक कार्यक्षेत्र',
        'दैनिक पेशी एवं eCourts',
        'BNS एवं BNSS संहिता',
        'म.प्र. न्यायालय प्रपत्र',
        'ऑफ़लाइन सुरक्षा वॉल्ट',
      ]
    : [
        'Litigation System',
        'Docket & eCourts Sync',
        'Statutory Concordance',
        'MP Court Stationery',
        'Offline Vault Architecture',
      ];

  useEffect(() => {
    let rafPending = false;

    const updateScroll = () => {
      rafPending = false;
      const docEl = document.documentElement;
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      scrollProgressRef.current = progress;
      setScrollPercent(Math.round(progress * 100));

      const idx = Math.min(
        CHAPTER_IDS.length - 1,
        Math.floor(progress * CHAPTER_IDS.length + 0.15),
      );
      setActiveChapterIdx(idx);
    };

    const onScroll = () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(updateScroll);
      }
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const jumpToChapter = (idx: number) => {
    const el = document.getElementById(CHAPTER_IDS[idx]);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const specimenRows = [
    {
      oldSection: 'IPC 420',
      newSection: 'BNS 318(4)',
      offence: isHi
        ? 'छल और संपत्ति परिदत्त करने के लिए बेईमानी से उत्प्रेरित करना'
        : 'Cheating and dishonestly inducing delivery of property',
      bailLabel: isHi ? 'अजमानतीय' : 'Non-Bailable',
      bailTone: 'crimson' as const,
      court: isHi ? 'प्रथम श्रेणी न्यायिक मजिस्ट्रेट' : 'Judicial Magistrate First Class',
    },
    {
      oldSection: 'IPC 323',
      newSection: 'BNS 115(2)',
      offence: isHi ? 'स्वेच्छया उपहति कारित करना' : 'Voluntarily causing hurt',
      bailLabel: isHi ? 'जमानतीय' : 'Bailable',
      bailTone: 'forest' as const,
      court: isHi ? 'कोई भी मजिस्ट्रेट' : 'Any Magistrate',
    },
    {
      oldSection: 'CrPC 438',
      newSection: 'BNSS 482',
      offence: isHi
        ? 'अग्रिम जमानत (गिरफ्तारी की आशंका में निर्देश)'
        : 'Direction for grant of anticipatory bail',
      bailLabel: isHi ? 'प्रक्रियात्मक' : 'Procedural',
      bailTone: 'neutral' as const,
      court: isHi ? 'सत्र न्यायालय / उच्च न्यायालय' : 'Court of Session / High Court',
    },
    {
      oldSection: 'CrPC 125',
      newSection: 'BNSS 144',
      offence: isHi
        ? 'पत्नी, संतान और माता-पिता के भरण-पोषण का आदेश'
        : 'Order for maintenance of wives, children, and parents',
      bailLabel: isHi ? 'प्रक्रियात्मक' : 'Procedural',
      bailTone: 'neutral' as const,
      court: isHi ? 'कुटुम्ब न्यायालय / मजिस्ट्रेट' : 'Family Court / Magistrate',
    },
  ];

  const verifiedFormsIndex = [
    {
      code: 'VKL-01',
      slug: '/forms/vakalatnama',
      titleEn: 'Vakalatnama — Rule 4(1) MP Advocates Rules',
      titleHi: 'वकालतनामा — नियम 4(1) म.प्र. जिला न्यायालय प्रारूप',
    },
    {
      code: 'NKL-02',
      slug: '/forms/nakal-arji',
      titleEn: 'Certified Copy Application (Pratilipi Vibhag)',
      titleHi: 'प्रमाणित प्रतिलिपि (नकल अर्जी) आवेदन-पत्र',
    },
    {
      code: 'FHR-03',
      slug: '/forms/fehrist',
      titleEn: 'Fehrist List of Documents (5-Column MP Table)',
      titleHi: 'फेहरिस्त फार्म — दस्तावेज़ प्रस्तुति सूची',
    },
    {
      code: 'HZM-04',
      slug: '/forms/haziri-maafi',
      titleEn: 'Exemption from Personal Appearance (Sec. 355 BNSS)',
      titleHi: 'हाजिरी माफी आवेदन — धारा 355 BNSS',
    },
    {
      code: 'BAL-06',
      slug: '/forms/bail-application',
      titleEn: 'Regular & Anticipatory Bail (Sec. 480 / 482 / 483 BNSS)',
      titleHi: 'जमानत आवेदन — धारा 480 / 482 / 483 BNSS',
    },
    {
      code: 'BSA-07',
      slug: '/forms/sec-63-bsa',
      titleEn: 'Electronic Evidence Schedule Certificate (Sec. 63(4)(c) BSA)',
      titleHi: 'इलेक्ट्रॉनिक साक्ष्य प्रमाण-पत्र — धारा 63(4)(c) BSA (SHA-256)',
    },
  ];

  const specsDossier = isHi
    ? [
        { label: 'न्यायक्षेत्र', value: 'मध्य प्रदेश एवं उत्तर प्रदेश जिला न्यायालय' },
        { label: 'ई-कोर्ट्स माइग्रेशन', value: '16-अंकीय CNR, myCases.txt एवं CSV आयात' },
        { label: 'मुद्रण मापन', value: '8.5 × 14 इंच लीगल व A4 (.docx एवं प्रिंट)' },
        { label: 'स्थानीय एन्क्रिप्शन', value: 'Web Crypto PBKDF2 + AES-GCM 256-बिट' },
        { label: 'डेटा संप्रभुता', value: 'ऑफ़लाइन-प्रथम PWA + वैकल्पिक Firebase सिंक' },
      ]
    : [
        { label: 'Jurisdiction', value: 'Madhya Pradesh & Uttar Pradesh District Courts' },
        { label: 'eCourts Migration', value: '16-Digit CNR, myCases.txt, and CSV Dockets' },
        { label: 'Stationery Calibration', value: '8.5 × 14 in Legal & A4 (.docx and Direct Print)' },
        { label: 'Cryptographic Archive', value: 'Web Crypto PBKDF2 + AES-GCM 256-bit' },
        { label: 'Architecture', value: 'Offline-First PWA with Optional Firestore Sync' },
      ];

  const bailBadgeClass = (tone: 'crimson' | 'forest' | 'neutral') => {
    if (tone === 'crimson') return 'border-[#E6B8B5] bg-[#FDF3F2] text-[#8C1D18]';
    if (tone === 'forest') return 'border-[#B8DEC6] bg-[#F1F9F4] text-[#14532D]';
    return 'border-[#D1D1CA] bg-[#F7F7F5] text-[#3A3A36]';
  };

  return (
    <div className="relative min-h-[100dvh] bg-white text-[#141413]">
      {/* Fixed Full-Bleed Three.js 3D Architectural Installation */}
      <Suspense fallback={null}>
        <PracticeJourneyCanvas scrollProgressRef={scrollProgressRef} />
      </Suspense>

      {/* Subtle Swiss Architectural Grid Hairlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 left-1/2 z-[1] hidden w-full max-w-[1320px] -translate-x-1/2 border-x border-[#ECECE7]/80 xl:block"
      />

      {/* Top Architectural Perimeter Header */}
      <header className="vd-glass fixed inset-x-0 top-0 z-30 h-14 border-x-0 border-t-0">
        <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between px-5 md:px-8">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => jumpToChapter(0)}
              className="flex items-center gap-2.5 text-left"
            >
              <BrandMark className="h-7 w-7" />
              <span className="text-[15px] font-semibold tracking-[-0.025em] text-[#141413]">
                {BRAND.nameEn}
              </span>
            </button>

            {/* Direct Multi-URL Navigation Links */}
            <nav aria-label="Public routes" className="hidden items-center gap-5 text-xs font-medium text-[#575752] lg:flex">
              <a
                href="/cases"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePath('/cases');
                }}
                className="hover:text-[#141413] transition-colors"
              >
                {isHi ? 'केस रजिस्टर' : 'Case Register'}
              </a>
              <a
                href="/ecourts"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePath('/ecourts');
                }}
                className="hover:text-[#141413] transition-colors"
              >
                {isHi ? 'eCourts आयात' : 'eCourts Import'}
              </a>
              <a
                href="/statutes"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePath('/statutes');
                }}
                className="hover:text-[#141413] transition-colors"
              >
                {isHi ? 'BNS संहिता' : 'BNS Concordance'}
              </a>
              <a
                href="/forms"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePath('/forms');
                }}
                className="hover:text-[#141413] transition-colors"
              >
                {isHi ? 'प्रपत्र स्टूडियो' : 'Form Studio'}
              </a>
            </nav>
          </div>

          {/* Center Chapter Progress & Brass-Vermilion Track */}
          <div className="hidden items-center gap-3 xl:flex">
            <div className="h-[1.5px] w-24 overflow-hidden bg-[#E4E4DF]">
              <div
                className="h-full bg-[#8C1D18] transition-[width] duration-150 ease-out"
                style={{ width: `${Math.max(5, scrollPercent)}%` }}
              />
            </div>
            <span className="min-w-[148px] text-[11.5px] font-medium text-[#141413]">
              {chapterLabels[activeChapterIdx]}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <SlidingLangToggle />
            <a
              href="/signin"
              onClick={(e) => {
                e.preventDefault();
                onOpenWorkspace();
              }}
              className="inline-flex h-8 items-center rounded-[2px] bg-[#141413] px-3.5 text-xs font-medium text-white hover:bg-[#2A2A28] transition-colors"
            >
              {isHi ? 'साइन इन' : 'Sign In'}
            </a>
          </div>
        </div>
      </header>

      {/* Right-Edge Calibrated Vertical Vernier Ruler */}
      <aside
        aria-label="Section navigation"
        className="fixed right-6 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-5 lg:flex"
      >
        <div className="relative flex flex-col items-end gap-5 pr-4">
          <div className="pointer-events-none absolute right-0 top-1 bottom-1 w-px bg-[#E4E4DF]">
            <div
              className="w-px bg-[#8A6D3B] transition-[height] duration-150 ease-out"
              style={{ height: `${scrollPercent}%` }}
            />
          </div>

          {CHAPTER_IDS.map((id, idx) => {
            const active = activeChapterIdx === idx;
            return (
              <button
                key={id}
                type="button"
                onClick={() => jumpToChapter(idx)}
                className="group relative flex items-center gap-2.5 text-right"
              >
                <span
                  className={`text-[11px] transition-colors ${
                    active
                      ? 'font-semibold text-[#141413]'
                      : 'font-medium text-[#8A8A82] group-hover:text-[#4A4A46]'
                  }`}
                >
                  {chapterLabels[idx]}
                </span>
                <span
                  aria-hidden="true"
                  className={`absolute -right-4 h-[1.5px] transition-all duration-200 ${
                    active
                      ? 'w-3.5 bg-[#8C1D18]'
                      : 'w-2 bg-[#D1D1CA] group-hover:w-3 group-hover:bg-[#575752]'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </aside>

      {/* Bottom Sticky Dock (Safe-Area Padded; hidden on mobile hero to avoid duplicate CTAs) */}
      <div
        className={`vd-safe-dock pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 transition-opacity duration-200 md:px-8 ${
          scrollPercent < 14 ? 'hidden sm:block' : 'block'
        }`}
      >
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-3">
          <div className="vd-glass hidden items-center gap-2.5 rounded-[3px] px-3 py-1.5 text-xs text-[#4A4A46] sm:flex">
            <span className="h-1.5 w-1.5 bg-[#8A6D3B]" />
            <span>
              {scrollPercent < 8
                ? isHi
                  ? 'नीचे स्क्रॉल कर संपूर्ण कार्यप्रणाली देखें'
                  : 'Scroll to inspect the litigation system'
                : chapterLabels[activeChapterIdx]}
            </span>
            <span className="text-[#8A8A82] tabular-nums-strict">{scrollPercent}%</span>
          </div>

          <div className="vd-glass pointer-events-auto flex w-full items-center justify-between gap-2 rounded-[3px] p-1.5 sm:ml-auto sm:w-auto sm:justify-end">
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="h-9 flex-1 rounded-[2px] bg-[#141413] px-3.5 text-xs font-medium text-white hover:bg-[#2A2A28] sm:h-8 sm:flex-none"
            >
              {isHi ? 'कार्यक्षेत्र खोलें' : 'Open Workspace'}
            </button>
            <button
              type="button"
              onClick={onEnterDemo}
              className="h-9 flex-1 rounded-[2px] border border-[#D1D1CA] bg-[#F7F7F5] px-3.5 text-xs font-medium text-[#141413] hover:border-[#141413] hover:bg-white sm:h-8 sm:flex-none"
            >
              {isHi ? 'लाइव डेमो' : 'Explore Live Demo'}
            </button>
          </div>
        </div>
      </div>

      {/* ===================================================================
          EDITORIAL SCROLL CHAPTERS — Asymmetric Swiss Grid Over 3D WebGL
      =================================================================== */}
      <main className="relative z-10 mx-auto max-w-[1240px] px-4 sm:px-6 md:px-8 lg:pr-44 pb-20">
        {/* CHAPTER 1: ARCHITECTURAL FLAGSHIP HERO */}
        <section
          id="overview"
          className="flex min-h-[100dvh] flex-col justify-center pt-20 pb-16"
        >
          <div className="max-w-[44rem] space-y-6 sm:space-y-8">
            <h1
              className={`font-normal text-[#141413] text-[clamp(1.95rem,1.25rem+3.6vw,4.55rem)] ${
                isHi
                  ? 'lang-hi leading-[1.24] tracking-[-0.015em]'
                  : 'leading-[1.04] tracking-[-0.042em]'
              }`}
            >
              {isHi
                ? 'मध्य प्रदेश और उत्तर प्रदेश के जिला न्यायालय अधिवक्ताओं के लिए निर्मित सटीक विधिक कार्यप्रणाली।'
                : 'Litigation infrastructure calibrated for Madhya Pradesh and Uttar Pradesh district courts.'}
            </h1>

            <p
              className={`max-w-[54ch] text-[16px] leading-[1.66] text-[#4A4A46] ${
                isHi ? 'lang-hi' : ''
              }`}
            >
              {isHi
                ? 'eCourts प्रकरण माइग्रेशन, दैनिक कॉज़-लिस्ट रजिस्टर, BNS एवं BNSS धारा संहिता, परिसीमा गणना और 8.5 × 14 इंच लीगल कोर्ट फ़ॉर्म स्टूडियो एक ऑफ़लाइन-प्रथम प्लेटफ़ॉर्म में।'
                : 'Migrate dockets from eCourts India, manage daily cause lists across courtrooms, cross-examine BNS and BNSS schedules, and export verified MP district court filings to Legal-size Word documents without external AI.'}
            </p>

            <div className="grid grid-cols-1 gap-2.5 pt-1 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="h-11 w-full rounded-[2px] bg-[#141413] px-6 text-sm font-medium text-white hover:bg-[#2A2A28] sm:w-auto"
              >
                {isHi ? 'अधिवक्ता पोर्टल में प्रवेश करें' : 'Sign In to Workspace'}
              </button>
              <button
                type="button"
                onClick={onEnterDemo}
                className="h-11 w-full rounded-[2px] border border-[#141413] bg-white/95 px-6 text-sm font-medium text-[#141413] hover:bg-[#F7F7F5] sm:w-auto"
              >
                {isHi ? 'लाइव डेमो देखें' : 'Explore Live Demo'}
              </button>
              <button
                type="button"
                onClick={() => onNavigatePath('/ecourts')}
                className="hidden h-11 rounded-[2px] border border-[#D1D1CA] bg-[#F7F7F5]/90 px-5 text-xs font-medium text-[#3A3A36] hover:border-[#141413] hover:text-[#141413] sm:inline-flex sm:items-center"
              >
                {isHi ? 'eCourts से केस लाएँ' : 'Import from eCourts'}
              </button>
            </div>

            {/* Precision Architectural Ledger Strip (Zero floating SaaS card grid) */}
            <div className="grid grid-cols-2 gap-6 border-y border-[#141413]/15 bg-white/82 backdrop-blur-md py-5 px-4 sm:grid-cols-4">
              <div>
                <div className="text-3xl font-light tracking-[-0.04em] text-[#141413] tabular-nums-strict">
                  <CountUpNumber value={statuteCount} />
                </div>
                <div className="mt-1 text-[11.5px] text-[#575752]">
                  {isHi ? 'प्रमाणित BNS / BNSS धाराएँ' : 'Audited BNS & BNSS mappings'}
                </div>
              </div>
              <div>
                <div className="text-3xl font-light tracking-[-0.04em] text-[#141413] tabular-nums-strict">
                  <CountUpNumber value={7} />
                </div>
                <div className="mt-1 text-[11.5px] text-[#575752]">
                  {isHi ? 'सत्यापित म.प्र. कोर्ट प्रपत्र' : 'Verified MP court forms'}
                </div>
              </div>
              <div>
                <div className="text-3xl font-light tracking-[-0.04em] text-[#141413] tabular-nums-strict">
                  <CountUpNumber value={caseCount} />
                </div>
                <div className="mt-1 text-[11.5px] text-[#575752]">
                  {isHi ? 'पंजीकृत प्रकरण' : 'Active register matters'}
                </div>
              </div>
              <div>
                <div className="text-3xl font-light tracking-[-0.04em] text-[#141413] tabular-nums-strict">
                  16-CNR
                </div>
                <div className="mt-1 text-[11.5px] text-[#575752]">
                  {isHi ? 'eCourts myCases.txt आयात' : 'Direct eCourts migration'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CHAPTER 2: ASYMMETRIC CAUSE-LIST & ECOURTS MIGRATION */}
        <ScrollRiseSection
          id="docket"
          className="flex min-h-[88vh] flex-col justify-center py-20"
        >
          <div className="ml-auto w-full max-w-[44rem] border-t-2 border-[#141413] bg-white/88 backdrop-blur-md p-7 sm:p-10 shadow-[0_20px_50px_-24px_rgba(20,20,19,0.12)]">
            <h2
              className={`text-2xl font-normal tracking-[-0.032em] text-[#141413] sm:text-[2.35rem] ${
                isHi ? 'lang-hi leading-[1.28]' : 'leading-[1.1]'
              }`}
            >
              {isHi
                ? 'eCourts से एक क्लिक में प्रकरण लाएँ और न्यायालय-वार दैनिक बोर्ड देखें।'
                : 'Migrate your existing eCourts portfolio in seconds and work from a courtroom-grouped docket.'}
            </h2>

            <p className={`mt-4 text-sm leading-[1.68] text-[#4A4A46] ${isHi ? 'lang-hi' : ''}`}>
              {isHi
                ? 'eCourts Services ऐप की myCases.txt फ़ाइल या 16-अंकीय CNR कोड सीधे अपलोड करें। इंदौर, भोपाल, जबलपुर, ग्वालियर, लखनऊ, प्रयागराज और वाराणसी के न्यायालय परिसर स्वतः पहचाने जाते हैं।'
                : 'Upload your myCases.txt export from the eCourts Services mobile app or paste 16-digit CNR numbers. District court establishments across Indore, Bhopal, Jabalpur, Gwalior, Lucknow, Prayagraj, and Varanasi resolve automatically into bilingual records.'}
            </p>

            <div className="mt-7 divide-y divide-[#E4E4DF] border-y border-[#E4E4DF] text-xs">
              <div className="flex flex-col gap-1 py-3 font-medium sm:grid sm:grid-cols-12 sm:items-center">
                <span className="text-[#141413] tabular-nums-strict sm:col-span-4">MPIN010048922025</span>
                <span className="text-[#4A4A46] sm:col-span-5">JMFC Court, Indore — BNS 318(4)</span>
                <span className="font-semibold text-[#14532D] sm:col-span-3 sm:text-right">Auto-Decoded</span>
              </div>
              <div className="flex flex-col gap-1 py-3 font-medium sm:grid sm:grid-cols-12 sm:items-center">
                <span className="text-[#141413] tabular-nums-strict sm:col-span-4">MPBP020017402025</span>
                <span className="text-[#4A4A46] sm:col-span-5">3rd Civil Judge Sr. Div., Bhopal</span>
                <span className="font-semibold text-[#14532D] sm:col-span-3 sm:text-right">Auto-Decoded</span>
              </div>
              <div className="flex flex-col gap-1 py-3 font-medium sm:grid sm:grid-cols-12 sm:items-center">
                <span className="text-[#141413] tabular-nums-strict sm:col-span-4">UPLK010033192025</span>
                <span className="text-[#4A4A46] sm:col-span-5">Addl. Sessions Judge-II, Lucknow</span>
                <span className="font-semibold text-[#14532D] sm:col-span-3 sm:text-right">Auto-Decoded</span>
              </div>
            </div>
          </div>
        </ScrollRiseSection>

        {/* CHAPTER 3: SWISS STATUTORY CONCORDANCE SPECIMEN */}
        <ScrollRiseSection
          id="statutes"
          className="flex min-h-[88vh] flex-col justify-center py-20"
        >
          <div className="w-full border-t-2 border-[#141413] bg-white/90 backdrop-blur-md p-6 sm:p-9 shadow-[0_20px_50px_-24px_rgba(20,20,19,0.12)]">
            <div className="mb-6 flex flex-col justify-between gap-2 md:flex-row md:items-end">
              <h2
                className={`text-2xl font-normal tracking-[-0.03em] text-[#141413] sm:text-3xl ${
                  isHi ? 'lang-hi' : ''
                }`}
              >
                {isHi
                  ? 'IPC से BNS और CrPC से BNSS प्रमाणित धारा तालिका'
                  : 'Deterministic IPC to BNS and CrPC to BNSS Concordance'}
              </h2>
              <a
                href="/statutes"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePath('/statutes');
                }}
                className="text-xs font-semibold text-[#141413] underline underline-offset-4 hover:text-[#8A6D3B]"
              >
                {isHi ? 'संपूर्ण 44-धारा संहिता खोलें' : 'Inspect full 44-section index (/statutes)'}
              </a>
            </div>

            <div className="overflow-x-auto border-y border-[#E4E4DF]" tabIndex={0} role="region" aria-label="Statutory concordance preview">
              <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E4E4DF] bg-[#F7F7F5] text-[11px] font-semibold text-[#575752]">
                    <th className="px-4 py-3">{isHi ? 'पूर्व धारा' : 'Prior Code'}</th>
                    <th className="px-4 py-3">{isHi ? 'नवीन संहिता (2023)' : '2023 Sanhita'}</th>
                    <th className="px-4 py-3">{isHi ? 'अपराध / प्रावधान' : 'Offence or Provision'}</th>
                    <th className="px-4 py-3">{isHi ? 'वर्गीकरण' : 'Classification'}</th>
                    <th className="px-4 py-3">{isHi ? 'विचारणीय न्यायालय' : 'Triable Court'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4DF] bg-white">
                  {specimenRows.map((row) => (
                    <tr key={row.oldSection} className="hover:bg-[#F7F7F5] transition-colors">
                      <td className="px-4 py-3.5 text-xs font-medium text-[#6E6E68] tabular-nums-strict">
                        {row.oldSection}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-[#141413] tabular-nums-strict">
                        {row.newSection}
                      </td>
                      <td className={`px-4 py-3.5 text-xs text-[#141413] ${isHi ? 'lang-hi' : ''}`}>
                        {row.offence}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-block rounded-[2px] border px-2 py-0.5 text-[11px] font-medium ${bailBadgeClass(
                            row.bailTone,
                          )}`}
                        >
                          {row.bailLabel}
                        </span>
                      </td>
                      <td className={`px-4 py-3.5 text-xs text-[#4A4A46] ${isHi ? 'lang-hi' : ''}`}>
                        {row.court}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </ScrollRiseSection>

        {/* CHAPTER 4: AUTHENTIC MP COURT STATIONERY & .DOCX EXPORT */}
        <ScrollRiseSection
          id="stationery"
          className="flex min-h-[88vh] flex-col justify-center py-20"
        >
          <div className="ml-auto w-full max-w-[44rem] border-t-2 border-[#141413] bg-white/90 backdrop-blur-md p-7 sm:p-10 shadow-[0_20px_50px_-24px_rgba(20,20,19,0.12)]">
            <h2
              className={`text-2xl font-normal tracking-[-0.032em] text-[#141413] sm:text-[2.25rem] ${
                isHi ? 'lang-hi leading-[1.3]' : 'leading-[1.1]'
              }`}
            >
              {isHi
                ? 'मध्य प्रदेश जिला न्यायालयों के वास्तविक प्रारूप, सीधे Word (.docx) और लीगल प्रिंट में।'
                : 'Authentic Madhya Pradesh district court formats, calibrated for Legal paper and Word (.docx) export.'}
            </h2>

            <div className="mt-6 divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
              {verifiedFormsIndex.map((item) => (
                <a
                  key={item.code}
                  href={item.slug}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePath(item.slug);
                  }}
                  className="group flex items-center justify-between gap-4 py-3.5 text-left hover:bg-[#F7F7F5] px-2 -mx-2 transition-colors"
                >
                  <div>
                    <div className={`text-xs font-semibold text-[#141413] group-hover:underline ${isHi ? 'lang-hi' : ''}`}>
                      {isHi ? item.titleHi : item.titleEn}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6E6E68] tabular-nums-strict">
                      {item.slug}
                    </div>
                  </div>
                  <span className="shrink-0 border border-[#D1D1CA] bg-[#F7F7F5] px-2 py-0.5 text-[10.5px] font-semibold text-[#141413] tabular-nums-strict">
                    {item.code}
                  </span>
                </a>
              ))}
            </div>
          </div>
        </ScrollRiseSection>

        {/* CHAPTER 5: TECHNICAL SPECIFICATION DOSSIER & ENTRY */}
        <ScrollRiseSection
          id="security"
          className="flex min-h-[88vh] flex-col justify-center py-24"
        >
          <div className="mx-auto w-full max-w-3xl border-t-2 border-[#141413] bg-white/92 backdrop-blur-md p-8 sm:p-12 shadow-[0_24px_60px_-28px_rgba(20,20,19,0.16)]">
            <h2
              className={`text-2xl font-normal tracking-[-0.032em] text-[#141413] sm:text-4xl ${
                isHi ? 'lang-hi leading-[1.3]' : 'leading-[1.1]'
              }`}
            >
              {isHi
                ? 'मुवक्किल की गोपनीयता और ऑफ़लाइन विश्वसनीयता के लिए निर्मित।'
                : 'Engineered for advocate-client confidentiality and zero-network courtroom reliability.'}
            </h2>

            <div className="mt-7 divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
              {specsDossier.map((spec) => (
                <div
                  key={spec.label}
                  className="flex flex-col justify-between gap-1 py-3 text-xs sm:flex-row sm:items-baseline"
                >
                  <span className="font-medium text-[#6E6E68]">{spec.label}</span>
                  <span className="font-semibold text-[#141413] tabular-nums-strict sm:text-right">
                    {spec.value}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="h-11 rounded-[2px] bg-[#141413] px-6 text-sm font-medium text-white hover:bg-[#2A2A28]"
              >
                {isHi ? 'कार्यक्षेत्र में साइन इन करें' : 'Sign In to NyayPatra'}
              </button>
              <button
                type="button"
                onClick={onEnterDemo}
                className="h-11 rounded-[2px] border border-[#141413] bg-white px-6 text-sm font-medium text-[#141413] hover:bg-[#F7F7F5]"
              >
                {isHi ? 'लाइव डेमो खोलें' : 'Explore Live Demo'}
              </button>
            </div>
          </div>
        </ScrollRiseSection>
      </main>
    </div>
  );
};
