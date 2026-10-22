const BYTE_RATE_UNITS = [
  'byte-per-second',
  'kilobyte-per-second',
  'megabyte-per-second',
  'gigabyte-per-second',
] as const;
const BYTE_UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const;

const fractionDigitsOf = (value: number) => (value < 10 ? 1 : 0);

/** The value as it will be shown, so a unit is chosen by what the reader sees. */
const shownValue = (value: number) => {
  const scale = 10 ** fractionDigitsOf(value);
  return Math.round(value * scale) / scale;
};

/**
 * The amount in the largest unit that keeps the shown number below `step`,
 * formatted in the given locale.
 */
function formatScaled<Unit extends string>(
  amount: number,
  units: readonly Unit[],
  step: number,
  locale: string,
) {
  const lastUnit = units.length - 1;
  let unitIndex = 0;
  while (
    unitIndex < lastUnit &&
    shownValue(amount / step ** unitIndex) >= step
  ) {
    unitIndex++;
  }

  const value = amount / step ** unitIndex;
  return value.toLocaleString(locale, {
    style: 'unit',
    unit: units[unitIndex],
    maximumFractionDigits: fractionDigitsOf(value),
  });
}

/** A transfer rate in decimal units, the largest that keeps the shown number below 1000. */
export function formatByteRate(bytesPerSecond: number, locale: string) {
  return formatScaled(bytesPerSecond, BYTE_RATE_UNITS, 1000, locale);
}

/**
 * An amount of memory in binary steps, as the operating system counts it, so
 * 16 GB of RAM reads 16 GB rather than 17.
 */
export function formatByteSize(bytes: number, locale: string) {
  return formatScaled(bytes, BYTE_UNITS, 1024, locale);
}

export function formatPercent(percent: number, locale: string) {
  return percent.toLocaleString(locale, {
    style: 'unit',
    unit: 'percent',
    maximumFractionDigits: 1,
  });
}

/** The mean of the measured values, leaving gaps out; `null` without any. */
export function averageOf(values: readonly (number | null)[]) {
  let sum = 0;
  let count = 0;
  for (const value of values) {
    if (value === null) continue;
    sum += value;
    count++;
  }
  return count ? sum / count : null;
}

/** The sum of the measured values, leaving gaps out; `null` without any. */
export function totalOf(values: readonly (number | null)[]) {
  let sum: number | null = null;
  for (const value of values) {
    if (value !== null) sum = (sum ?? 0) + value;
  }
  return sum;
}
