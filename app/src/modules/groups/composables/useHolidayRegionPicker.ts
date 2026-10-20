import { computed, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import type { HolidaySubdivisionDto, LocalizedNameDto } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { localizedName } from '@/common/utils/localizedName';
import type { HolidayRegion } from '@/modules/groups/types';
import {
  holidayAreasQuery,
  holidayCountriesQuery,
} from '@/modules/groups/utils/holidayRegionQueries';
import { subdivisionLevels } from '@/modules/groups/utils/holidayRegions';

/** A select's value for "not specified", which no code ever is. */
const UNSPECIFIED = '';

interface Option {
  value: string;
  label: string;
}

/**
 * Picks where a group's school is: a country, then as many levels of its
 * subdivisions as it has and the region it shares school holidays with.
 */
export function useHolidayRegionPicker(region: Ref<HolidayRegion | null>) {
  const { t, locale } = useI18n();

  const nameOf = (name: LocalizedNameDto) => localizedName(name, locale.value);
  const unspecified: Option = {
    value: UNSPECIFIED,
    label: t('groups.settings.holidays.options.none'),
  };
  const sortedOptions = (
    places: { code: string; name: LocalizedNameDto }[],
  ) => [
    unspecified,
    ...places
      .map((place) => ({ value: place.code, label: nameOf(place.name) }))
      .sort((a, b) => a.label.localeCompare(b.label, locale.value)),
  ];

  const countries = useQuery(holidayCountriesQuery());
  const country = computed(() => region.value?.country ?? null);
  const areas = useQuery(
    computed(() => ({
      ...holidayAreasQuery(country.value ?? ''),
      enabled: country.value !== null,
    })),
  );

  for (const load of [countries, areas]) {
    useLoadErrorToast(load, (error) =>
      apiErrorMessage(error, t('groups.errors.load_holiday_regions')),
    );
  }

  const countryOptions = computed(() =>
    sortedOptions(countries.data.value ?? []),
  );

  const groupOptions = computed(() => {
    const groups = areas.data.value?.groups ?? [];
    return groups.length > 0 ? sortedOptions(groups) : [];
  });

  // English labels are names, so OpenHolidays' "federal state" gets capitals.
  const categoryLabel = (choices: readonly HolidaySubdivisionDto[]) => {
    const category = choices.find((choice) => choice.category)?.category;
    if (!category) return t('groups.settings.holidays.fields.area');
    const label = nameOf(category);
    return locale.value === 'en'
      ? label.replace(/\b\p{Ll}/gu, (letter) => letter.toUpperCase())
      : label;
  };

  const levels = computed(() =>
    subdivisionLevels(
      areas.data.value?.subdivisions ?? [],
      region.value?.subdivision ?? null,
    ),
  );

  const subdivisionSelects = computed(() =>
    levels.value.map(({ choices, picked }) => ({
      label: categoryLabel(choices),
      value: picked?.code ?? UNSPECIFIED,
      options: sortedOptions([...choices]),
    })),
  );

  function pickCountry(code: string) {
    region.value =
      code === UNSPECIFIED
        ? null
        : { country: code, subdivision: null, group: null };
  }

  function pickGroup(code: string) {
    if (!region.value) return;
    region.value = {
      ...region.value,
      group: code === UNSPECIFIED ? null : code,
    };
  }

  /** "Not specified" on a level leaves the pick on the level above. */
  function pickSubdivision(depth: number, code: string) {
    if (!region.value) return;
    const subdivision =
      code === UNSPECIFIED
        ? (levels.value[depth - 1]?.picked?.code ?? null)
        : code;
    region.value = { ...region.value, subdivision };
  }

  return {
    countryOptions,
    loadingCountries: countries.isPending,
    loadingAreas: computed(
      () => country.value !== null && areas.isPending.value,
    ),
    groupOptions,
    subdivisionSelects,
    pickCountry,
    pickGroup,
    pickSubdivision,
  };
}
