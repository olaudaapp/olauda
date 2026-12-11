<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Check, Trash2 } from '@lucide/vue';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';
import { downloadUrl } from '@/modules/tasks/utils/taskFiles';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import { formatPercent } from '@/modules/admin/utils/metricFormat';
import type { AdminReport } from '@/modules/admin/types';

const props = defineProps<{ report: AdminReport }>();

const emit = defineEmits<{
  (e: 'keep' | 'delete', report: AdminReport): void;
}>();

const { t, locale } = useI18n();
const { fmtDateTime } = useAdminFormat();

const file = computed(() => props.report.itemAttachments[0]);
</script>

<template>
  <article class="flex flex-col gap-3">
    <div
      class="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-black/[0.12]"
    >
      <img
        v-if="file?.kind === 'image'"
        :src="file.url"
        class="size-full object-contain"
        loading="lazy"
        :alt="file.name ?? t('common.preview')"
      />
      <a
        v-else-if="file"
        :href="downloadUrl(file)"
        target="_blank"
        rel="noopener noreferrer"
        class="block size-full"
      >
        <TaskFileThumbnail :file="file" />
      </a>
      <p v-else class="p-4 text-center text-sm text-on-ghost-muted">
        {{ t('admin.media_review.file_gone') }}
      </p>
    </div>

    <div class="flex min-w-0 flex-col gap-0.5 text-sm text-on-ghost-muted">
      <div class="flex min-w-0 items-center gap-x-1">
        <span
          v-if="report.screeningScore != null"
          class="shrink-0 font-semibold text-accent"
          >{{
            t('admin.reports.score', {
              score: formatPercent(report.screeningScore * 100, locale),
            })
          }}</span
        >
        <template v-if="report.groupName">
          <span v-if="report.screeningScore != null">·</span>
          <span class="truncate">{{ report.groupName }}</span>
        </template>
      </div>
      <p v-if="report.itemTitle" class="truncate">{{ report.itemTitle }}</p>
      <p class="truncate">
        {{
          report.creatorEmail
            ? t('admin.media_review.uploaded_by', {
                email: report.creatorEmail,
                date: fmtDateTime(report.reportedAt),
              })
            : t('admin.media_review.uploaded_on', {
                date: fmtDateTime(report.reportedAt),
              })
        }}
      </p>
      <p
        v-if="report.authorStanding === 'banned'"
        class="font-semibold text-danger"
      >
        {{ t('admin.reports.author_banned') }}
      </p>
    </div>

    <div class="mt-auto grid grid-cols-2 gap-2">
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
  </article>
</template>
