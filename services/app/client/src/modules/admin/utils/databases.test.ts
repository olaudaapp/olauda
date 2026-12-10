import { describe, expect, it } from 'vitest';
import { backupStateOf, formatByteChange, formatQueryTime } from './databases';

const NOW = new Date('2026-12-10T08:00:00Z');
const backup = (completedAt: string) => ({
  name: 'olauda.dump',
  sizeBytes: 1024,
  completedAt,
});

describe('backupStateOf', () => {
  it('is missing without a backup', () => {
    expect(backupStateOf([], NOW)).toBe('missing');
  });

  it('is fine within a day and an hour of the newest backup', () => {
    expect(backupStateOf([backup('2026-12-09T07:30:00Z')], NOW)).toBe('ok');
  });

  it('is overdue after that', () => {
    expect(backupStateOf([backup('2026-12-09T06:30:00Z')], NOW)).toBe(
      'overdue',
    );
  });
});

describe('formatByteChange', () => {
  it('signs growth and shrinkage', () => {
    expect(formatByteChange(1536 * 1024, 'en')).toBe('+1.5 MB');
    expect(formatByteChange(-2048, 'en')).toBe('−2 kB');
  });

  it('leaves no change unsigned', () => {
    expect(formatByteChange(0, 'en')).toBe('0 byte');
  });
});

describe('formatQueryTime', () => {
  it('shows fast queries in milliseconds', () => {
    expect(formatQueryTime(0.123, 'en')).toBe('0.12 ms');
    expect(formatQueryTime(42.4, 'en')).toBe('42 ms');
  });

  it('shows slow queries in seconds', () => {
    expect(formatQueryTime(2345, 'en')).toBe('2.3 sec');
  });
});
