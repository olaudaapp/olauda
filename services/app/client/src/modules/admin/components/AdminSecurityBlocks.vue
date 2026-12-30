<script setup lang="ts">
import type { NetworkBlock } from '@/modules/admin/types';
import { formatDateTime, formatNetwork } from '@/modules/admin/utils/format';
import AdminRows from './AdminRows.vue';
import AdminTime from './AdminTime.vue';

defineProps<{
  blocks: readonly NetworkBlock[];
  unblockingId?: string | null;
}>();

const emit = defineEmits<{ unblock: [block: NetworkBlock] }>();

const COLUMNS = [
  { label: 'Network' },
  { label: 'Blocked' },
  { label: 'Until' },
  { label: 'By' },
];

const authorOf = ({ createdByEmail }: NetworkBlock) =>
  createdByEmail ?? 'Unknown';
</script>

<template>
  <p v-if="!blocks.length" class="type-secondary">No network is blocked.</p>
  <AdminRows
    v-else
    :items="blocks"
    :item-key="({ id }) => id"
    :columns="COLUMNS"
    :to="({ network }) => ({ name: 'admin-log', query: { ip: network } })"
  >
    <template #name="{ item }">{{ formatNetwork(item.network) }}</template>
    <template #cells="{ item }">
      <td class="text-on-ghost-muted"><AdminTime :at="item.createdAt" /></td>
      <td>
        {{
          item.expiresAt ? formatDateTime(item.expiresAt) : 'Until unblocked'
        }}
      </td>
      <td>{{ authorOf(item) }}</td>
    </template>
    <template #summary="{ item }">
      <div>
        Until
        {{ item.expiresAt ? formatDateTime(item.expiresAt) : 'unblocked' }}
      </div>
      <div><AdminTime :at="item.createdAt" /> by {{ authorOf(item) }}</div>
    </template>
    <template #action="{ item }">
      <BaseButton
        surface
        size="sm"
        :loading="unblockingId === item.id"
        @click="emit('unblock', item)"
      >
        Unblock
      </BaseButton>
    </template>
  </AdminRows>
</template>
