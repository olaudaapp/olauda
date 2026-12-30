import type { AppPlatform } from '@/modules/admin/types';

/**
 * Native app versions as the API numbers them, `YYYY.MMDD.N`: the day the
 * version was built and the how-manieth build of that day it is.
 */
export interface AppVersion {
  year: number;
  monthDay: number;
  build: number;
}

export const APP_PLATFORMS: readonly AppPlatform[] = ['ios', 'android'];

/** Why a version typed as a platform's minimum cannot be one. */
export type MinimumVersionProblem = 'malformed' | 'not_built';

/** The version in `raw`, or `null` if it is not three whole numbers. */
export function parseAppVersion(raw: string): AppVersion | null {
  const parts = raw.trim().split('.');
  if (parts.length !== 3 || !parts.every((part) => /^\d{1,9}$/.test(part))) {
    return null;
  }
  const [year, monthDay, build] = parts.map(Number) as [number, number, number];
  return { year, monthDay, build };
}

/** Negative when `a` is older than `b`, positive when newer, 0 when equal. */
export function compareAppVersions(a: AppVersion, b: AppVersion): number {
  return a.year - b.year || a.monthDay - b.monthDay || a.build - b.build;
}

function namesADay({ year, monthDay }: AppVersion): boolean {
  const month = Math.floor(monthDay / 100);
  const day = monthDay % 100;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * What keeps `raw` from being stored as a platform's minimum, as the API
 * checks it, or `null` if nothing does. Empty serves every version. A minimum
 * newer than the newest app built would turn away every app there is.
 */
export function minimumVersionProblem(
  raw: string,
  newest: string | null,
): MinimumVersionProblem | null {
  if (!raw.trim()) return null;
  const version = parseAppVersion(raw);
  if (!version || !namesADay(version)) return 'malformed';
  const newestVersion = newest === null ? null : parseAppVersion(newest);
  if (newestVersion && compareAppVersions(version, newestVersion) > 0) {
    return 'not_built';
  }
  return null;
}

/**
 * Whether replacing the minimum `from` with `to` turns away apps that were
 * served before: a first minimum, or one newer than the last.
 */
export function raisesMinimum(from: string | null, to: string | null): boolean {
  const next = to === null ? null : parseAppVersion(to);
  if (!next) return false;
  const previous = from === null ? null : parseAppVersion(from);
  return !previous || compareAppVersions(next, previous) > 0;
}

/** The version in its canonical form (`2026.0101.0` → `2026.101.0`). */
export function formatAppVersion({
  year,
  monthDay,
  build,
}: AppVersion): string {
  return `${year}.${monthDay}.${build}`;
}
