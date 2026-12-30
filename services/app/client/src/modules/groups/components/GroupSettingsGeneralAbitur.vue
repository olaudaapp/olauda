<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useCourseTypeNames } from '@/modules/courses/composables/useCourseTypeNames';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePendingChoice } from '@/modules/groups/composables/usePendingChoice';
import type { GroupType } from '@/modules/groups/types';
import { keptDaysOptions } from '@/modules/groups/utils/keptDays';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

defineProps<{ separator?: boolean }>();

const { t } = useI18n();
const confirmModal = useConfirmModal();
const { activeGroup, activeGroupType, checkPermission } = useGroups();
const canEdit = computed(() => checkPermission('edit_group_configuration'));
const { savingGroupType, saveGroupType } = useGroupGeneralSettings();
const { typeHint } = useCourseTypeNames(useGroupPageId());

const { shown: shownType, choose } = usePendingChoice(
  activeGroupType,
  changeGroupType,
);

/** What a type that keeps tasks for less time than now deletes. */
function deletedBy(target: GroupType): string[] {
  const longest = Math.max(...keptDaysOptions(target));
  return (activeGroup.value?.keptDays ?? 0) > longest
    ? [
        t('groups.settings.kept_days.confirm_shorten.description', {
          period: t(`groups.settings.kept_days.options.${longest}`),
        }),
      ]
    : [];
}

async function changeGroupType(target: GroupType): Promise<boolean> {
  const change = target === 'abitur' ? 'confirm_turn_on' : 'confirm_turn_off';
  const deleted = deletedBy(target);
  const isConfirmed = await confirmModal.ask({
    title: t(`groups.settings.abitur.${change}.title`),
    content: [
      t(`groups.settings.abitur.${change}.description`, {
        basic: typeHint('gk'),
        advanced: typeHint('lk'),
      }),
      ...deleted,
    ].join(' '),
    submitText: t('common.actions.save'),
    danger: deleted.length > 0,
  });
  return isConfirmed && saveGroupType(target);
}
</script>

<template>
  <BaseList
    :label="t('groups.settings.abitur.label')"
    :desc="t('groups.settings.abitur.description')"
    toggle
    :separator="separator"
    :checked="shownType === 'abitur'"
    :disabled="!canEdit || savingGroupType"
    @update:checked="void choose($event ? 'abitur' : 'regular')"
  />
</template>
