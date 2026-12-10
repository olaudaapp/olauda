<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { SecurityAnomalies } from '@/modules/admin/types';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';

defineProps<{
  accounts: SecurityAnomalies['accounts'];
}>();

const { t, n } = useI18n();
const { fmtDateTime } = useAdminFormat();
</script>

<template>
  <p v-if="!accounts.length" class="m-0 text-sm text-on-ghost-muted">
    {{ t('admin.security.accounts.empty') }}
  </p>
  <BaseTableWrapper v-else>
    <table>
      <thead>
        <tr>
          <th>{{ t('admin.security.accounts.columns.account') }}</th>
          <th>{{ t('admin.security.columns.failures') }}</th>
          <th>{{ t('admin.security.accounts.columns.addresses') }}</th>
          <th>{{ t('admin.security.accounts.columns.lockouts') }}</th>
          <th>{{ t('admin.security.columns.last_seen') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="account in accounts" :key="account.userId">
          <td class="truncate">
            <BaseLink
              :to="{ name: 'admin-user', params: { userId: account.userId } }"
            >
              {{ account.email ?? t('admin.security.accounts.deleted') }}
            </BaseLink>
          </td>
          <td class="tabular-nums font-semibold">{{ n(account.failures) }}</td>
          <td class="tabular-nums">{{ n(account.addresses) }}</td>
          <td class="tabular-nums">{{ n(account.lockouts) }}</td>
          <td class="tabular-nums">{{ fmtDateTime(account.lastSeenAt) }}</td>
        </tr>
      </tbody>
    </table>
  </BaseTableWrapper>
</template>
