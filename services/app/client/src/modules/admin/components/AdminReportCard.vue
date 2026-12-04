<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Trash2 } from '@lucide/vue';
import TaskPreview from '@/modules/tasks/components/TaskPreview.vue';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import type { AdminReport } from '@/modules/admin/types';

defineProps<{
  report: AdminReport;
}>();

const emit = defineEmits<{
  (e: 'delete', id: string): void;
}>();

const { t } = useI18n();
const { getCategoryLabel, getTypeLabel, getSubjectName, fmtDate } =
  useAdminFormat();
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
        <span v-if="report.automatic" class="text-accent font-semibold">{{
          t('admin.reports.automatic')
        }}</span>
        <span v-if="report.automatic && report.contentDeleted">·</span>
        <span v-if="report.contentDeleted" class="text-danger font-bold">{{
          t('admin.reports.deleted')
        }}</span>
        <template v-if="report.reportType === 'media'">
          <span v-if="report.automatic || report.contentDeleted">·</span>
          <span>{{ t('admin.reports.media') }}</span>
          <template v-if="report.creatorEmail">
            <span>·</span>
            <span>{{ report.creatorEmail }}</span>
          </template>
        </template>
        <template v-else-if="report.reportType === 'note'">
          <span v-if="report.automatic || report.contentDeleted">·</span>
          <span>{{ t('admin.reports.note') }}</span>
          <span>·</span>
          <span>{{
            getSubjectName(report.itemSubject, report.itemCourse)
          }}</span>
          <template v-if="report.creatorEmail">
            <span>·</span>
            <span>{{ report.creatorEmail }}</span>
          </template>
        </template>
        <template v-else-if="report.itemCategory">
          <span v-if="report.automatic || report.contentDeleted">·</span>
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
          <template v-if="report.creatorEmail">
            <span>·</span>
            <span>{{ report.creatorEmail }}</span>
          </template>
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

      <BaseRow>
        <BaseButton
          variant="ghost"
          :icon="Trash2"
          @click="emit('delete', report.id)"
        >
          {{ t('admin.reports.actions.delete') }}
        </BaseButton>
      </BaseRow>
    </footer>
  </TaskPreview>
</template>
