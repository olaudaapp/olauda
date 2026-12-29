<script setup lang="ts">
import { watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import { useSubjectForm } from '@/modules/groups/composables/useSubjectForm';
import GroupSettingsSubjectsFields from './GroupSettingsSubjectsFields.vue';

const props = defineProps<{
  open: boolean;
  subjectAdmin: ReturnType<typeof useSubjectAdmin>;
}>();
const emit = defineEmits<{ close: [] }>();

const { t } = useI18n();
const { activeGroupDaltonEnabled } = useGroups();
const { saving, createSubject } = props.subjectAdmin;
const form = useSubjectForm();
const { storedName } = form.namePicker;

watch(
  () => props.open,
  (open) => {
    if (open) form.reset();
  },
);

async function create() {
  const created = await createSubject(
    storedName.value,
    form.category.value,
    activeGroupDaltonEnabled.value && form.isDalton.value,
  );
  if (created) emit('close');
}
</script>

<template>
  <BaseModal
    :title="t('courses.subject.new')"
    :submit-text="t('common.actions.add')"
    :open="open"
    :submit="create"
    :loading="saving"
    :requirement="!!storedName"
    header-actions
    @cancel="emit('close')"
  >
    <template #content>
      <GroupSettingsSubjectsFields
        id="new-subject"
        :form="form"
        is-new
        :disabled="saving"
      />
    </template>
  </BaseModal>
</template>
