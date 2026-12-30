import { daysBetween, isoDate } from '@/common/utils/isoDate';
import { parseUserAgent } from '@/common/utils/userAgent';
import { isUuid } from '@/common/utils/uuid';
import { EVENT_TEXTS, FIELD_TEXTS } from './eventTexts';
import {
  capitalize,
  formatDateTime,
  formatDuration,
  formatLongDay,
  formatNetwork,
  formatNumber,
} from './format';

/*
 * Turns the stored types and JSON details of the activity and security logs
 * into readable text. Whatever has no text of its own still shows, under its
 * stored name, so a newer server never hides anything.
 */

export const eventLabel = (type: string) => EVENT_TEXTS[type] ?? type;

/** `secondFactor` and `second_factor` become `Second factor`. */
export function humanizeKey(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .toLowerCase();
  return capitalize(words);
}

const fieldLabel = (key: string) =>
  FIELD_TEXTS[key] ??
  humanizeKey(key).replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export function isIsoDateTime(value: string): boolean {
  return ISO_DATE_TIME.test(value) && !Number.isNaN(Date.parse(value));
}

/** Browser and system, or the raw string when neither is known. */
export function deviceName(userAgent: string): string {
  const { browser, os } = parseUserAgent(userAgent);
  return browser && os ? `${browser} on ${os}` : browser || os || userAgent;
}

/** A detail of a log entry, ready to be shown as a label and its value. */
export interface LogField {
  key: string;
  label: string;
  value: string;
  /** The raw value, where `value` shortens it. */
  title?: string;
  /** Ids are set apart, so they can be told from text and copied whole. */
  isId: boolean;
}

type FieldValue = Omit<LogField, 'key' | 'label'>;

/** Stands for a detail stored without a value. */
const NO_VALUE = '—';

const text = (value: string, title?: string): FieldValue => ({
  value,
  title,
  isId: false,
});

/** Fields that hold one of a few stored values, such as `wrong_password`. */
const HOLDS_NAME = new Set([
  'reason',
  'method',
  'factor',
  'secondFactor',
  'via',
  'status',
  'notice',
  'action',
  'type',
  'category',
  'browser',
  'device',
]);
/** Fields that tell what they are without their name, where space is short. */
const SPEAKS_FOR_ITSELF = new Set([
  ...HOLDS_NAME,
  'platform',
  'network',
  'title',
  'itemTitle',
  'name',
  'userAgent',
]);
const HOLDS_ROLE = new Set(['previousRole', 'newRole', 'role']);

const PLATFORM_TEXTS: Readonly<Record<string, string>> = {
  web: 'Browser',
  ios: 'iOS app',
  android: 'Android app',
};

function formatValue(key: string, value: unknown): FieldValue {
  if (value === null || value === undefined) return text(NO_VALUE);
  if (typeof value === 'boolean') return text(value ? 'Yes' : 'No');
  if (typeof value === 'number') {
    return text(
      key === 'lockedForSecs'
        ? formatDuration(value * 1000)
        : formatNumber(value, 2),
    );
  }
  if (typeof value === 'string') {
    if (key === 'userAgent') return text(deviceName(value), value);
    if (key === 'network') return text(formatNetwork(value));
    if (key === 'platform') return text(PLATFORM_TEXTS[value] ?? value);
    if (isIsoDateTime(value)) return text(formatDateTime(value), value);
    // Members are stored as users.
    if (HOLDS_ROLE.has(key)) {
      return text(value === 'user' ? 'Member' : humanizeKey(value));
    }
    if (HOLDS_NAME.has(key)) return text(humanizeKey(value));
    return { value, isId: isUuid(value) };
  }
  if (Array.isArray(value)) {
    if (value.some((item) => typeof item === 'object' && item !== null)) {
      return text(`${value.length} entries`, JSON.stringify(value));
    }
    const items = value.map((item) => formatValue(key, item));
    return {
      value: items.map((item) => item.value).join(', ') || NO_VALUE,
      isId: items.length > 0 && items.every(({ isId }) => isId),
    };
  }
  const nested = Object.entries(value as Record<string, unknown>).map(
    ([nestedKey, nestedValue]) =>
      `${fieldLabel(nestedKey)}: ${formatValue(nestedKey, nestedValue).value}`,
  );
  return text(nested.join(', ') || NO_VALUE);
}

/** Said better by the user agent beside them. */
const SAID_BY_USER_AGENT = new Set(['browser', 'device']);

export function logFields(details: Record<string, unknown> | null): LogField[] {
  const entries = Object.entries(details ?? {});
  const hasUserAgent = entries.some(([key]) => key === 'userAgent');
  return entries
    .filter(([key]) => !(hasUserAgent && SAID_BY_USER_AGENT.has(key)))
    .map(([key, value]) => ({
      key,
      label: fieldLabel(key),
      ...formatValue(key, value),
    }));
}

/**
 * What a single line has room for: no ids and nothing left empty, and first
 * what needs no name, such as why a sign-in failed.
 */
export function logSummary(fields: readonly LogField[]): string[] {
  const told = new Map(
    fields
      .filter(({ isId, value }) => !isId && value !== NO_VALUE)
      .map((field) => [field.key, field]),
  );
  const take = (key: string) => {
    const value = told.get(key)?.value;
    told.delete(key);
    return value;
  };

  // The user agent names the browser, but of an app only its system.
  if (told.has('platform') && told.has('userAgent')) {
    const isWeb = told.get('platform')?.value === PLATFORM_TEXTS.web;
    take(isWeb ? 'platform' : 'userAgent');
  }
  const roleChange =
    told.has('previousRole') && told.has('newRole')
      ? [`${take('previousRole')} to ${take('newRole')}`]
      : [];

  const lock = told.has('lockedForSecs')
    ? [`Locked for ${take('lockedForSecs')}`]
    : [];

  const rest = [...told.values()];
  const speaks = ({ key }: LogField) => SPEAKS_FOR_ITSELF.has(key);
  return [
    ...roleChange,
    ...lock,
    ...rest.filter(speaks).map(({ value }) => value),
    ...rest
      .filter((field) => !speaks(field))
      .map(({ label, value }) => `${label}: ${value}`),
  ];
}

export interface LogDay<T> {
  /** The local calendar day, as `YYYY-MM-DD`. */
  key: string;
  date: Date;
  entries: T[];
}

/** Splits entries, in time order either way, into the local days they happened on. */
export function groupByDay<T>(
  entries: readonly T[],
  dateOf: (entry: T) => string,
): LogDay<T>[] {
  const days: LogDay<T>[] = [];
  for (const entry of entries) {
    const date = new Date(dateOf(entry));
    const key = isoDate(date);
    const last = days.at(-1);
    if (last?.key === key) last.entries.push(entry);
    else days.push({ key, date, entries: [entry] });
  }
  return days;
}

/** "Today", "Yesterday", or the full date for anything older. */
export function dayLabel(date: Date, now: Date): string {
  const ago = daysBetween(date, now);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  return formatLongDay(date);
}
