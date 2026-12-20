import { describe, expect, it } from 'vitest';
import {
  compareAppVersions,
  formatAppVersion,
  minimumVersionProblem,
  parseAppVersion,
  raisesMinimum,
} from '@/modules/admin/utils/appVersions';

function version(raw: string) {
  const parsed = parseAppVersion(raw);
  if (!parsed) throw new Error(`${raw} is no version`);
  return parsed;
}

describe('parseAppVersion', () => {
  it('reads three whole numbers', () => {
    expect(parseAppVersion(' 2026.1201.3 ')).toEqual({
      year: 2026,
      monthDay: 1201,
      build: 3,
    });
  });

  it('refuses anything else', () => {
    for (const raw of [
      '',
      '2026.1201',
      '2026.1201.0.1',
      '2026.12a1.0',
      'v2026.1201.0',
      '2026.-1.0',
    ]) {
      expect(parseAppVersion(raw)).toBeNull();
    }
  });
});

describe('compareAppVersions', () => {
  it('compares by number, not text', () => {
    expect(
      compareAppVersions(version('2026.930.0'), version('2026.1001.0')),
    ).toBeLessThan(0);
    expect(
      compareAppVersions(version('2026.1001.10'), version('2026.1001.9')),
    ).toBeGreaterThan(0);
    expect(
      compareAppVersions(version('2026.101.0'), version('2026.0101.0')),
    ).toBe(0);
  });
});

describe('minimumVersionProblem', () => {
  const newest = '2026.1219.1';

  it('accepts nothing, which serves every version', () => {
    expect(minimumVersionProblem('  ', newest)).toBeNull();
  });

  it('accepts a version up to the newest built', () => {
    expect(minimumVersionProblem('2026.1201.0', newest)).toBeNull();
    expect(minimumVersionProblem('2026.1219.1', newest)).toBeNull();
  });

  it('refuses a version that names no day', () => {
    expect(minimumVersionProblem('2026.1301.0', newest)).toBe('malformed');
    expect(minimumVersionProblem('2026.230.0', newest)).toBe('malformed');
    expect(minimumVersionProblem('1.2.3', newest)).toBe('malformed');
  });

  it('refuses a version newer than every app built', () => {
    expect(minimumVersionProblem('2026.1219.2', newest)).toBe('not_built');
    expect(minimumVersionProblem('2027.101.0', null)).toBeNull();
  });
});

describe('raisesMinimum', () => {
  it('is true for a first minimum or a newer one', () => {
    expect(raisesMinimum(null, '2026.1201.0')).toBe(true);
    expect(raisesMinimum('2026.1101.0', '2026.1201.0')).toBe(true);
  });

  it('is false for clearing, keeping or lowering it', () => {
    expect(raisesMinimum('2026.1201.0', null)).toBe(false);
    expect(raisesMinimum('2026.1201.0', '2026.1201.0')).toBe(false);
    expect(raisesMinimum('2026.1201.0', '2026.1101.0')).toBe(false);
  });
});

describe('formatAppVersion', () => {
  it('writes the canonical form the API stores', () => {
    expect(formatAppVersion(version('2026.0101.00'))).toBe('2026.101.0');
  });
});
