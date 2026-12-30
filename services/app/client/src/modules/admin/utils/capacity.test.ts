import { describe, expect, it } from 'vitest';
import type { ServerMetrics } from '@/modules/admin/types';
import { cpuShare, diskShare, isNearCapacity, memoryShare } from './capacity';

const MINUTE = 60;
/** One value per minute, the last one at the end of the window. */
const series = (values: (number | null)[]) =>
  values.map((value, index) => ({ timestamp: index * MINUTE, value }));

const metrics = (change: Partial<ServerMetrics>): ServerMetrics => ({
  start: 0,
  end: 9 * MINUTE,
  memory: [],
  ...change,
});
const withCpu = (values: (number | null)[]) =>
  metrics({
    load: { cores: 4, cpu: series(values), networkIn: [], networkOut: [] },
  });

describe('cpuShare', () => {
  it('tells how it is now, not how the hour was', () => {
    expect(cpuShare(withCpu([5, 5, 5, 5, 90, 90, 90, 90, 90, 90]))).toBe(0.9);
  });

  it('is unknown once nothing is measured any more, or Hetzner failed', () => {
    expect(
      cpuShare(withCpu([50, 50, 50, 50, null, null, null, null, null, null])),
    ).toBeNull();
    expect(cpuShare(metrics({ loadError: 'HETZNER_UNREACHABLE' }))).toBeNull();
  });
});

describe('memoryShare', () => {
  it('is a share of the memory the server has', () => {
    const memory = series(Array.from({ length: 10 }, () => 300));
    expect(memoryShare(metrics({ memory, memoryTotalBytes: 1000 }))).toBe(0.3);
    expect(memoryShare(metrics({ memory }))).toBeNull();
  });
});

describe('diskShare', () => {
  it('is null where the disk cannot be read', () => {
    expect(
      diskShare(metrics({ disk: { usedBytes: 30, totalBytes: 40 } })),
    ).toBe(0.75);
    expect(diskShare(metrics({}))).toBeNull();
  });
});

describe('isNearCapacity', () => {
  it('starts at the danger share', () => {
    expect(isNearCapacity(0.89)).toBe(false);
    expect(isNearCapacity(0.9)).toBe(true);
  });
});
