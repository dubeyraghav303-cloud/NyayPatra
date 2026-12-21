import Sanscript from '@indic-transliteration/sanscript';

/**
 * 100% Offline Phonetic Hinglish-to-Devanagari Transliteration Engine
 * Built for MP & UP Indian District Court drafting.
 *
 * Architecture:
 *   1. High-precision Indian District Court legal vocabulary dictionary (handles
 *      exact court orthography such as ण vs न, ज़, दीर्घ मात्राएँ, and standard Hindi spellings).
 *   2. Hinglish-to-ITRANS phonetic normalizer (word-final long vowels, retroflex/nasal
 *      conventions, Hindi schwa deletion so trailing halants are avoided).
 *   3. @indic-transliteration/sanscript deterministic ITRANS -> Devanagari engine
 *      for rock-solid conjuncts, halants, and Unicode matra composition.
 */

const LEGAL_DICTIONARY: Record<string, string> = {
  // Core Court, Pleadings & Procedure Terms
  nyayalaya: 'न्यायालय',
  nyayalay: 'न्यायालय',
  nyayadhish: 'न्यायाधीश',
  nyayadheesh: 'न्यायाधीश',
  prarthana: 'प्रार्थना',
  prarthna: 'प्रार्थना',
  patra: 'पत्र',
  mukadma: 'मुकदमा',
  mukadama: 'मुकदमा',
  prakaran: 'प्रकरण',
  nakal: 'नकल',
  arji: 'अर्जी',
  arzi: 'अर्जी',
  vakalatnama: 'वकालतनामा',
  vikalatnama: 'वकालतनामा',
  haziri: 'हाजिरी',
  hajiri: 'हाजिरी',
  maafi: 'माफी',
  mafi: 'माफी',
  fehrist: 'फेहरिस्त',
  fihrist: 'फेहरिस्त',
  tarikh: 'तारीख',
  tareekh: 'तारीख',
  peshi: 'पेशी',
  sunwai: 'सुनवाई',
  sunvai: 'सुनवाई',
  sthagan: 'स्थगन',
  zamanat: 'जमानत',
  jamanat: 'जमानत',
  agrim: 'अग्रिम',
  dhara: 'धारा',
  adhiniyam: 'अधिनियम',
  adhivakta: 'अधिवक्ता',
  vakeel: 'वकील',
  vakil: 'वकील',
  vadi: 'वादी',
  prativadi: 'प्रतिवादी',
  parivadi: 'परिवादी',
  pratipakshi: 'प्रतिपक्षी',
  vipakshi: 'विपक्षी',
  paksh: 'पक्ष',
  pakshkar: 'पक्षकार',
  abhiyukt: 'अभियुक्त',
  abhiyojan: 'अभियोजन',
  prathmik: 'प्राथमिक',
  pratham: 'प्रथम',
  pramukh: 'प्रमुख',
  shreni: 'श्रेणी',
  nyayik: 'न्यायिक',
  magistrate: 'मजिस्ट्रेट',
  jila: 'जिला',
  zila: 'जिला',
  satra: 'सत्र',
  apar: 'अपर',
  mukhya: 'मुख्य',
  vyavahar: 'व्यवहार',
  civil: 'सिविल',
  dastavez: 'दस्तावेज़',
  dastawej: 'दस्तावेज़',
  sakshya: 'साक्ष्य',
  sakshi: 'साक्षी',
  gawah: 'गवाह',
  bayan: 'बयान',
  kathan: 'कथन',
  adesh: 'आदेश',
  aadesh: 'आदेश',
  nirnay: 'निर्णय',
  faisla: 'फैसला',
  shasan: 'शासन',
  sarkar: 'सरकार',
  rajya: 'राज्य',
  thana: 'थाना',
  police: 'पुलिस',
  shriman: 'श्रीमान',
  shrimati: 'श्रीमती',
  mahoday: 'महोदय',
  mahodaya: 'महोदया',
  seva: 'सेवा',
  mein: 'में',
  me: 'में',
  vishay: 'विषय',
  sandarbh: 'संदर्भ',
  nivedan: 'निवेदन',
  kripaya: 'कृपया',
  kripa: 'कृपा',
  dinank: 'दिनांक',
  kramank: 'क्रमांक',
  pata: 'पता',
  pita: 'पिता',
  patni: 'पत्नी',
  putra: 'पुत्र',
  putri: 'पुत्री',
  niwasi: 'निवासी',
  nivasi: 'निवासी',
  chamber: 'चैम्बर',
  parisar: 'परिसर',
  shapath: 'शपथ',
  shapathpatra: 'शपथपत्र',
  pramanit: 'प्रमाणित',
  prati: 'प्रति',
  pratilipi: 'प्रतिलिपि',
  atishighra: 'अतिशीघ्र',
  shighra: 'शीघ्र',
  aaj: 'आज',
  kal: 'कल',
  agli: 'अगली',
  pichhli: 'पिछली',
  upasthit: 'उपस्थित',
  anupasthit: 'अनुपस्थित',
  upasthiti: 'उपस्थिति',
  anupasthiti: 'अनुपस्थिति',
  chhoot: 'छूट',
  chhut: 'छूट',
  karan: 'कारण',
  aswasth: 'अस्वस्थ',
  bimar: 'बीमार',
  samay: 'समय',
  avasar: 'अवसर',
  virodh: 'विरोध',
  apatti: 'आपत्ति',
  aapatti: 'आपत्ति',
  prastut: 'प्रस्तुत',
  prastutikaran: 'प्रस्तुतिकरण',
  dakhil: 'दाखिल',
  swikar: 'स्वीकार',
  aswikar: 'अस्वीकार',
  nirast: 'निरस्त',
  kshatipurti: 'क्षतिपूर्ति',
  niyamanusar: 'नियमानुसार',
  banam: 'बनाम',
  uchcha: 'उच्च',
  sarvochcha: 'सर्वोच्च',
  madhya: 'मध्य',
  pradesh: 'प्रदेश',
  uttar: 'उत्तर',
  indore: 'इंदौर',
  bhopal: 'भोपाल',
  gwalior: 'ग्वालियर',
  jabalpur: 'जबलपुर',
  ujjain: 'उज्जैन',
  lucknow: 'लखनऊ',
  prayagraj: 'प्रयागराज',
  varanasi: 'वाराणसी',
  kanpur: 'कानपुर',
  agra: 'आगरा',
  meerut: 'मेरठ',
  noida: 'नोएडा',
  hai: 'है',
  hain: 'हैं',
  ka: 'का',
  ki: 'की',
  ke: 'के',
  ko: 'को',
  se: 'से',
  par: 'पर',
  aur: 'और',
  evam: 'एवं',
  tatha: 'तथा',
  dwara: 'द्वारा',
  hetu: 'हेतु',
  liye: 'लिए',
  nahi: 'नहीं',
  nahin: 'नहीं',
  kiya: 'किया',
  gaya: 'गया',
  jaye: 'जाए',
  jaaye: 'जाए',
  karne: 'करने',
  hona: 'होना',
  hone: 'होने',
  is: 'इस',
  us: 'उस',
  yeh: 'यह',
  yah: 'यह',
  wah: 'वह',
};

