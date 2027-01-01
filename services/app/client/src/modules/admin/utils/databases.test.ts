import { describe, expect, it } from 'vitest';
import { hasManyDeadRows } from './databases';

describe('hasManyDeadRows', () => {
  const table = (liveRows: number, deadRows: number) => ({
    name: 'tasks',
    totalBytes: 0,
    liveRows,
    deadRows,
  });

  it('flags dead rows beyond a fifth of the live ones', () => {
    expect(hasManyDeadRows(table(10_000, 2_500))).toBe(true);
    expect(hasManyDeadRows(table(10_000, 1_500))).toBe(false);
  });

  it('leaves small tables alone', () => {
    expect(hasManyDeadRows(table(100, 900))).toBe(false);
  });
});
