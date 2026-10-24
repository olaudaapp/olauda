import { describe, expect, it } from 'vitest';
import { readTarget, targetRoute } from './notificationTargets';

const GROUP_ID = '5f0c2f6e-4b1a-4c8e-9d3f-2a7b6c1d0e9f';

describe('readTarget', () => {
  it('reads what the API names', () => {
    expect(readTarget({ kind: 'announcement', groupId: GROUP_ID })).toEqual({
      kind: 'announcement',
      groupId: GROUP_ID,
    });
    expect(
      readTarget({
        kind: 'scheduleChange',
        groupId: GROUP_ID,
        date: '2026-10-27',
      }),
    ).toEqual({
      kind: 'scheduleChange',
      groupId: GROUP_ID,
      date: '2026-10-27',
    });
  });

  it('drops what it adds besides', () => {
    expect(
      readTarget({ kind: 'announcement', groupId: GROUP_ID, path: '/admin' }),
    ).toEqual({ kind: 'announcement', groupId: GROUP_ID });
  });

  it('refuses anything else', () => {
    expect(readTarget(null)).toBeNull();
    expect(readTarget('announcement')).toBeNull();
    expect(
      readTarget({ kind: 'announcement', groupId: '../admin' }),
    ).toBeNull();
    expect(
      readTarget({ kind: 'scheduleChange', groupId: GROUP_ID }),
    ).toBeNull();
    expect(
      readTarget({
        kind: 'scheduleChange',
        groupId: GROUP_ID,
        date: 'tomorrow',
      }),
    ).toBeNull();
    expect(readTarget({ kind: 'task', groupId: GROUP_ID })).toBeNull();
  });
});

describe('targetRoute', () => {
  it('opens the group for an announcement', () => {
    expect(targetRoute({ kind: 'announcement', groupId: GROUP_ID })).toEqual({
      name: 'group-dashboard',
      params: { groupId: GROUP_ID },
    });
  });

  it('opens the schedule on the day of the change', () => {
    expect(
      targetRoute({
        kind: 'scheduleChange',
        groupId: GROUP_ID,
        date: '2026-10-29',
      }),
    ).toEqual({
      name: 'group-schedule',
      params: { groupId: GROUP_ID },
      query: { date: '2026-10-29' },
    });
  });
});
