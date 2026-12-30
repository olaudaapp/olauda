<script setup lang="ts">
import { computed, reactive, useTemplateRef, watch } from 'vue';
import { useMinuteClock } from '@/common/composables/useMinuteClock';
import AdminEventLogEntry from '@/modules/admin/components/AdminEventLogEntry.vue';
import AdminEventLogFilters from '@/modules/admin/components/AdminEventLogFilters.vue';
import { useEventLog } from '@/modules/admin/composables/useEventLog';
import { useWindowVirtualList } from '@/modules/admin/composables/useWindowVirtualList';
import { eventLogRows } from '@/modules/admin/utils/eventLog';
import { plural } from '@/modules/admin/utils/format';
import { dayLabel } from '@/modules/admin/utils/logFormat';

/** How close to the last loaded row the next page is requested. */
const LOAD_AHEAD_ROWS = 20;
/** Heights rows are laid out with until they are measured, in px. */
const ESTIMATED_HEIGHT = { day: 52, entry: 36, more: 64 } as const;
const MORE_ROW_KEY = 'more';

const {
  params,
  setFilters,
  searchInput,
  hasFilters,
  clearFilters,
  entries,
  total,
  hasMore,
  state,
  loadingMore,
  loadMoreFailed,
  loadMore,
  reload,
} = useEventLog();
const now = useMinuteClock();

const rows = computed(() => eventLogRows(entries.value));
const hasMoreRow = computed(() => hasMore.value || loadMoreFailed.value);

const listEl = useTemplateRef<HTMLElement>('list');
const {
  rows: virtualRows,
  offsetTop,
  totalSize,
  measureRow,
} = useWindowVirtualList({
  container: listEl,
  count: () => rows.value.length + (hasMoreRow.value ? 1 : 0),
  estimateSize: (index) => ESTIMATED_HEIGHT[rows.value[index]?.kind ?? 'more'],
  getItemKey: computed(() => {
    const current = rows.value;
    return (index: number) => current[index]?.key ?? MORE_ROW_KEY;
  }),
  onRangeChange: (_, endIndex) => {
    if (endIndex >= rows.value.length - LOAD_AHEAD_ROWS) void loadMore();
  },
});

const visibleRows = computed(() =>
  virtualRows.value.map((virtualRow) => {
    const row = rows.value[virtualRow.index] ?? null;
    return { virtualRow, row, key: row?.key ?? MORE_ROW_KEY };
  }),
);

/** Kept here, as a row scrolled out of sight is no longer rendered. */
const openIds = reactive(new Set<string>());

function setOpen(id: string, open: boolean) {
  if (open) openIds.add(id);
  else openIds.delete(id);
}

const groupName = computed(
  () =>
    entries.value.find((entry) => entry.groupId === params.value.groupId)
      ?.groupName,
);

/** The filtered account's address, from the first entry that names it. */
const userEmail = computed(() => {
  const { userId } = params.value;
  if (!userId) return undefined;
  for (const entry of entries.value) {
    if (entry.userId === userId && entry.userEmail) return entry.userEmail;
    if (entry.actorId === userId && entry.actorEmail) return entry.actorEmail;
  }
  return undefined;
});

// Changed filters show their results from the start, filters included.
const rootEl = useTemplateRef<HTMLElement>('root');
watch(params, () => {
  const el = rootEl.value;
  if (el && el.getBoundingClientRect().top < 0) {
    el.scrollIntoView({ block: 'start' });
  }
});
</script>

<template>
  <div ref="root" class="flex scroll-mt-(--header-height) flex-col gap-2">
    <AdminEventLogFilters
      v-model:search="searchInput"
      :filters="params"
      :has-filters="hasFilters"
      :count="total === null ? undefined : plural(total, 'entry', 'entries')"
      :group-name="groupName"
      :user-email="userEmail"
      @change="setFilters"
      @clear="clearFilters"
    />
    <p v-if="params.groupId" class="type-secondary">
      Shows who joined, left, and was managed. What members do with tasks,
      notes, and the schedule is logged without its group.
    </p>

    <BaseLoading v-if="state === 'loading' && !entries.length" />
    <BaseLoadError v-else-if="state === 'failed'" @retry="reload">
      Couldn’t load the log.
    </BaseLoadError>
    <BaseEmptyState v-else-if="!entries.length">
      {{ hasFilters ? 'No Matching Entries' : 'No Entries' }}
    </BaseEmptyState>
    <template v-else>
      <div
        ref="list"
        class="relative"
        :class="{ 'pointer-events-none opacity-60': state === 'loading' }"
        :style="{ height: `${totalSize}px` }"
        :aria-busy="state === 'loading'"
      >
        <ol
          class="absolute inset-x-0 top-0"
          :style="{ transform: `translateY(${offsetTop}px)` }"
        >
          <li
            v-for="{ virtualRow, row, key } in visibleRows"
            :key="key"
            :ref="measureRow"
            :data-index="virtualRow.index"
          >
            <h2
              v-if="row?.kind === 'day'"
              class="pb-1.5 type-group"
              :class="virtualRow.index === 0 ? 'pt-3' : 'pt-6'"
            >
              <time :datetime="row.dateKey">{{ dayLabel(row.date, now) }}</time>
            </h2>
            <AdminEventLogEntry
              v-else-if="row?.kind === 'entry'"
              :entry="row.entry"
              :scoped-user-id="params.userId || undefined"
              :scoped-group-id="params.groupId || undefined"
              :open="openIds.has(row.entry.id)"
              @update:open="(open) => row && setOpen(row.key, open)"
            />
            <div v-else class="flex justify-center py-4">
              <BaseButton
                v-if="loadMoreFailed && !loadingMore"
                @click="loadMore"
              >
                Load More
              </BaseButton>
              <BaseSpinner v-else size="20px" />
            </div>
          </li>
        </ol>
      </div>
      <p v-if="!hasMore" class="pt-4 type-secondary">
        Security events are kept for 90 days, activity for 28.
      </p>
    </template>
  </div>
</template>
