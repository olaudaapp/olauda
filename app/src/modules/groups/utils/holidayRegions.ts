import type { HolidaySubdivisionDto } from '@/api/schema';
import type { HolidayRegion } from '@/modules/groups/types';

/** One choice of subdivision, among the places inside the one picked above it. */
export interface SubdivisionLevel {
  choices: readonly HolidaySubdivisionDto[];
  picked: HolidaySubdivisionDto | undefined;
}

/** The subdivisions from the top down to the one with the code; none if unknown. */
export function subdivisionPath(
  subdivisions: readonly HolidaySubdivisionDto[],
  code: string,
): HolidaySubdivisionDto[] {
  for (const subdivision of subdivisions) {
    if (subdivision.code === code) return [subdivision];
    const below = subdivisionPath(subdivision.children, code);
    if (below.length > 0) return [subdivision, ...below];
  }
  return [];
}

/**
 * A choice for each level from the top, down to the places inside the
 * deepest pick, if it has any.
 */
export function subdivisionLevels(
  subdivisions: readonly HolidaySubdivisionDto[],
  picked: string | null,
): SubdivisionLevel[] {
  if (subdivisions.length === 0) return [];
  const path = picked ? subdivisionPath(subdivisions, picked) : [];
  const levels: SubdivisionLevel[] = [
    { choices: subdivisions, picked: path[0] },
  ];
  path.forEach((subdivision, depth) => {
    if (subdivision.children.length > 0) {
      levels.push({ choices: subdivision.children, picked: path[depth + 1] });
    }
  });
  return levels;
}

export const isSameHolidayRegion = (
  a: HolidayRegion | null,
  b: HolidayRegion | null,
) =>
  a?.country === b?.country &&
  (a?.subdivision ?? null) === (b?.subdivision ?? null) &&
  (a?.group ?? null) === (b?.group ?? null);
