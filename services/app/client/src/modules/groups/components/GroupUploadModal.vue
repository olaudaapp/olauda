<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ListTodo, GraduationCap, NotebookPen } from '@lucide/vue';
import type { FileDraftKind } from '@/api/schema';
import { useGroupUploadModal } from '@/modules/groups/stores/useGroupUploadModal';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';

const { t } = useI18n();
const review = useGroupUploadModal();
const icons = {
  assignment: ListTodo,
  exam: GraduationCap,
  note: NotebookPen,
};

function choose(kind: FileDraftKind) {
  review.close();
  review.payload?.choose(kind);
}
</script>

<template>
  <BaseModal
    v-if="review.payload"
    :open="review.isOpen"
    sheet
    @cancel="review.close"
  >
    <template #title>{{ t('groups.upload.title') }}</template>
    <template #content>
      <div class="flex flex-col gap-4">
        <div class="flex gap-2 overflow-x-auto">
          <div
            v-for="file in review.payload.files.value"
            :key="file.id"
            class="size-24 shrink-0 overflow-hidden rounded-xl bg-ghost-hover"
          >
            <TaskFileThumbnail :file="file" />
          </div>
        </div>
        <div
          v-if="review.payload.draft?.title"
          class="font-semibold break-words"
        >
          {{ review.payload.draft.title }}
        </div>
        <div class="flex flex-col gap-2">
          <BaseButton
            v-for="kind in review.payload.choices"
            :key="kind"
            :icon="icons[kind]"
            :variant="kind === review.payload.draft?.kind ? 'action' : 'ghost'"
            surface
            full
            form
            @click="choose(kind)"
          >
            {{
              kind === 'note'
                ? t('groups.upload.note')
                : t(`tasks.categories.${kind}`)
            }}
            <span
              v-if="kind === review.payload.draft?.kind"
              class="rounded-full bg-white/15 px-2 py-0.5 text-xs"
            >
              {{ t('groups.upload.suggested') }}
            </span>
          </BaseButton>
        </div>
      </div>
    </template>
  </BaseModal>
</template>
