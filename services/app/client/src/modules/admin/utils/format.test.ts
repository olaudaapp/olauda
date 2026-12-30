import { describe, expect, it } from 'vitest';
import {
  formatAgo,
  formatByteChange,
  formatByteRate,
  formatByteSize,
  formatDuration,
  formatNetwork,
  formatShare,
  plural,
} from './format';

describe('formatShare', () => {
  it('has a decimal only where it is small', () => {
    expect(formatShare(0.0532)).toBe('5.3%');
    expect(formatShare(0.374)).toBe('37%');
    expect(formatShare(0)).toBe('0%');
  });
});

describe('plural', () => {
  it('counts one and several apart', () => {
    expect(plural(1, 'report')).toBe('1 report');
    expect(plural(0, 'report')).toBe('0 reports');
    expect(plural(1200, 'entry', 'entries')).toBe('1,200 entries');
  });
});

describe('formatAgo', () => {
  const now = new Date('2026-12-30T12:00:00Z');

  it('rounds down to the largest unit that fits', () => {
    expect(formatAgo('2026-12-30T11:59:30Z', now)).toBe('just now');
    expect(formatAgo('2026-12-30T10:10:00Z', now)).toBe('1 hour ago');
    expect(formatAgo('2026-12-28T13:00:00Z', now)).toBe('1 day ago');
    expect(formatAgo('2026-10-01T12:00:00Z', now)).toBe('3 months ago');
  });

  it('looks ahead as well', () => {
    expect(formatAgo('2027-01-02T12:00:00Z', now)).toBe('in 3 days');
  });
});

describe('formatNetwork', () => {
  it('calls a single address by itself and keeps wider networks', () => {
    expect(formatNetwork('80.152.33.21/32')).toBe('80.152.33.21');
    expect(formatNetwork('2001:db8::1/128')).toBe('2001:db8::1');
    expect(formatNetwork('102.89.34.0/24')).toBe('102.89.34.0/24');
    expect(formatNetwork('2001:db8::/32')).toBe('2001:db8::/32');
  });
});

describe('formatByteRate', () => {
  it('picks the largest unit that keeps the number at or above one', () => {
    expect(formatByteRate(512)).toBe('512 B/s');
    expect(formatByteRate(1_500)).toBe('1.5 kB/s');
    expect(formatByteRate(23_400_000)).toBe('23 MB/s');
  });

  it('moves up a unit when rounding would otherwise show 1,000 of the smaller one', () => {
    expect(formatByteRate(999_700)).toBe('1 MB/s');
    expect(formatByteRate(999.7)).toBe('1 kB/s');
  });

  it('stops at terabytes however large the rate', () => {
    expect(formatByteRate(4e15)).toBe('4,000 TB/s');
  });
});

describe('formatByteSize', () => {
  it('counts in binary steps, so 16 GiB of memory reads 16 GB', () => {
    expect(formatByteSize(16 * 1024 ** 3)).toBe('16 GB');
    expect(formatByteSize(6_512_068 * 1024)).toBe('6.2 GB');
    expect(formatByteSize(512)).toBe('512 B');
  });
});

describe('formatByteChange', () => {
  it('signs growth and shrinkage, but not no change', () => {
    expect(formatByteChange(1536 * 1024)).toBe('+1.5 MB');
    expect(formatByteChange(-2048)).toBe('−2 kB');
    expect(formatByteChange(0)).toBe('0 B');
  });
});

describe('formatDuration', () => {
  it('goes from milliseconds to hours', () => {
    expect(formatDuration(0.123)).toBe('0.12 ms');
    expect(formatDuration(42.4)).toBe('42 ms');
    expect(formatDuration(2345)).toBe('2.3 s');
    expect(formatDuration(150_000)).toBe('2.5 min');
    expect(formatDuration(9_000_000)).toBe('2.5 h');
  });
});
