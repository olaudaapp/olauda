import type {
  HolidayAreasDto,
  HolidayCountryDto,
  HolidayGroupDto,
  HolidaySubdivisionDto,
  LocalizedNameDto,
} from '@/api/schema';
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

/**
 * The groups to choose from: those of the picked subdivision. Without one,
 * only those that say where a school is by themselves, such as a Dutch
 * region; a school type of a single state needs that state picked first.
 */
export function selectableGroups(
  { subdivisions, groups }: HolidayAreasDto,
  picked: string | null,
): HolidayGroupDto[] {
  const place = picked ? subdivisionPath(subdivisions, picked).at(-1) : null;
  if (place) return groups.filter(({ code }) => place.groups.includes(code));
  return groups.filter(
    ({ code }) =>
      subdivisions.filter((top) => top.groups.includes(code)).length !== 1,
  );
}

export const isSameHolidayRegion = (
  a: HolidayRegion | null,
  b: HolidayRegion | null,
) =>
  a?.country === b?.country &&
  (a?.subdivision ?? null) === (b?.subdivision ?? null) &&
  (a?.group ?? null) === (b?.group ?? null);

/**
 * The name that best says where a region is: its subdivision, else its
 * country; none until the names have loaded.
 */
export function holidayRegionName(
  region: HolidayRegion,
  countries: readonly HolidayCountryDto[],
  subdivisions: readonly HolidaySubdivisionDto[],
): LocalizedNameDto | null {
  const subdivision = region.subdivision
    ? subdivisionPath(subdivisions, region.subdivision).at(-1)
    : undefined;
  const country = countries.find(({ code }) => code === region.country);
  return (subdivision ?? country)?.name ?? null;
}
