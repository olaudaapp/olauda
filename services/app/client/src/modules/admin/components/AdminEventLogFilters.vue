<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from '@lucide/vue';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import type { EventLogFilters } from '@/modules/admin/composables/useEventLog';
import type { ListFilter } from '@/modules/admin/types';
import { EVENT_CATEGORIES } from '@/modules/admin/utils/eventLog';
import { formatDate, formatNetwork } from '@/modules/admin/utils/format';
import { eventLabel } from '@/modules/admin/utils/logFormat';
import AdminFilterButton from './AdminFilterButton.vue';
import AdminFilterSheet from './AdminFilterSheet.vue';

/** The value of a filter that is not set. */
const ANY = '';
/** Tells a whole log apart from a category in the one select for both. */
const SOURCE_PREFIX = 'source:';

const props = defineProps<{
  filters: EventLogFilters;
  hasFilters: boolean;
  /** How many entries match, once known. */
  count?: string;
  /** The name of the filtered group, once an entry has shown it. */
  groupName?: string | null;
  /** The address of the filtered account, once an entry has shown it. */
  userEmail?: string;
}>();

const search = defineModel<string>('search', { required: true });

const emit = defineEmits<{
  (e: 'change', patch: Partial<EventLogFilters>): void;
  (e: 'clear'): void;
}>();

const id = useId();
const isMobile = useIsMobileViewport();
const sheetOpen = ref(false);

const kind = computed(() =>
  props.filters.source
    ? SOURCE_PREFIX + props.filters.source
    : props.filters.category,
);
const kindOptions = computed(() => {
  const { category } = props.filters;
  const isKnown =
    !category || EVENT_CATEGORIES.some((known) => known.id === category);
  return [
    { value: ANY, label: 'All events' },
    { value: `${SOURCE_PREFIX}security`, label: 'Security events' },
    { value: `${SOURCE_PREFIX}activity`, label: 'Activity' },
    ...EVENT_CATEGORIES.map(({ id: value, label }) => ({ value, label })),
    // One from a link stays visible as chosen, even if this build has no name
    // for it.
    ...(isKnown ? [] : [{ value: category, label: category }]),
  ];
});

function setKind(value: string) {
  const isSource = value.startsWith(SOURCE_PREFIX);
  emit('change', {
    source: isSource
      ? (value.slice(SOURCE_PREFIX.length) as EventLogFilters['source'])
      : ANY,
    category: isSource ? ANY : value,
  });
}

const isNewestFirst = computed(() => props.filters.order === 'desc');
const onlyFailed = computed(() => props.filters.outcome === 'failure');

/** What a phone's sheet offers beside the days. */
const choices = computed<ListFilter[]>(() => [
  { key: 'kind', label: 'Kind', value: kind.value, options: kindOptions.value },
  {
    key: 'outcome',
    label: 'Outcome',
    value: props.filters.outcome,
    options: [
      { value: ANY, label: 'Any outcome' },
      { value: 'failure', label: 'Failed' },
      { value: 'success', label: 'Successful' },
    ],
  },
  {
    key: 'order',
    label: 'Sort By',
    value: props.filters.order,
    options: [
      { value: 'desc', label: 'Newest first' },
      { value: 'asc', label: 'Oldest first' },
    ],
  },
]);

function choose(key: string, value: string) {
  if (key === 'kind') setKind(value);
  else emit('change', { [key]: value });
}

interface FilterChip {
  label: string;
  /** What taking it away sets. */
  clear: Partial<EventLogFilters>;
}

