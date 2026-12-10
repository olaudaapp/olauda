<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Ban, Check, Trash2 } from '@lucide/vue';
import TaskPreview from '@/modules/tasks/components/TaskPreview.vue';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import { formatPercent } from '@/modules/admin/utils/metricFormat';
import type { AdminReport } from '@/modules/admin/types';

const props = defineProps<{
  report: AdminReport;
  /** A decision on it is on its way. */
  deciding?: boolean;
}>();

const emit = defineEmits<{
  (e: 'dismiss' | 'delete-content' | 'ban-author', report: AdminReport): void;
}>();

const { t, locale } = useI18n();
const { getCategoryLabel, getTypeLabel, getSubjectName, fmtDate } =
  useAdminFormat();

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
  <TaskPreview
    :title="report.itemTitle ?? ''"
    :description="report.itemDescription"
    :note="report.itemEditorNote"
    :attachments="report.itemAttachments"
  >
    <template #meta>
      <div
        class="text-on-ghost-muted text-base flex flex-wrap gap-x-1 items-center"
      >
        <template v-if="report.automatic">
          <span class="text-accent font-semibold">{{
            t('admin.reports.automatic')
          }}</span>
          <template v-if="report.screeningScore != null">
            <span>·</span>
            <span>{{
              t('admin.reports.score', {
                score: formatPercent(report.screeningScore * 100, locale),
              })
            }}</span>
          </template>
          <span>·</span>
        </template>
        <template v-if="report.contentDeleted">
          <span class="text-danger font-bold">{{
            t('admin.reports.deleted')
          }}</span>
          <span>·</span>
        </template>
        <template v-if="report.reportType === 'media'">
          <span>{{ t('admin.reports.media') }}</span>
        </template>
        <template v-else-if="report.reportType === 'note'">
          <span>{{ t('admin.reports.note') }}</span>
          <span>·</span>
          <span>{{
            getSubjectName(report.itemSubject, report.itemCourse)
          }}</span>
        </template>
        <template v-else>
          <span>{{ getCategoryLabel(report.itemCategory) }}</span>
          <template v-if="report.itemType">
            <span>·</span>
            <span>{{ getTypeLabel(report.itemType) }}</span>
          </template>
          <span>·</span>
          <span>{{
            getSubjectName(report.itemSubject, report.itemCourse)
          }}</span>
          <span>·</span>
          <span>{{ fmtDate(report.itemDueDate) }}</span>
        </template>
        <template v-if="report.groupName">
          <span>·</span>
          <span>{{ report.groupName }}</span>
        </template>
        <template v-if="report.creatorEmail">
          <span>·</span>
          <span>{{ report.creatorEmail }}</span>
          <span
            v-if="report.authorStanding === 'banned'"
            class="text-danger font-semibold"
            >{{ t('admin.reports.author_banned') }}</span
          >
        </template>
      </div>
    </template>

    <footer
      class="flex flex-col gap-2 pt-2 mt-2 border-t border-ghost-border text-base"
    >
      <div v-if="report.reason">
        <div class="text-on-ghost font-bold">
          {{ t('admin.reports.reason') }}
        </div>
        <div class="text-on-ghost-muted italic">"{{ report.reason }}"</div>
      </div>

      <div class="text-sm text-on-ghost-muted">
        {{
          report.automatic
            ? t('admin.reports.automatic_from', {
                date: fmtDate(report.reportedAt),
              })
            : t('admin.reports.from', {
                email: report.reporterEmail,
                date: fmtDate(report.reportedAt),
              })
        }}
      </div>
      <div v-if="decidedLine" class="text-sm text-on-ghost-muted">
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
</template>
