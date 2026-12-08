import { queryOptions } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';

// What OpenHolidays knows changes about once a year.
const PLACES_STALE_MS = 24 * 60 * 60 * 1000;

export const holidayRegionKeys = {
  all: ['holiday-regions'] as const,
  countries: () => [...holidayRegionKeys.all, 'countries'] as const,
  areas: (country: string) =>
    [...holidayRegionKeys.all, 'areas', country] as const,
  detected: () => [...holidayRegionKeys.all, 'detected'] as const,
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

/** Best-effort holiday region inferred from the user's location. */
export const detectedHolidayRegionQuery = () =>
  queryOptions({
    queryKey: holidayRegionKeys.detected(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/holidays/detected-region', { signal })),
    staleTime: PLACES_STALE_MS,
    retry: false,
  });
