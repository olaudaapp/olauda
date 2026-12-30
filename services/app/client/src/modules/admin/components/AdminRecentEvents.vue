<script setup lang="ts">
import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import type { EventLogQuery } from '@/modules/admin/types';
import { latestEventsQuery } from '@/modules/admin/utils/adminQueries';
import AdminEventLogEntry from './AdminEventLogEntry.vue';
import AdminLoad from './AdminLoad.vue';

const props = defineProps<{
  title: string;
  /** What the entries have in common, as the log's own filters say it. */
  filter: Pick<EventLogQuery, 'userId' | 'groupId' | 'category'>;
  empty: string;
}>();

const SHOWN = 6;

const query = useQuery(computed(() => latestEventsQuery(props.filter)));
</script>

<!-- The newest entries about something, and the way to the rest of them. -->
<template>
  <BaseSection :title="title">
    <template #action>
      <BaseLink class="text-sm" :to="{ name: 'admin-log', query: filter }"
        >Open Log</BaseLink
      >
    </template>
    <AdminLoad
      v-slot="{ data }"
      :query="query"
      error="Couldn’t load the log entries."
    >
      <p v-if="!data.items.length" class="type-secondary">
        {{ empty }}
      </p>
      <ul v-else>
        <li v-for="entry in data.items.slice(0, SHOWN)" :key="entry.id">
          <AdminEventLogEntry
            :entry="entry"
            :scoped-user-id="filter.userId"
            :scoped-group-id="filter.groupId"
            dated
          />
        </li>
      </ul>
    </AdminLoad>
  </BaseSection>
</template>
