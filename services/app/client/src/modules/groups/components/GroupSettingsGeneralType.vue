<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePendingChoice } from '@/modules/groups/composables/usePendingChoice';
import { keptDaysOptions } from '@/modules/groups/utils/keptDays';
import GroupTypeRadioGroup from './GroupTypeRadioGroup.vue';
import type { GroupType } from '@/modules/groups/types';

const confirmModal = useConfirmModal();
const { t } = useI18n();
const { activeGroup, activeGroupType, checkPermission } = useGroups();
const canEditConfiguration = computed(() =>
  checkPermission('edit_group_configuration'),
);

const { savingGroupType, saveGroupType } = useGroupGeneralSettings();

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

function pickGroupType(target: GroupType) {
  if (target !== activeGroupType.value) void choose(target);
}

async function changeGroupType(target: GroupType): Promise<boolean> {
  const deleted = deletedBy(target);
  const isConfirmed = await confirmModal.ask({
    title: t('groups.settings.type.confirm_change.title'),
    content: [
      t(`groups.settings.type.confirm_change.description_${target}`),
      ...deleted,
    ].join(' '),
    submitText: t('common.actions.save'),
    danger: deleted.length > 0,
  });
  return isConfirmed && saveGroupType(target);
}
</script>

<template>
  <div class="flex flex-col gap-4 max-w-form">
    <p class="type-prose">
      {{ t('groups.settings.type.description') }}
    </p>
    <p v-if="!canEditConfiguration" class="text-base">
      {{ t('groups.settings.no_permission') }}
    </p>

    <GroupTypeRadioGroup
      :model-value="shownType"
      :disabled="!canEditConfiguration || savingGroupType"
      @update:model-value="pickGroupType"
    />
  </div>
</template>
