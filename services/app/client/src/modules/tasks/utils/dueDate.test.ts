import { describe, expect, it } from 'vitest';
import { formatDueDate, isDueByEndOfToday } from './dueDate';

// Berlin is UTC+2 in October, so these instants straddle its midnight.
describe('isDueByEndOfToday', () => {
  const berlin = 'Europe/Berlin';
  const now = new Date('2026-10-08T21:30:00Z'); // Berlin: 8 Oct, 23:30

  it('counts a task due earlier the same Berlin day as due today', () => {
    expect(
      isDueByEndOfToday({ dueDate: '2026-10-08T21:00:00Z' }, berlin, now),
    ).toBe(true);
  });

  it('does not count a task due after Berlin midnight as due today', () => {
    expect(
      isDueByEndOfToday({ dueDate: '2026-10-08T22:30:00Z' }, berlin, now),
    ).toBe(false);
  });

  it('keeps tasks from earlier Berlin days due', () => {
    expect(
      isDueByEndOfToday(
        { dueDate: '2026-10-07T10:00:00Z' },
        berlin,
        new Date('2026-10-08T22:30:00Z'),
      ),
    ).toBe(true);
  });

  it('ends the day at midnight in the group’s time zone', () => {
    // Lisbon is UTC+1 in October: still 8 Oct, 23:30 there.
    expect(
      isDueByEndOfToday(
        { dueDate: '2026-10-08T22:30:00Z' },
        'Europe/Lisbon',
        new Date('2026-10-08T22:00:00Z'),
      ),
    ).toBe(true);
  });
});

describe('formatDueDate', () => {
  // Berlin: Monday, 12 October 2026, 00:30; New York: still Sunday evening.
  const dueDate = new Date('2026-10-11T22:30:00Z');
  const now = new Date('2026-10-08T12:00:00Z');

  it('names the day in the group’s time zone', () => {
    expect(formatDueDate(dueDate, 'en', 'long', 'Europe/Berlin', now)).toBe(
      'Monday, October 12',
    );
    expect(formatDueDate(dueDate, 'en', 'long', 'America/New_York', now)).toBe(
      'Sunday, October 11',
    );
  });

  it('keeps German abbreviations and English names separate for the same zone', () => {
    expect(formatDueDate(dueDate, 'de-DE', 'short', 'Europe/Berlin', now)).toBe(
      'Mo. 12. Okt.',
    );
    expect(formatDueDate(dueDate, 'en', 'short', 'Europe/Berlin', now)).toBe(
      'Mon, Oct 12',
    );
  });

  it('names distant dates in the group’s time zone too', () => {
    const distantNow = new Date('2025-01-01T12:00:00Z');
    expect(
      formatDueDate(dueDate, 'en', 'long', 'Europe/Berlin', distantNow),
    ).toBe('10/12/2026');
  });
});
