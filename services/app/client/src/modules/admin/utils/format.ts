/*
 * How the superadmin pages write numbers and times: in English like all their
 * text, with the day before the month and a 24-hour clock.
 */
const LOCALE = 'en-GB';

const SECONDS = {
  minute: 60,
  hour: 60 * 60,
  day: 24 * 60 * 60,
  month: 30 * 24 * 60 * 60,
  year: 365 * 24 * 60 * 60,
} as const;

const numbers = new Map<number, Intl.NumberFormat>();
const date = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dateTime = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const dayTime = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const time = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
});
const longDay = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const relative = new Intl.RelativeTimeFormat(LOCALE);

export const formatNumber = (value: number, maximumFractionDigits = 0) => {
  let format = numbers.get(maximumFractionDigits);
  if (!format) {
    format = new Intl.NumberFormat(LOCALE, { maximumFractionDigits });
    numbers.set(maximumFractionDigits, format);
  }
  return format.format(value);
};

/** For a text that starts with what usually follows another one. */
export const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** “1 report”, “4 reports”. */
export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;

/** A share from 0 to 1 as a percentage, with a decimal only where it is small. */
export function formatShare(share: number) {
  const percent = share * 100;
  return `${formatNumber(percent, percent < 10 ? 1 : 0)}%`;
}

export const formatPercent = (percent: number) => formatShare(percent / 100);

export const formatDate = (at: string) => date.format(new Date(at));
export const formatDateTime = (at: string) => dateTime.format(new Date(at));
/** Without the year, for what is never old. */
export const formatDayTime = (at: string) => dayTime.format(new Date(at));
export const formatTime = (at: string) => time.format(new Date(at));
export const formatLongDay = (day: Date) => longDay.format(day);

/** A formatter for what an axis or a tooltip needs of a time. */
export const timeFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LOCALE, options);

/** “5 minutes ago”, “in 2 days”: how far a moment is from now, rounded down. */
export function formatAgo(at: string, now: Date): string {
  const seconds = (new Date(at).getTime() - now.getTime()) / 1000;
  const distance = Math.abs(seconds);
  const units = ['year', 'month', 'day', 'hour', 'minute'] as const;
  const unit = units.find((candidate) => distance >= SECONDS[candidate]);
  return unit
    ? relative.format(Math.trunc(seconds / SECONDS[unit]), unit)
    : 'just now';
}

/** A network in CIDR notation; one of a single address goes by the address. */
export const formatNetwork = (network: string) =>
  network.replace(network.includes(':') ? /\/128$/ : /\/32$/, '');

const BYTE_UNITS = ['B', 'kB', 'MB', 'GB', 'TB'] as const;

const fractionDigitsOf = (value: number) => (value < 10 ? 1 : 0);

/** The value as it will be shown, so a unit is chosen by what the reader sees. */
const shownValue = (value: number) => {
  const scale = 10 ** fractionDigitsOf(value);
  return Math.round(value * scale) / scale;
};

/** The amount in the largest unit that keeps the shown number below `step`. */
function formatBytes(amount: number, step: number) {
  let unit = 0;
  while (
    unit < BYTE_UNITS.length - 1 &&
    shownValue(amount / step ** unit) >= step
  ) {
    unit++;
  }
  const value = amount / step ** unit;
  return `${formatNumber(value, fractionDigitsOf(value))} ${BYTE_UNITS[unit]}`;
}

/** A transfer rate, in decimal units. */
export const formatByteRate = (bytesPerSecond: number) =>
  `${formatBytes(bytesPerSecond, 1000)}/s`;

/**
 * An amount of storage in binary steps, as the operating system counts it, so
 * 16 GB of RAM reads 16 GB rather than 17.
 */
export const formatByteSize = (bytes: number) => formatBytes(bytes, 1024);

/** A change in size with its sign, such as “+1.5 MB”. */
export function formatByteChange(bytes: number) {
  const size = formatByteSize(Math.abs(bytes));
  if (bytes === 0) return size;
  return `${bytes > 0 ? '+' : '−'}${size}`;
}

/** A run time: milliseconds below a second, then seconds, minutes and hours. */
export function formatDuration(ms: number) {
  if (ms < 1000) return `${formatNumber(ms, ms < 10 ? 2 : 0)} ms`;
  const seconds = ms / 1000;
  if (seconds < SECONDS.minute) return `${formatNumber(seconds, 1)} s`;
  if (seconds < SECONDS.hour) {
    return `${formatNumber(seconds / SECONDS.minute, 1)} min`;
  }
  return `${formatNumber(seconds / SECONDS.hour, 1)} h`;
}
