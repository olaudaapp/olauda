<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, useRoute, type RouteLocationRaw } from 'vue-router';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { ChevronDownIcon } from '@/common/icons';
import type { EventLogEntry } from '@/modules/admin/types';
import { formatTime } from '@/modules/admin/utils/format';
import {
  deviceName,
  eventLabel,
  logFields,
  logSummary,
} from '@/modules/admin/utils/logFormat';
import AdminEventLogDetails from './AdminEventLogDetails.vue';
import AdminTime from './AdminTime.vue';

const props = defineProps<{
  entry: EventLogEntry;
  /** The account the list is about, which its entries need not name again. */
  scopedUserId?: string;
  /** The same for a group. */
  scopedGroupId?: string;
  /** Says how long ago it was, where no heading names the day. */
  dated?: boolean;
}>();

const open = defineModel<boolean>('open', { default: false });

const route = useRoute();

const isMobile = useIsMobileViewport();
/**
 * On a phone, touching a row only unfolds it: its links would be too close to
 * each other to hit, and the details have them all.
 */
const nameTag = computed(() => (isMobile.value ? 'span' : RouterLink));
const nameRoute = (to: RouteLocationRaw) => (isMobile.value ? undefined : to);

/** Narrows the log down further, or opens it narrowed down from elsewhere. */
const narrowed = (key: string, value: string): RouteLocationRaw => ({
  name: 'admin-log',
  query: { ...(route.name === 'admin-log' && route.query), [key]: value },
});

const fields = computed(() =>
  logFields(props.entry.metadata).filter(
    // The group is named by the entry itself while it exists.
    ({ key }) => key !== 'groupName' || !props.entry.groupName,
  ),
);

/** Whom it is about, and who did it to them. */
const account = computed(() => {
  const { userId, userEmail } = props.entry;
  return userId && userId !== props.scopedUserId
    ? { id: userId, email: userEmail }
    : null;
});
const actor = computed(() => {
  const { userId, actorId, actorEmail } = props.entry;
  return actorId && actorId !== userId && actorId !== props.scopedUserId
    ? { id: actorId, email: actorEmail }
    : null;
});

const summary = computed(() => {
  const { groupId, groupName, userAgent } = props.entry;
  const parts = logSummary(fields.value);
  if (groupName && groupId !== props.scopedGroupId) parts.push(groupName);
  // Which device it was done on matters for what an account did itself.
  if (!parts.length && userAgent && !actor.value) {
    parts.push(deviceName(userAgent));
  }
  return parts.join(', ');
});

/** The whole row opens, apart from its links and from selecting a text. */
function onRowClick(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest('a, button')) {
    return;
  }
  if (window.getSelection()?.toString()) return;
  open.value = !open.value;
}
</script>

<template>
  <div class="-mx-4 md:-mx-3 md:rounded-xl" :class="{ 'bg-ghost-hover': open }">
    <div
      class="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 px-4 py-2 text-sm hover-fill md:min-h-9 md:grid-cols-[var(--time-width)_minmax(0,12rem)_minmax(0,1fr)_minmax(0,1fr)_auto] md:gap-x-4 md:rounded-xl md:px-3 md:py-1.5 lg:grid-cols-[var(--time-width)_minmax(0,12rem)_minmax(0,1fr)_minmax(0,1fr)_6.75rem_auto]"
      :style="{ '--time-width': dated ? '6.5rem' : '2.75rem' }"
      @click="onRowClick"
    >
      <span class="text-on-ghost-muted tabular-nums max-md:order-2">
        <AdminTime v-if="dated" :at="entry.createdAt" />
        <time v-else :datetime="entry.createdAt">{{
          formatTime(entry.createdAt)
        }}</time>
      </span>

      <span class="flex min-w-0 items-baseline gap-2 max-md:order-1">
        <component
          :is="nameTag"
          :to="nameRoute(narrowed('type', entry.type))"
          class="font-medium max-md:text-base/5 max-md:font-semibold md:truncate md:hover:underline"
          title="Only entries of this kind"
          >{{ eventLabel(entry.type) }}</component
        >
        <span
          v-if="entry.outcome === 'failure'"
          class="shrink-0 text-xs font-semibold text-danger"
          >Failed</span
        >
      </span>

      <!-- Two columns, or one line after the other on a phone. -->
      <span
        class="max-md:order-4 max-md:col-span-3 max-md:flex max-md:min-w-0 max-md:gap-2 md:contents"
      >
        <span
          class="flex min-w-0 gap-1.5"
          :class="[
            { 'max-md:hidden': !account && !actor },
            { 'max-md:max-w-2/3 max-md:shrink-0': summary },
          ]"
        >
          <component
            :is="nameTag"
            v-if="account"
            :to="
              nameRoute({ name: 'admin-user', params: { userId: account.id } })
            "
            class="truncate md:hover:underline"
            >{{ account.email ?? 'Deleted account' }}</component
          >
          <span v-if="actor" class="flex min-w-0 gap-1.5">
            <span class="text-on-ghost-muted">by</span>
            <component
              :is="nameTag"
              :to="
                nameRoute({ name: 'admin-user', params: { userId: actor.id } })
              "
              class="truncate md:hover:underline"
              >{{ actor.email ?? 'a deleted account' }}</component
            >
          </span>
        </span>

        <span class="min-w-0 truncate text-on-ghost-muted" :title="summary">{{
          summary
        }}</span>
      </span>

      <span class="truncate font-mono type-caption max-lg:hidden">
        <RouterLink
          v-if="entry.ipAddress"
          :to="narrowed('ip', entry.ipAddress)"
          class="hover:text-on-ghost hover:underline"
          :title="`Only entries from ${entry.ipAddress}`"
          >{{ entry.ipAddress }}</RouterLink
        >
      </span>

      <button
        type="button"
        class="relative touch-target rounded-full text-on-ghost-muted max-md:order-3"
        :aria-label="`Details of ${eventLabel(entry.type)}, ${formatTime(entry.createdAt)}`"
        :aria-expanded="open"
        @click="open = !open"
      >
        <ChevronDownIcon
          :size="16"
          aria-hidden="true"
          class="transition-[rotate] duration-200 ease-in-out"
          :class="{ 'rotate-180': open }"
        />
      </button>
    </div>

    <AdminEventLogDetails
      v-if="open"
      class="px-4 pt-1 pb-4 md:px-3 md:pb-3"
      :entry="entry"
      :fields="fields"
      :narrowed="narrowed"
    />
  </div>
</template>
