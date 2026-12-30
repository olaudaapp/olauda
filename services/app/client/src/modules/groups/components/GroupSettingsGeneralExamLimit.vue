<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePendingChoice } from '@/modules/groups/composables/usePendingChoice';

defineProps<{
  /** How many written exams a day the limit allows. */
  limit: number;
  separator?: boolean;
}>();

const { t } = useI18n();
const { activeGroup, checkPermission } = useGroups();
const canEdit = computed(() => checkPermission('edit_group_configuration'));
const { savingExamLimit, saveExamLimit } = useGroupGeneralSettings();

const limitsExams = computed(() => activeGroup.value?.examLimit != null);
const { shown, choose } = usePendingChoice(limitsExams, saveExamLimit);
</script>

<template>
  <BaseList
    :label="t('groups.settings.exam_limit.label', limit)"
    :desc="t('groups.settings.exam_limit.description')"
    toggle
    :separator="separator"
    :checked="shown"
    :disabled="!canEdit || savingExamLimit"
    @update:checked="void choose($event)"
  />
</template>
