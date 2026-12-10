<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useEventListener } from '@vueuse/core';
import { Ban, Check, Eye, Trash2 } from '@lucide/vue';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';
import { downloadUrl } from '@/modules/tasks/utils/taskFiles';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import { formatPercent } from '@/modules/admin/utils/metricFormat';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { AdminReport } from '@/modules/admin/types';

const props = defineProps<{
  report: AdminReport;
  /** Files waiting for a decision, this one included. */
  remaining: number;
}>();

const emit = defineEmits<{
  (e: 'keep' | 'delete' | 'ban-author', report: AdminReport): void;
}>();

/** One key per decision, so a queue can be worked through without the mouse. */
const KEEP_KEY = '1';
const DELETE_KEY = '2';

const { t, locale } = useI18n();
const { fmtDateTime } = useAdminFormat();
const confirmModal = useConfirmModal();

// Flagged files may be explicit, so they stay blurred until asked for. The
// parent gives every file its own instance, so the next one starts blurred.
const revealed = ref(false);
const file = computed(() => props.report.itemAttachments[0]);

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    confirmModal.isOpen ||
    isTyping(event.target)
  ) {
    return;
  }
  if (event.key === KEEP_KEY) emit('keep', props.report);
  else if (event.key === DELETE_KEY) emit('delete', props.report);
  else return;
  event.preventDefault();
});
</script>

<template>
  <section class="flex flex-col gap-4">
    <p class="text-on-ghost-muted text-sm">
      {{ t('admin.media_review.remaining', remaining) }}
    </p>

    <div
      class="relative flex aspect-4/3 max-h-[60vh] items-center justify-center overflow-hidden rounded-xl bg-black/[0.12]"
    >
      <div
        class="flex h-full w-full items-center justify-center transition-[filter]"
        :class="revealed ? '' : 'blur-2xl'"
      >
        <img
          v-if="file?.kind === 'image'"
          :src="file.url"
          class="max-h-full max-w-full object-contain"
          :alt="file.name ?? t('common.preview')"
        />
        <a
          v-else-if="file"
          :href="downloadUrl(file)"
          target="_blank"
          rel="noopener noreferrer"
          class="block h-full w-full"
        >
          <TaskFileThumbnail :file="file" />
        </a>
        <p v-else class="text-on-ghost-muted">
          {{ t('admin.media_review.file_gone') }}
        </p>
      </div>
      <BaseButton
        v-if="file && !revealed"
        class="absolute!"
        variant="ghost"
        surface
        :icon="Eye"
        @click="revealed = true"
      >
        {{ t('admin.media_review.actions.show_file') }}
      </BaseButton>
    </div>

    <div class="flex flex-col gap-1 text-base">
      <div class="flex flex-wrap items-center gap-x-1 text-on-ghost-muted">
        <span
          v-if="report.screeningScore != null"
          class="text-accent font-semibold"
          >{{
            t('admin.reports.score', {
              score: formatPercent(report.screeningScore * 100, locale),
            })
          }}</span
        >
        <template v-if="report.itemTitle">
          <span>·</span>
          <span class="min-w-0 truncate">{{ report.itemTitle }}</span>
        </template>
        <template v-if="report.groupName">
          <span>·</span>
          <span>{{ report.groupName }}</span>
        </template>
      </div>
      <div class="text-sm text-on-ghost-muted">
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
        <span
          v-if="report.authorStanding === 'banned'"
          class="text-danger font-semibold"
          >· {{ t('admin.reports.author_banned') }}</span
        >
      </div>
    </div>

    <BaseRow class="flex-wrap">
      <BaseButton
        variant="ghost"
        surface
        :icon="Check"
        @click="emit('keep', report)"
      >
        {{ t('admin.media_review.actions.keep') }}
        <BaseKbd>{{ KEEP_KEY }}</BaseKbd>
      </BaseButton>
      <BaseButton
        variant="ghost"
        surface
        :icon="Trash2"
        @click="emit('delete', report)"
      >
        {{ t('admin.media_review.actions.delete') }}
        <BaseKbd>{{ DELETE_KEY }}</BaseKbd>
      </BaseButton>
      <BaseButton
        v-if="report.authorStanding === 'member'"
        variant="ghost"
        :icon="Ban"
        @click="emit('ban-author', report)"
      >
        {{ t('admin.reports.actions.ban_author') }}
      </BaseButton>
    </BaseRow>
  </section>
</template>
