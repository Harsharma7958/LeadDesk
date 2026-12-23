import { describe, it, expect } from 'vitest';
import { csvCell, csvRow } from '../src/services/csv.js';
import { yesterdayRangeIST } from '../src/utils/time.js';
import { createSessionToken, verifySessionToken } from '../src/utils/session.js';

describe('csv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvRow(['x', 'y\nz'])).toBe('x,"y\nz"\r\n');
  });
  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('@cmd')).toBe("'@cmd");
  });
});

describe('yesterdayRangeIST', () => {
  it('uses the Indian calendar day, not UTC', () => {
    // 20:00 UTC on 23 Dec is already 01:30 on 24 Dec in India, so "yesterday" is 23 Dec IST.
    const r = yesterdayRangeIST(new Date('2026-12-23T20:00:00Z'));
    expect(r.date).toBe('2026-12-23');
    expect(r.start.toISOString()).toBe('2026-12-22T18:30:00.000Z');
    expect(r.end.toISOString()).toBe('2026-12-23T18:30:00.000Z');
  });
});

describe('session token', () => {
  it('accepts a fresh token, rejects tampered, expired and garbage tokens', () => {
    const token = createSessionToken(1000);
    expect(verifySessionToken(token, 2000)).toBeTruthy();
    expect(verifySessionToken(token, 1000 + 9 * 3600 * 1000)).toBeNull(); // expired
    const [payload] = token.split('.');
    expect(verifySessionToken(`${payload}.badsignature`, 2000)).toBeNull();
    expect(verifySessionToken('garbage', 2000)).toBeNull();
    expect(verifySessionToken(undefined, 2000)).toBeNull();
  });
});
