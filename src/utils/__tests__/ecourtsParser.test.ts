import { describe, expect, it } from 'vitest';
import {
  parseEcourtsImportInput,
  SAMPLE_ECOURTS_EXPORT,
} from '../ecourtsParser';

describe('ecourtsParser', () => {
  it('parses SAMPLE_ECOURTS_EXPORT without swapping court and stage columns', () => {
    const parsed = parseEcourtsImportInput(SAMPLE_ECOURTS_EXPORT);
    expect(parsed.length).toBeGreaterThanOrEqual(1);

    const first = parsed[0];
    expect(first.cnr).toBe('MPIN010048922025');
    expect(first.case_number).toBe('RCT/4892/2025');
    expect(first.petitioner_en).toContain('State of M.P.');
    expect(first.respondent_en).toContain('Deepak Malhotra');
    expect(first.case_stage).toBe('Framing of Charge');
    expect(first.court_name_en).toContain('JMFC, Indore');
    expect(first.act_section).toContain('BNS 318(4)');
    expect(first.next_hearing_date).toBe('2026-12-28');
  });

  it('handles RFC-4180 quoted CSV fields containing commas', () => {
    const csv = [
      'CNR,Case Number,Parties,Next Date,Stage,Court,Act',
      '"UPLK010012342026","CR/1234/2026","Ramesh Verma vs. Suresh Gupta","15-01-2027","Final Arguments","District & Sessions Court, Lucknow","BNS 103, 351"',
    ].join('\n');

    const parsed = parseEcourtsImportInput(csv);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].cnr).toBe('UPLK010012342026');
    expect(parsed[0].petitioner_en).toBe('Ramesh Verma');
    expect(parsed[0].respondent_en).toBe('Suresh Gupta');
    expect(parsed[0].case_stage).toBe('Final Arguments');
    expect(parsed[0].court_name_en).toBe('District & Sessions Court, Lucknow');
    expect(parsed[0].act_section).toBe('BNS 103, 351');
    expect(parsed[0].next_hearing_date).toBe('2027-01-15');
  });

  it('returns empty string for invalid calendar dates instead of defaulting to today', () => {
    const raw =
      'MPIN010099992026|RCT/9999/2026|A vs. B|31-02-2026|Arguments|JMFC Indore|BNS 115';
    const parsed = parseEcourtsImportInput(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].next_hearing_date).toBe('');
  });

  it('resolves MP and UP district court names from CNR prefixes', () => {
    const raw = ['MPIN010011112026', 'UPLK020022222026'].join('\n');
    const parsed = parseEcourtsImportInput(raw);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].court_name_en).toContain('Indore');
    expect(parsed[1].court_name_en).toContain('Lucknow');
  });
});
