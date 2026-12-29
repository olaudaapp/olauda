<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { keptDaysOptions } from '@/modules/groups/utils/keptDays';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

const { t } = useI18n();
const confirmModal = useConfirmModal();
const { activeGroup, activeGroupType, checkPermission } = useGroups();
const canEdit = computed(() => checkPermission('edit_group_configuration'));
const { savingKeptDays, saveKeptDays } = useGroupGeneralSettings();

const keptDays = computed(() => activeGroup.value?.keptDays);
const options = computed(() =>
  keptDaysOptions(activeGroupType.value).map((days) => ({
    value: String(days),
    label: t(`groups.settings.kept_days.options.${days}`),
  })),
);

async function choose(value: string) {
  const days = Number(value);
  if (keptDays.value === undefined || days === keptDays.value) return;
  // What is older than that is gone within a day.
  if (days < keptDays.value) {
    const isConfirmed = await confirmModal.ask({
      title: t('groups.settings.kept_days.confirm_shorten.title'),
      content: t('groups.settings.kept_days.confirm_shorten.description', {
        period: t(`groups.settings.kept_days.options.${days}`),
      }),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (!isConfirmed) return;
  }
  await saveKeptDays(days);
}
</script>

<template>
  <BaseSection
    :title="t('groups.settings.kept_days.title')"
    :description="t('groups.settings.kept_days.description')"
  >
    <div class="list-bleed">
      <BaseList
        :label="t('groups.settings.kept_days.label')"
        select
        :separator="false"
        :readonly="!canEdit"
        :disabled="savingKeptDays"
        :options="options"
        :model-value="String(keptDays)"
        @update:model-value="choose"
      />
    </div>
  </BaseSection>
</template>
