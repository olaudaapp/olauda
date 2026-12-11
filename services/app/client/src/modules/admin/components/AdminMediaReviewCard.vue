<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Check, Trash2 } from '@lucide/vue';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';
import TaskPreview from '@/modules/tasks/components/TaskPreview.vue';
import { downloadUrl } from '@/modules/tasks/utils/taskFiles';
import AdminReportMeta from '@/modules/admin/components/AdminReportMeta.vue';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import type { AdminReport } from '@/modules/admin/types';

const props = defineProps<{ report: AdminReport }>();

const emit = defineEmits<{
  (e: 'keep' | 'delete', report: AdminReport): void;
}>();

const { t } = useI18n();
const { fmtDate } = useAdminFormat();

// The flagged file is what the decision is about, so it leads the card at
// full width instead of sitting among the item's attachments.
const file = computed(() => props.report.itemAttachments[0]);
</script>

<template>
  <div class="flex flex-col gap-3">
    <a
      v-if="file"
      :href="downloadUrl(file)"
      target="_blank"
      rel="noopener noreferrer"
      class="block aspect-square overflow-hidden rounded-xl bg-black/[0.12]"
    >
      <img
        v-if="file.kind === 'image'"
        :src="file.url"
        class="size-full object-contain"
        loading="lazy"
        :alt="file.name ?? t('common.preview')"
      />
      <TaskFileThumbnail v-else :file="file" />
    </a>
    <p
      v-else
      class="flex aspect-square items-center justify-center rounded-xl bg-black/[0.12] p-4 text-center text-sm text-on-ghost-muted"
    >
      {{ t('admin.media_review.file_gone') }}
    </p>

    <TaskPreview
      :title="report.itemTitle ?? ''"
      :description="report.itemDescription"
      :note="report.itemEditorNote"
    >
      <template #meta>
        <AdminReportMeta :report="report" />
      </template>

      <footer
        class="flex flex-col gap-2 pt-2 mt-2 border-t border-ghost-border text-base"
      >
        <div class="text-sm text-on-ghost-muted">
          {{
            t('admin.reports.automatic_from', {
              date: fmtDate(report.reportedAt),
            })
          }}
        </div>
        <div class="grid grid-cols-2 gap-2">
          <BaseButton
            variant="ghost"
            surface
            size="sm"
            full
            :icon="Check"
            @click="emit('keep', report)"
          >
            {{ t('admin.media_review.actions.keep') }}
          </BaseButton>
          <BaseButton
            variant="ghost"
            surface
            size="sm"
            full
            :icon="Trash2"
            @click="emit('delete', report)"
          >
            {{ t('admin.media_review.actions.delete') }}
          </BaseButton>
        </div>
      </footer>
    </TaskPreview>
  </div>
</template>
