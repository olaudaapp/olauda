<script setup lang="ts">
import { computed } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import type { EventLogEntry } from '@/modules/admin/types';
import { timeFormat } from '@/modules/admin/utils/format';
import type { LogField } from '@/modules/admin/utils/logFormat';
import AdminLink from './AdminLink.vue';

const props = defineProps<{
  entry: EventLogEntry;
  fields: readonly LogField[];
  /** The log with only the entries that share a value. */
  narrowed: (key: string, value: string) => RouteLocationRaw;
}>();

interface Detail {
  key: string;
  label: string;
  value: string;
  isId?: boolean;
  /** The page of what the value names. */
  to?: RouteLocationRaw;
}

const textOf = ({ isId }: Detail) =>
  isId ? 'font-mono text-xs/5 break-all' : 'break-words';

/** To the second, as the order of attempts can matter. */
const exactTime = timeFormat({ dateStyle: 'medium', timeStyle: 'medium' });

const details = computed<Detail[]>(() => {
  const { entry } = props;
  const accountDetail = (
    label: string,
    id: string,
    email: string | null | undefined,
  ): Detail => ({
    key: label,
    label,
    value: email ?? id,
    isId: !email,
    to: { name: 'admin-user', params: { userId: id } },
  });

  return [
    {
      key: 'time',
      label: 'Time',
      value: exactTime.format(new Date(entry.createdAt)),
    },
    {
      key: 'type',
      label: 'Type',
      value: entry.type,
      isId: true,
    },
    ...(entry.userId
      ? [accountDetail('Account', entry.userId, entry.userEmail)]
      : []),
    ...(entry.actorId && entry.actorId !== entry.userId
      ? [accountDetail('Done By', entry.actorId, entry.actorEmail)]
      : []),
    ...(entry.groupId
      ? [
          {
            key: 'group',
            label: 'Group',
            value: entry.groupName ?? entry.groupId,
            isId: !entry.groupName,
            to: {
              name: 'admin-group',
              params: { adminGroupId: entry.groupId },
            },
          },
        ]
      : []),
    ...(entry.ipAddress
      ? [
          {
            key: 'ip',
            label: 'IP Address',
            value: entry.ipAddress,
            isId: true,
          },
        ]
      : []),
    ...(entry.userAgent
      ? [
          {
            key: 'userAgent',
            label: 'User Agent',
            value: entry.userAgent,
            isId: true,
          },
        ]
      : []),
    ...props.fields.map(({ key, label, value, title, isId }) => ({
      key: `field-${key}`,
      label,
      // Shortened for the row above; here is room for all of it.
      value: key === 'userAgent' ? (title ?? value) : value,
      isId,
    })),
  ];
});

/** What the log can be narrowed down to from here. */
const filters = computed(() => {
  const { type, userId, groupId, ipAddress } = props.entry;
  return [
    { key: 'type', label: 'Only This Kind', value: type },
    { key: 'userId', label: 'Only This Account', value: userId },
    { key: 'groupId', label: 'Only This Group', value: groupId },
    { key: 'ip', label: 'Only This Address', value: ipAddress },
  ].flatMap(({ key, label, value }) =>
    value ? [{ label, to: props.narrowed(key, value) }] : [],
  );
});
</script>

<template>
  <div class="flex flex-col gap-3">
    <dl
      class="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2 text-sm md:gap-x-6 md:gap-y-1"
    >
      <template v-for="detail in details" :key="detail.key">
        <dt class="text-on-ghost-muted">{{ detail.label }}</dt>
        <dd class="min-w-0">
          <AdminLink v-if="detail.to" :to="detail.to" :class="textOf(detail)">{{
            detail.value
          }}</AdminLink>
          <span v-else :class="textOf(detail)">{{ detail.value }}</span>
        </dd>
      </template>
    </dl>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        v-for="filter in filters"
        :key="filter.label"
        surface
        size="sm"
        @click="$router.push(filter.to)"
      >
        {{ filter.label }}
      </BaseButton>
    </div>
  </div>
</template>
