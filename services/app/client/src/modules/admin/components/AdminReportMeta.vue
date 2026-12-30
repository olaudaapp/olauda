<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AdminUserLink from '@/modules/admin/components/AdminUserLink.vue';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import { formatPercent } from '@/modules/admin/utils/metricFormat';
import type { AdminReport } from '@/modules/admin/types';

defineProps<{ report: AdminReport }>();

const { t, locale } = useI18n();
const { getCategoryLabel, getTypeLabel, getSubjectName, fmtDate } =
  useAdminFormat();
</script>

<template>
  <div
    class="text-on-ghost-muted text-base flex flex-wrap gap-x-3 items-center"
  >
    <template v-if="report.automatic">
      <span class="text-accent font-semibold">{{
        t('admin.reports.automatic')
      }}</span>
      <span v-if="report.screeningScore != null">{{
        t('admin.reports.score', {
          score: formatPercent(report.screeningScore * 100, locale),
        })
      }}</span>
    </template>
    <span v-if="report.contentDeleted" class="text-danger font-bold">{{
      t('admin.reports.deleted')
    }}</span>
    <template v-if="report.reportType === 'media'">
      <span>{{ t('admin.reports.media') }}</span>
      <span v-if="report.itemSubject">{{
        getSubjectName(report.itemSubject, report.itemCourse)
      }}</span>
    </template>
    <template v-else-if="report.reportType === 'note'">
      <span>{{ t('admin.reports.note') }}</span>
      <span>{{ getSubjectName(report.itemSubject, report.itemCourse) }}</span>
    </template>
    <template v-else>
      <span>{{ getCategoryLabel(report.itemCategory) }}</span>
      <span v-if="report.itemType">{{ getTypeLabel(report.itemType) }}</span>
      <span>{{ getSubjectName(report.itemSubject, report.itemCourse) }}</span>
      <span>{{ fmtDate(report.itemDueDate) }}</span>
    </template>
    <span v-if="report.groupName">{{ report.groupName }}</span>
    <template v-if="report.creatorEmail">
      <AdminUserLink :user-id="report.authorId" :email="report.creatorEmail" />
      <span
        v-if="report.authorStanding === 'banned'"
        class="text-danger font-semibold"
        >{{ t('admin.reports.author_banned') }}</span
      >
    </template>
  </div>
</template>
