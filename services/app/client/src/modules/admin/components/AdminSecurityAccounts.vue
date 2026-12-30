<script setup lang="ts">
import type { SecurityAnomalies } from '@/modules/admin/types';
import { formatNumber, plural } from '@/modules/admin/utils/format';
import AdminEmail from './AdminEmail.vue';
import AdminRows from './AdminRows.vue';
import AdminTime from './AdminTime.vue';

defineProps<{ accounts: SecurityAnomalies['accounts'] }>();

const COLUMNS = [
  { label: 'Account' },
  { label: 'Failures', numeric: true },
  { label: 'Lockouts', numeric: true },
  { label: 'Last Attempt' },
];
</script>

<template>
  <p v-if="!accounts.length" class="type-secondary">
    No account stands out in this time.
  </p>
  <AdminRows
    v-else
    :items="accounts"
    :item-key="({ userId }) => userId"
    :columns="COLUMNS"
    :to="({ userId }) => ({ name: 'admin-user', params: { userId } })"
  >
    <template #name="{ item }">
      <AdminEmail v-if="item.email" :email="item.email" />
      <template v-else>Deleted account</template>
    </template>
    <template #cells="{ item }">
      <td data-numeric class="font-semibold">
        {{ formatNumber(item.failures) }}
      </td>
      <td data-numeric>{{ formatNumber(item.lockouts) }}</td>
      <td class="text-on-ghost-muted">
        <AdminTime :at="item.lastAttemptAt" />
      </td>
    </template>
    <template #summary="{ item }">
      {{ plural(item.failures, 'failure') }},
      {{ plural(item.lockouts, 'lockout') }}, last attempt
      <AdminTime :at="item.lastAttemptAt" />
    </template>
  </AdminRows>
</template>
