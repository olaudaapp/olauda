<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AdminOverviewActivity from '@/modules/admin/components/AdminOverviewActivity.vue';
import AdminOverviewBanner from '@/modules/admin/components/AdminOverviewBanner.vue';
import AdminOverviewCounts from '@/modules/admin/components/AdminOverviewCounts.vue';
import AdminOverviewStatus from '@/modules/admin/components/AdminOverviewStatus.vue';

const { t } = useI18n();
</script>

<template>
  <BasePageHeader>
    {{ t('admin.overview.title') }}
  </BasePageHeader>

  <div class="flex flex-col gap-8">
    <AdminOverviewBanner />

    <div class="flex flex-col gap-4">
      <AdminOverviewCounts />

      <AdminOverviewActivity />

      <AdminOverviewStatus />
    </div>
  </div>
</template>
