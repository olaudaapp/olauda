import { computed, ref, watch, type Ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import type { HolidayRegion } from '@/modules/groups/types';
import {
  detectedHolidayRegionQuery,
  holidayCountriesQuery,
} from '@/modules/groups/utils/holidayRegionQueries';
import { browserTimeZoneCountry } from '@/modules/groups/utils/timezoneCountry';

/**
 * Automatically fills a blank holiday region from the user's location: first
 * from server-side GeoIP (which can include the state/canton), falling back to
 * the browser's IANA time zone when GeoIP has no answer. Never overwrites a
 * pick the user made manually.
 */
export function useDetectedHolidayRegion(
  region: Ref<HolidayRegion | null>,
  enabled: Ref<boolean>,
) {
  const detectedQuery = useQuery(
    computed(() => ({
      ...detectedHolidayRegionQuery(),
      enabled: enabled.value,
    })),
  );
  const countriesQuery = useQuery(
    computed(() => ({
      ...holidayCountriesQuery(),
      enabled: enabled.value,
    })),
  );

  const userEdited = ref(false);
  const autoDetected = ref(false);

  const resolvedSuggestion = computed<HolidayRegion | null>(() => {
    const serverRegion = detectedQuery.data.value?.region ?? null;
    if (serverRegion) return serverRegion;

    // Wait until GeoIP has settled before falling back to time zone so we
    // don't flash a country-only pick right before the state arrives.
    if (detectedQuery.isPending.value) return null;

    const tzCountry = browserTimeZoneCountry();
    if (!tzCountry) return null;

    const countries = countriesQuery.data.value;
    if (!countries) return null;

    const match = countries.find(
      (c) => c.code.toUpperCase() === tzCountry.toUpperCase(),
    );
    return match
      ? { country: match.code, subdivision: null, group: null }
      : null;
  });

  watch(
    [enabled, resolvedSuggestion],
    ([isEnabled, suggestion]) => {
      if (!isEnabled || userEdited.value || !suggestion) return;
      if (region.value !== null && !autoDetected.value) return;
      region.value = { ...suggestion };
      autoDetected.value = true;
    },
    { immediate: true },
  );

  function markEdited() {
    userEdited.value = true;
    autoDetected.value = false;
  }

  function reset() {
    userEdited.value = false;
    autoDetected.value = false;
    if (resolvedSuggestion.value) {
      region.value = { ...resolvedSuggestion.value };
      autoDetected.value = true;
    }
  }

  return {
    autoDetected,
    detecting: computed(
      () =>
        enabled.value &&
        !userEdited.value &&
        region.value === null &&
        detectedQuery.isPending.value,
    ),
    markEdited,
    reset,
  };
}
