import { describe, expect, it } from 'vitest';
import {
  dayLabel,
  eventLabel,
  groupByDay,
  humanizeKey,
  isIsoDateTime,
  logFields,
  logSummary,
} from './logFormat';

describe('groupByDay', () => {
  it('keeps entries in order and starts a group for each new day', () => {
    const at = (day: number, hour: number) =>
      new Date(2026, 9, day, hour).toISOString();
    const entries = [at(10, 18), at(10, 8), at(9, 23), at(7, 12)];

    const days = groupByDay(entries, (entry) => entry);

    expect(days.map((day) => day.key)).toEqual([
      '2026-10-10',
      '2026-10-09',
      '2026-10-07',
    ]);
    expect(days[0]?.entries).toEqual([at(10, 18), at(10, 8)]);
  });

  it('returns no groups for no entries', () => {
    expect(groupByDay([], (entry: string) => entry)).toEqual([]);
  });
});

describe('eventLabel', () => {
  it('shows a type without a text by its stored name', () => {
    expect(eventLabel('auth:sign_in')).toBe('Sign-in');
    expect(eventLabel('auth:brand_new')).toBe('auth:brand_new');
  });
});

describe('humanizeKey', () => {
  it('splits camel and snake case into a sentence', () => {
    expect(humanizeKey('secondFactor')).toBe('Second factor');
    expect(humanizeKey('expires_at')).toBe('Expires at');
  });
});

describe('isIsoDateTime', () => {
  it('accepts timestamps only', () => {
    expect(isIsoDateTime('2026-10-10T08:12:16.572Z')).toBe(true);
    expect(isIsoDateTime('2026-10-10')).toBe(false);
    expect(isIsoDateTime('wrong_password')).toBe(false);
  });
});

describe('logFields', () => {
  const shown = (details: Record<string, unknown>) =>
    logFields(details).map(({ label, value }) => `${label}: ${value}`);

  it('puts stored names into words and leaves free text alone', () => {
    expect(shown({ reason: 'wrong_password', name: 'my_phone' })).toEqual([
      'Reason: Wrong password',
      'Name: my_phone',
    ]);
  });

  it('calls the user role what members are called', () => {
    expect(shown({ previousRole: 'user', newRole: 'moderator' })).toEqual([
      'Previous Role: Member',
      'New Role: Moderator',
    ]);
  });

  it('names a device once, by its user agent', () => {
    const userAgent =
      'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36';
    expect(
      shown({
        browser: 'chrome',
        device: 'desktop',
        platform: 'web',
        userAgent,
      }),
    ).toEqual(['Platform: Browser', 'Device: Google Chrome on Windows']);
  });

  it('marks ids, which are copied rather than read', () => {
    const id = '1d9d7696-0617-4250-83b5-ce71a8464322';
    expect(logFields({ itemId: id, reportIds: [id, id] })).toMatchObject([
      { label: 'Task', isId: true },
      { label: 'Reports', isId: true, value: `${id}, ${id}` },
    ]);
  });

  it('spells out nested changes', () => {
    expect(shown({ permissions: { inviteRole: 'admin' } })).toEqual([
      'Permissions: Invite Role: admin',
    ]);
  });
});

describe('logSummary', () => {
  const summary = (details: Record<string, unknown>) =>
    logSummary(logFields(details));

  it('names only what does not speak for itself, and that last', () => {
    expect(
      summary({ consecutiveMisses: 10, reason: 'wrong_password' }),
    ).toEqual(['Wrong password', 'Consecutive Misses: 10']);
    expect(summary({ consecutiveMisses: 10, lockedForSecs: 43_200 })).toEqual([
      'Locked for 12 h',
      'Consecutive Misses: 10',
    ]);
  });

  it('names a browser, but of an app only that it was one', () => {
    const chrome =
      'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36';
    expect(summary({ platform: 'web', userAgent: chrome })).toEqual([
      'Google Chrome on Windows',
    ]);
    const phone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15';
    expect(summary({ platform: 'ios', userAgent: phone })).toEqual(['iOS app']);
  });

  it('tells a role change as one', () => {
    expect(summary({ newRole: 'moderator', previousRole: 'user' })).toEqual([
      'Member to Moderator',
    ]);
    expect(summary({ newRole: 'admin' })).toEqual(['New Role: Admin']);
  });

  it('leaves out ids and what is empty', () => {
    expect(
      summary({
        expiresAt: null,
        network: '203.0.113.7/32',
        sessionId: '1d9d7696-0617-4250-83b5-ce71a8464322',
      }),
    ).toEqual(['203.0.113.7']);
  });
});

describe('dayLabel', () => {
  it('names the last two days and dates the rest', () => {
    const now = new Date(2026, 11, 30, 9);
    expect(dayLabel(new Date(2026, 11, 30), now)).toBe('Today');
    expect(dayLabel(new Date(2026, 11, 29), now)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 11, 28), now)).toMatch(/28 December 2026$/);
  });
});
