<script setup lang="ts">
import { computed } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import { Ban, Check, Trash2 } from '@lucide/vue';
import TaskPreview from '@/modules/tasks/components/TaskPreview.vue';
import AdminReportFile from '@/modules/admin/components/AdminReportFile.vue';
import AdminReportMeta from '@/modules/admin/components/AdminReportMeta.vue';
import AdminUserLink from '@/modules/admin/components/AdminUserLink.vue';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import type { AdminReport } from '@/modules/admin/types';

const props = defineProps<{
  report: AdminReport;
  /** A decision on it is on its way. */
  deciding?: boolean;
}>();

const emit = defineEmits<{
  (e: 'dismiss' | 'delete-content' | 'ban-author', report: AdminReport): void;
}>();

const { t } = useI18n();
const { fmtDate } = useAdminFormat();

/** Kept only until the report is decided. */
const reportedFile = computed(() =>
  props.report.reportType === 'media'
    ? props.report.itemAttachments[0]
    : undefined,
);

// A dismissed report is settled: its content stays. An upheld one can still
// be followed by the other action.
const canDeleteContent = computed(
  () => props.report.status !== 'dismissed' && !props.report.contentDeleted,
);
const canBanAuthor = computed(
  () =>
    props.report.status !== 'dismissed' &&
    props.report.authorStanding === 'member',
);

const decidedLine = computed(() => {
  const { status, decidedAt, decidedByEmail } = props.report;
  if (status === 'open' || !decidedAt) return null;
  const date = fmtDate(decidedAt);
  if (status === 'upheld') {
    return decidedByEmail
      ? t('admin.reports.upheld_by', { email: decidedByEmail, date })
      : t('admin.reports.upheld_on', { date });
  }
  return decidedByEmail
    ? t('admin.reports.dismissed_by', { email: decidedByEmail, date })
    : t('admin.reports.dismissed_on', { date });
});
</script>

<template>
  <div class="flex flex-col gap-3">
    <AdminReportFile v-if="reportedFile" :file="reportedFile" />

    <TaskPreview
      :title="report.itemTitle ?? ''"
      :description="report.itemDescription"
      :note="report.itemEditorNote"
      :attachments="reportedFile ? [] : report.itemAttachments"
    >
      <template #meta>
        <AdminReportMeta :report="report" />
      </template>

      <footer
        class="flex flex-col gap-2 pt-2 mt-2 border-t border-ghost-border text-base"
      >
        <div v-if="report.category || report.reason">
          <div class="text-on-ghost font-bold">
            {{ t('admin.reports.reason') }}
          </div>
          <div v-if="report.category" class="text-on-ghost">
            {{ t(`tasks.report.category.options.${report.category}`) }}
          </div>
          <div v-if="report.reason" class="text-on-ghost-muted italic">
            "{{ report.reason }}"
          </div>
        </div>

        <div class="type-secondary">
          <template v-if="report.automatic">
            {{
              t('admin.reports.automatic_from', {
                date: fmtDate(report.reportedAt),
              })
            }}
          </template>
          <i18n-t
            v-else-if="report.reporterEmail"
            scope="global"
            keypath="admin.reports.from"
            tag="span"
          >
            <template #email>
              <AdminUserLink
                :user-id="report.reportedBy"
                :email="report.reporterEmail"
              />
            </template>
            <template #date>{{ fmtDate(report.reportedAt) }}</template>
          </i18n-t>
          <template v-else>
            {{
              t('admin.reports.from_visitor', {
                date: fmtDate(report.reportedAt),
              })
            }}
          </template>
        </div>
        <div v-if="decidedLine" class="type-secondary">
          {{ decidedLine }}
        </div>

        <BaseRow
          v-if="report.status === 'open' || canDeleteContent || canBanAuthor"
          class="flex-wrap"
        >
          <BaseButton
            v-if="canDeleteContent"
            variant="ghost"
            :icon="Trash2"
            :disabled="deciding"
            @click="emit('delete-content', report)"
          >
            {{ t('admin.reports.actions.delete_content') }}
          </BaseButton>
          <BaseButton
            v-if="canBanAuthor"
            variant="ghost"
            :icon="Ban"
            :disabled="deciding"
            @click="emit('ban-author', report)"
          >
            {{ t('admin.reports.actions.ban_author') }}
          </BaseButton>
          <BaseButton
            v-if="report.status === 'open'"
            variant="ghost"
            :icon="Check"
            :disabled="deciding"
            @click="emit('dismiss', report)"
          >
            {{ t('admin.reports.actions.dismiss') }}
          </BaseButton>
        </BaseRow>
      </footer>
    </TaskPreview>
  </div>
</template>
