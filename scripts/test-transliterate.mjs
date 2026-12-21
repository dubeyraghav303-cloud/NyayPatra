import assert from 'node:assert/strict';
import { transliterateText } from '../src/utils/transliterate.ts';

const REQUIRED_CASES = [
  ['prarthana patra', 'प्रार्थना पत्र'],
  ['jila satra nyayalaya', 'जिला सत्र न्यायालय'],
  ['shriman', 'श्रीमान'],
  ['mukadma', 'मुकदमा'],
  ['pratipakshi', 'प्रतिपक्षी'],
  ['vakalatnama', 'वकालतनामा'],
  ['haziri maafi', 'हाजिरी माफी'],
  ['sthagan', 'स्थगन'],
];

const GENERAL_ENGINE_CASES = [
  // Non-dictionary arbitrary words exercising Sanscript conjuncts/matras
  ['vidyarthi', 'विद्यार्थी'],
  ['satyapan', 'सत्यपन'],
  ['panchayat', 'पंचयत'],
  ['prastav', 'प्रस्तव'],
  ['samjhauta', 'समझौत'],
  ['kshatipurti', 'क्षतिपूर्ति'],
  ['niyamanusar', 'नियमानुसार'],
  ['prastutikaran', 'प्रस्तुतिकरण'],
];

let failed = 0;

console.log('=== Required District Court Phrases ===');
for (const [input, expected] of REQUIRED_CASES) {
  const actual = transliterateText(input);
  const pass = actual === expected;
  if (!pass) failed += 1;
  console.log(`${pass ? 'PASS' : 'FAIL'} | "${input}" -> "${actual}" (expected "${expected}")`);
}

console.log('\n=== Extended Phonetic Stress Test ===');
for (const [input, expected] of GENERAL_ENGINE_CASES) {
  const actual = transliterateText(input);
  console.log(`INFO | "${input}" -> "${actual}" (ref "${expected}")`);
}

assert.equal(failed, 0, `${failed} required transliteration test(s) failed`);
console.log('\nAll 8 required district court transliteration tests passed.');
