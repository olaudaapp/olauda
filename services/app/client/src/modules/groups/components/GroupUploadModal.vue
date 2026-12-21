<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ListTodo, GraduationCap, NotebookPen } from '@lucide/vue';
import type { FileDraftKind } from '@/api/schema';
import { useGroupUploadModal } from '@/modules/groups/stores/useGroupUploadModal';
import { computed, onUnmounted, ref } from 'vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { draftChoices } from '@/modules/groups/utils/fileDraft';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { isImageFile } from '@/modules/tasks/utils/acceptedFiles';
import GroupSelect from './GroupSelect.vue';

const props = defineProps<{ groupId: string; files: File[] }>();
const { userGroups, findGroup } = useGroups();
const note = useNoteFormModal();
const task = useTaskFormModal();
const groupId = ref(props.groupId);
const choices = computed(() =>
  draftChoices(findGroup(groupId.value)?.effectivePermissions ?? []),
);
const previews = props.files.map((file) =>
  isImageFile(file) ? URL.createObjectURL(file) : '',
);
onUnmounted(() =>
  previews.forEach((url) => {
    if (url) URL.revokeObjectURL(url);
  }),
);

const { t } = useI18n();
const review = useGroupUploadModal();
const icons = {
  assignment: ListTodo,
  exam: GraduationCap,
  note: NotebookPen,
};

function choose(kind: FileDraftKind) {
  if (!choices.value.includes(kind)) return;
  const options = {
    local: true,
    confirm: true,
    prefill: { sharedFiles: props.files },
  };
  review.close();
  if (kind === 'note') note.openNew(groupId.value, options);
  else task.openNew(groupId.value, { ...options, category: kind });
}
</script>

<template>
  <BaseModal :open="review.isOpen" sheet @cancel="review.close">
    <template #title>{{ t('groups.upload.title') }}</template>
    <template #content>
      <div class="flex flex-col gap-4">
        <div class="flex gap-2 overflow-x-auto">
          <div
            v-for="(file, index) in files"
            :key="index"
            class="size-24 shrink-0 overflow-hidden rounded-xl bg-ghost-hover"
          >
            <img
              v-if="previews[index]"
              :src="previews[index]"
              :alt="file.name"
              class="size-full object-cover"
            />
            <span v-else class="block p-2 text-xs break-all">{{
              file.name
            }}</span>
          </div>
        </div>
        <GroupSelect
          v-if="userGroups.length > 1"
          v-model="groupId"
          :permission="['create_items', 'create_notes']"
          full
        />
        <div class="flex flex-col gap-2">
          <BaseButton
            v-for="kind in choices"
            :key="kind"
            :icon="icons[kind]"
            variant="ghost"
            surface
            full
            form
            @click="choose(kind)"
          >
            {{
              kind === 'note' ? t('notes.kind') : t(`tasks.categories.${kind}`)
            }}
          </BaseButton>
        </div>
      </div>
    </template>
  </BaseModal>
</template>
