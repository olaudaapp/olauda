import { describe, expect, it } from 'vitest';
import { isNearCapacity, serverLoadShare } from './capacity';

const metrics = (cpuCores: number, values: (number | null)[]) => ({
  start: 0,
  end: values.length,
  cpuCores,
  cpu: values.map((value, timestamp) => ({ timestamp, value })),
  networkIn: [],
  networkOut: [],
  memory: [],
  memoryTotalBytes: null,
});

describe('serverLoadShare', () => {
  it('scales the average by the cores at full load', () => {
    expect(serverLoadShare(metrics(2, [40, 60]))).toBe(0.25);
  });

  it('leaves gaps out of the average', () => {
    expect(serverLoadShare(metrics(1, [30, null, 50]))).toBe(0.4);
  });

  it('caps at the whole capacity', () => {
    expect(serverLoadShare(metrics(1, [130]))).toBe(1);
  });

  it('is null without measurements', () => {
    expect(serverLoadShare(metrics(2, [null]))).toBeNull();
    expect(serverLoadShare(metrics(2, []))).toBeNull();
  });
});

describe('isNearCapacity', () => {
  it('starts at the danger share', () => {
    expect(isNearCapacity(0.89)).toBe(false);
    expect(isNearCapacity(0.9)).toBe(true);
  });
});