/**
 * Normalizes casual Hinglish input into ITRANS so @indic-transliteration/sanscript
 * produces natural modern Hindi Devanagari (handling conjuncts, long trailing vowels,
 * and Hindi schwa deletion).
 */
function normalizeHinglishToItrans(lower: string): string {
  let s = lower;

  // Common Hinglish digraphs -> ITRANS
  s = s.replace(/ksh/g, 'x');
  s = s.replace(/gya/g, 'GYa');
  s = s.replace(/chh/g, 'Ch');
  s = s.replace(/ee/g, 'I');
  s = s.replace(/ii/g, 'I');
  s = s.replace(/oo/g, 'U');
  s = s.replace(/uu/g, 'U');
  s = s.replace(/aa/g, 'A');
  s = s.replace(/f/g, 'ph');
  s = s.replace(/w/g, 'v');
  s = s.replace(/q/g, 'k');

  // Medial nasal 'n' before non-nasal consonants -> anusvara 'M'
  s = s.replace(/(?<=[aeiouAIU])n(?=[kgcjtdpbshvz])/g, 'M');

  // Word-final 'i' on multisyllabic Hindi words is typically long 'ी' (I)
  // (e.g., pratipakshi -> प्रतिपक्षी, vidyarthi -> विद्यार्थी, kanooni -> कानूनी)
  if (s.length >= 4 && s.endsWith('i') && !s.endsWith('ai') && !s.endsWith('ti') && !s.endsWith('ni')) {
    s = `${s.slice(0, -1)}I`;
  }

  // Hindi schwa deletion: append 'a' to consonant-ending words so Sanscript
  // doesn't emit a Sanskrit trailing virama (्) on words like sthagan, mukadma, paksh.
  if (/[bcdfghjklmnpqrstvxyz]$/.test(s) && !s.endsWith('M')) {
    s = `${s}a`;
  }

  return s;
}

/**
 * Transliterates a single Latin word into Devanagari.
 */
export function transliterateWord(rawWord: string): string {
  if (!rawWord || !/^[a-zA-Z]+$/.test(rawWord)) {
    return rawWord;
  }

  const lower = rawWord.toLowerCase();
  if (LEGAL_DICTIONARY[lower]) {
    return LEGAL_DICTIONARY[lower];
  }

  const itrans = normalizeHinglishToItrans(lower);
  const devanagari = Sanscript.t(itrans, 'itrans', 'devanagari');

  // Strip stray trailing virama if any edge case produced one
  return devanagari.endsWith('्') ? devanagari.slice(0, -1) : devanagari;
}

/**
 * Transliterates all Latin words in a text string into Devanagari,
 * preserving numbers, punctuation, whitespace, and existing Devanagari text.
 */
export function transliterateText(input: string): string {
  return input.replace(/[a-zA-Z]+/g, (word) => transliterateWord(word));
}
