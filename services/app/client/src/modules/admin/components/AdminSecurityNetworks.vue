<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Ban } from '@lucide/vue';
import type { SecurityAnomalies } from '@/modules/admin/types';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';

defineProps<{
  networks: SecurityAnomalies['networks'];
}>();

const emit = defineEmits<{
  (e: 'block', network: string): void;
}>();

const { t, n } = useI18n();
const { fmtDateTime } = useAdminFormat();
</script>

<template>
  <p v-if="!networks.length" class="m-0 text-sm text-on-ghost-muted">
    {{ t('admin.security.networks.empty') }}
  </p>
  <BaseTableWrapper v-else>
    <table>
      <thead>
        <tr>
          <th>{{ t('admin.network_blocks.columns.network') }}</th>
          <th>{{ t('admin.security.columns.failures') }}</th>
          <th>{{ t('admin.security.networks.columns.unknown_accounts') }}</th>
          <th>{{ t('admin.security.networks.columns.accounts') }}</th>
          <th>{{ t('admin.security.networks.columns.successes') }}</th>
          <th>{{ t('admin.security.columns.last_seen') }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="network in networks" :key="network.network">
          <td>
            <span class="block font-mono select-all">{{
              network.network
            }}</span>
            <span v-if="network.country" class="text-sm text-on-ghost-muted">
              {{ network.country }}
            </span>
          </td>
          <td class="tabular-nums font-semibold">{{ n(network.failures) }}</td>
          <td class="tabular-nums">{{ n(network.unknownAccounts) }}</td>
          <td class="tabular-nums">{{ n(network.accounts) }}</td>
          <td class="tabular-nums">{{ n(network.successes) }}</td>
          <td class="tabular-nums">{{ fmtDateTime(network.lastSeenAt) }}</td>
          <td class="py-0! px-2! min-w-0!">
            <span
              v-if="network.blocked"
              class="text-sm font-semibold text-danger"
            >
              {{ t('admin.security.networks.blocked') }}
            </span>
            <BaseTooltip
              v-else
              :content="t('admin.network_blocks.actions.block')"
              placement="bottom"
            >
              <BaseButton
                variant="ghost"
                size="sm"
                :icon="Ban"
                :aria-label="t('admin.network_blocks.actions.block')"
                @click="emit('block', network.network)"
              />
            </BaseTooltip>
          </td>
        </tr>
      </tbody>
    </table>
  </BaseTableWrapper>
</template>
