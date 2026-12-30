import { addDays, parseIsoDate } from '@/common/utils/isoDate';
import type { EventLogEntry, EventSource } from '@/modules/admin/types';
import { groupByDay } from './logFormat';

export const EVENT_SOURCES = [
  'security',
  'activity',
] as const satisfies readonly EventSource[];

/**
 * The parts before the first colon of the stored types. Entries of one missing
 * here still show unfiltered.
 */
export const EVENT_CATEGORIES: readonly { id: string; label: string }[] = [
  { id: 'admin', label: 'Superadmins' },
  { id: 'auth', label: 'Sign-in' },
  { id: 'account', label: 'Accounts' },
  { id: 'mfa', label: 'Two-factor' },
  { id: 'passkey', label: 'Passkeys' },
  { id: 'agent', label: 'AI assistants' },
  { id: 'group', label: 'Memberships and invites' },
  { id: 'group-admin', label: 'Group settings' },
  { id: 'item', label: 'Tasks' },
  { id: 'note', label: 'Notes' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'profile', label: 'Profiles' },
  { id: 'page', label: 'App opens' },
];

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: string): boolean {
  return DATE_KEY.test(value) && !Number.isNaN(Date.parse(value));
}

/**
 * The instant a local calendar day (`YYYY-MM-DD`) begins, `offsetDays` later,
 * so a range of whole days can be sent as instants: up to the start of the day
 * after its last.
 */
export function localDayStart(dateKey: string, offsetDays = 0): string {
  return addDays(parseIsoDate(dateKey), offsetDays).toISOString();
}

/** A row of the log as it is laid out: a day's heading or one of its entries. */
export type EventLogRow =
  | { kind: 'day'; key: string; dateKey: string; date: Date }
  | { kind: 'entry'; key: string; entry: EventLogEntry };

/** Lays the entries out under a heading for each local day they fall on. */
export function eventLogRows(entries: readonly EventLogEntry[]): EventLogRow[] {
  return groupByDay(entries, (entry) => entry.createdAt).flatMap((day) => [
    {
      kind: 'day',
      key: `day-${day.key}`,
      dateKey: day.key,
      date: day.date,
    } as const,
    ...day.entries.map((entry): EventLogRow => ({
      kind: 'entry',
      key: entry.id,
      entry,
    })),
  ]);
}
