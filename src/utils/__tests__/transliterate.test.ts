import { describe, expect, it } from 'vitest';
import { transliterateText } from '../transliterate';

describe('transliterateText (MP/UP District Court Hindi)', () => {
  const cases: Array<[string, string]> = [
    ['prarthana patra', 'प्रार्थना पत्र'],
    ['jila satra nyayalaya', 'जिला सत्र न्यायालय'],
    ['shriman', 'श्रीमान'],
    ['mukadma', 'मुकदमा'],
    ['pratipakshi', 'प्रतिपक्षी'],
    ['vakalatnama', 'वकालतनामा'],
    ['haziri maafi', 'हाजिरी माफी'],
    ['sthagan', 'स्थगन'],
  ];

  for (const [input, expected] of cases) {
    it(`transliterates "${input}" -> "${expected}"`, () => {
      expect(transliterateText(input)).toBe(expected);
    });
  }
});
