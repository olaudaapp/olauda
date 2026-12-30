<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import type { EditableScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import type { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import type { LessonFormTarget } from '@/modules/groups/types';
import GroupSettingsScheduleLessonForm from './GroupSettingsScheduleLessonForm.vue';

/** A lesson of a schedule being edited, as a page of its own on small screens. */
const props = defineProps<{
  target: LessonFormTarget;
  draft: EditableScheduleDraft;
  subjectAdmin: ReturnType<typeof useSubjectAdmin>;
}>();

const emit = defineEmits<{
  done: [];
  remove: [id: string];
  /** Another lesson at the same time, which takes this one's place. */
  open: [target: LessonFormTarget];
}>();

const { t } = useI18n();

const title = props.target.id
  ? 'schedule.editor.edit_lesson'
  : 'schedule.editor.new_lesson';
useHeaderOverlay(() => ({ title: t(title), back: () => emit('done') }));
</script>

<template>
  <div class="form-column">
    <GroupSettingsScheduleLessonForm
      :target="target"
      :draft="draft"
      :subject-admin="subjectAdmin"
      @remove="(id) => emit('remove', id)"
      @open="(other) => emit('open', other)"
    />

    <BaseStickyActions>
      <BaseButton form variant="action" @click="emit('done')">
        {{ t('common.actions.done') }}
      </BaseButton>
    </BaseStickyActions>
  </div>
</template>
