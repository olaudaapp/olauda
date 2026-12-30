import { queryOptions } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { HolidayRegion } from '@/modules/groups/types';

// What OpenHolidays knows changes about once a year.
const PLACES_STALE_MS = 24 * 60 * 60 * 1000;

const holidayRegionKeys = {
  all: ['holiday-regions'] as const,
  countries: () => [...holidayRegionKeys.all, 'countries'] as const,
  areas: (country: string) =>
    [...holidayRegionKeys.all, 'areas', country] as const,
  detected: () => [...holidayRegionKeys.all, 'detected'] as const,
  rules: (place: string | null) =>
    [...holidayRegionKeys.all, 'rules', place] as const,
};

export const holidayCountriesQuery = () =>
  queryOptions({
    queryKey: holidayRegionKeys.countries(),
    queryFn: ({ signal }) => unwrap(api.GET('/holidays/countries', { signal })),
    staleTime: PLACES_STALE_MS,
  });

/** The subdivisions and groups a country's holidays can be narrowed to. */
export const holidayAreasQuery = (country: string) =>
  queryOptions({
    queryKey: holidayRegionKeys.areas(country),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/holidays/countries/{country}/areas', {
          params: { path: { country } },
          signal,
        }),
      ),
    staleTime: PLACES_STALE_MS,
  });

/**
 * What the school law says in a region; the server answers for Berlin while
 * a group has not said where it is.
 */
export const schoolRulesQuery = (region: HolidayRegion | null) =>
  queryOptions({
    queryKey: holidayRegionKeys.rules(
      region?.subdivision ?? region?.country ?? null,
    ),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/school-rules', {
          params: {
            query: {
              country: region?.country,
              subdivision: region?.subdivision ?? undefined,
            },
          },
          signal,
        }),
      ),
    staleTime: PLACES_STALE_MS,
  });

/** Best-effort holiday region inferred from the user's location. */
export const detectedHolidayRegionQuery = () =>
  queryOptions({
    queryKey: holidayRegionKeys.detected(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/holidays/detected-region', { signal })),
    staleTime: PLACES_STALE_MS,
    retry: false,
  });
