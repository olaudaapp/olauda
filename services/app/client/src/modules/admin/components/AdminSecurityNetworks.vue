<script setup lang="ts">
import type { SecurityAnomalies } from '@/modules/admin/types';
import {
  formatNetwork,
  formatNumber,
  plural,
} from '@/modules/admin/utils/format';
import AdminLink from './AdminLink.vue';
import AdminRows from './AdminRows.vue';
import AdminTime from './AdminTime.vue';

type Network = SecurityAnomalies['networks'][number];

defineProps<{ networks: readonly Network[] }>();

const emit = defineEmits<{ block: [network: string] }>();

const COLUMNS = [
  { label: 'Network' },
  { label: 'Country' },
  { label: 'Failures', numeric: true },
  { label: 'Accounts Tried', numeric: true },
  { label: 'Got In', numeric: true },
  { label: 'Last Attempt' },
];

/** Its log entries, or only the sign-ins from it that worked. */
const logRoute = ({ network }: Network, onlySuccessful = false) => ({
  name: 'admin-log',
  query: {
    ip: network,
    ...(onlySuccessful && { type: 'auth:sign_in', outcome: 'success' }),
  },
});
</script>

<template>
  <p v-if="!networks.length" class="type-secondary">
    No network stands out in this time.
  </p>
  <AdminRows
    v-else
    :items="networks"
    :item-key="({ network }) => network"
    :columns="COLUMNS"
    :to="(item) => logRoute(item)"
  >
    <template #name="{ item }">{{ formatNetwork(item.network) }}</template>
    <template #cells="{ item }">
      <td>{{ item.country ?? '–' }}</td>
      <td data-numeric class="font-semibold">
        {{ formatNumber(item.failures) }}
      </td>
      <td data-numeric>{{ formatNumber(item.accounts) }}</td>
      <td data-numeric>
        <RouterLink
          v-if="item.successes"
          :to="logRoute(item, true)"
          class="underline underline-offset-2"
          title="Who signed in from it"
          >{{ formatNumber(item.successes) }}</RouterLink
        >
        <template v-else>0</template>
      </td>
      <td class="text-on-ghost-muted">
        <AdminTime :at="item.lastAttemptAt" />
      </td>
    </template>
    <template #summary="{ item }">
      <div>
        {{ plural(item.failures, 'failure') }} at
        {{ plural(item.accounts, 'account') }},
        <AdminLink v-if="item.successes" :to="logRoute(item, true)"
          >got in {{ plural(item.successes, 'time') }}</AdminLink
        >
        <template v-else>never got in</template>
      </div>
      <div>
        <template v-if="item.country">{{ item.country }}, </template>last
        attempt <AdminTime :at="item.lastAttemptAt" />
      </div>
    </template>
    <template #action="{ item }">
      <span v-if="item.blocked" class="px-3 type-secondary">Blocked</span>
      <BaseButton v-else surface size="sm" @click="emit('block', item.network)">
        Block
      </BaseButton>
    </template>
  </AdminRows>
</template>
