<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { ShieldBan, Trash2 } from '@lucide/vue';
import AdminNetworkBlockForm from '@/modules/admin/components/AdminNetworkBlockForm.vue';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import { useNetworkBlocks } from '@/modules/admin/composables/useNetworkBlocks';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { fmtDateTime } = useAdminFormat();
const {
  blocks,
  loading,
  failed,
  load,
  blocking,
  unblockingId,
  block,
  unblock,
} = useNetworkBlocks();

// A network handed over from the anomalies, to block with one more step.
const initialNetwork =
  typeof route.query.network === 'string' ? route.query.network : undefined;

async function submit(...args: Parameters<typeof block>) {
  const blocked = await block(...args);
  if (blocked && route.query.network !== undefined) {
    void router.replace({ name: 'admin-network-blocks' });
  }
  return blocked;
}
</script>

<template>
  <BasePageHeader>{{ t('admin.network_blocks.title') }}</BasePageHeader>
  <div class="flex flex-col gap-4">
    <p class="type-secondary">
      {{ t('admin.network_blocks.description') }}
    </p>
    <AdminNetworkBlockForm
      :initial-network="initialNetwork"
      :blocking="blocking"
      :submit="submit"
    />

    <BaseLoading v-if="loading" />
    <BaseLoadError v-else-if="failed" @retry="load">
      {{ t('admin.network_blocks.errors.load') }}
    </BaseLoadError>
    <BaseEmptyState v-else-if="!blocks.length" :icon="ShieldBan">
      {{ t('admin.network_blocks.empty') }}
    </BaseEmptyState>
    <BaseTableWrapper v-else>
      <table>
        <thead>
          <tr>
            <th>{{ t('admin.network_blocks.columns.network') }}</th>
            <th>{{ t('admin.network_blocks.columns.created') }}</th>
            <th>{{ t('admin.network_blocks.columns.expires') }}</th>
            <th>{{ t('admin.network_blocks.columns.created_by') }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in blocks" :key="item.id">
            <td class="font-mono select-all">{{ item.network }}</td>
            <td class="tabular-nums">{{ fmtDateTime(item.createdAt) }}</td>
            <td class="tabular-nums">
              {{
                item.expiresAt
                  ? fmtDateTime(item.expiresAt)
                  : t('admin.network_blocks.until_lifted')
              }}
            </td>
            <td class="truncate">
              {{ item.createdByEmail ?? t('common.unknown') }}
            </td>
            <td class="py-0! px-2! min-w-0!">
              <BaseIconButton
                :label="t('admin.network_blocks.actions.unblock')"
                size="sm"
                :icon="Trash2"
                :loading="unblockingId === item.id"
                @click="unblock(item)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </BaseTableWrapper>
  </div>
</template>