/** The filters that no field in view shows, each to be taken away on its own. */
const chips = computed<FilterChip[]>(() => {
  const { outcome, type, ip, userId, groupId, from, to } = props.filters;
  const inSheet = isMobile.value;
  const kindLabel = kindOptions.value.find(
    ({ value }) => value && value === kind.value,
  )?.label;
  const chip = (label: string, clear: Partial<EventLogFilters>) => [
    { label, clear },
  ];
  return [
    ...(inSheet && kindLabel
      ? chip(kindLabel, { source: ANY, category: ANY })
      : []),
    ...(inSheet && outcome === 'failure'
      ? chip('Failed Only', { outcome: ANY })
      : []),
    ...(outcome === 'success' ? chip('Successful Only', { outcome: ANY }) : []),
    ...(inSheet && from ? chip(`From ${formatDate(from)}`, { from: ANY }) : []),
    ...(inSheet && to ? chip(`Until ${formatDate(to)}`, { to: ANY }) : []),
    ...(type ? chip(eventLabel(type), { type: ANY }) : []),
    ...(ip ? chip(formatNetwork(ip), { ip: ANY }) : []),
    ...(userId ? chip(props.userEmail ?? userId, { userId: ANY }) : []),
    ...(groupId ? chip(props.groupName ?? groupId, { groupId: ANY }) : []),
  ];
});
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <div class="min-w-0 flex-1 md:min-w-56">
        <BaseSearchInput
          :id="`${id}-search`"
          v-model="search"
          placeholder="Email, address, group, or detail"
        />
      </div>
      <AdminFilterButton
        v-if="isMobile"
        :active="hasFilters"
        @click="sheetOpen = true"
      />
      <template v-else>
        <BaseSelect
          class="w-52"
          :model-value="kind"
          :options="kindOptions"
          title="Kind"
          @update:model-value="setKind"
        />
        <BaseButton
          :pressed="onlyFailed"
          @click="emit('change', { outcome: onlyFailed ? ANY : 'failure' })"
        >
          Failed Only
        </BaseButton>
        <div class="flex items-center gap-2">
          <div class="w-38">
            <BaseDatePicker
              :id="`${id}-from`"
              :model-value="filters.from || null"
              :max="filters.to || undefined"
              placeholder="From"
              title="From"
              name="From"
              @update:model-value="
                (day) => emit('change', { from: day ?? ANY })
              "
            />
          </div>
          <span class="text-on-ghost-muted" aria-hidden="true">–</span>
          <div class="w-38">
            <BaseDatePicker
              :id="`${id}-to`"
              :model-value="filters.to || null"
              :min="filters.from || undefined"
              placeholder="To"
              title="To"
              name="To"
              @update:model-value="(day) => emit('change', { to: day ?? ANY })"
            />
          </div>
          <BaseIconButton
            :label="isNewestFirst ? 'Show Oldest First' : 'Show Newest First'"
            :icon="isNewestFirst ? ArrowDownWideNarrow : ArrowUpNarrowWide"
            @click="emit('change', { order: isNewestFirst ? 'asc' : 'desc' })"
          />
        </div>
      </template>
    </div>

    <div v-if="hasFilters" class="flex min-h-8 flex-wrap items-center gap-2">
      <BaseButton
        v-for="chip in chips"
        :key="chip.label"
        chip
        surface
        size="sm"
        class="max-w-full"
        :aria-label="`Remove Filter “${chip.label}”`"
        @click="emit('change', chip.clear)"
      >
        <span class="truncate">{{ chip.label }}</span>
      </BaseButton>
      <BaseButton size="sm" @click="emit('clear')">Reset Filters</BaseButton>
      <span class="ml-auto type-secondary tabular-nums" aria-live="polite">{{
        count
      }}</span>
    </div>

    <AdminFilterSheet
      :open="isMobile && sheetOpen"
      :filters="choices"
      @change="choose"
      @close="sheetOpen = false"
    >
      <div
        class="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3 pt-3"
      >
        <BaseFormGroup :id="`${id}-first-day`" label="From">
          <BaseDatePicker
            :id="`${id}-first-day`"
            :model-value="filters.from || null"
            :max="filters.to || undefined"
            placeholder="Any day"
            @update:model-value="(day) => emit('change', { from: day ?? ANY })"
          />
        </BaseFormGroup>
        <BaseFormGroup :id="`${id}-last-day`" label="Until">
          <BaseDatePicker
            :id="`${id}-last-day`"
            :model-value="filters.to || null"
            :min="filters.from || undefined"
            placeholder="Any day"
            @update:model-value="(day) => emit('change', { to: day ?? ANY })"
          />
        </BaseFormGroup>
      </div>
    </AdminFilterSheet>
  </div>
</template>
