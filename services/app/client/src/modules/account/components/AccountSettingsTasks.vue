<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import type { UnitOption } from '@/common/components/BaseSelect.vue';
import type {
  ArchiveCheckedTasks,
  SolutionLength,
} from '@/modules/tasks/types';

const { t } = useI18n();
const { settings, updateSetting } = usePageSettings('tasks');

const ARCHIVE_CHECKED_OPTIONS: ArchiveCheckedTasks[] = [
  'always',
  'afterDueDate',
  'never',
];

const archiveCheckedOptions = computed<UnitOption[]>(() =>
  ARCHIVE_CHECKED_OPTIONS.map((value) => ({
    value,
    label: t(`account.settings.tasks.archive_checked.options.${value}`),
  })),
);

const SOLUTION_LENGTH_OPTIONS: SolutionLength[] = [
  'brief',
  'standard',
  'thorough',
];

const solutionLengthOptions = computed<UnitOption[]>(() =>
  SOLUTION_LENGTH_OPTIONS.map((value) => ({
    value,
    label: t(`account.settings.tasks.solution_length.options.${value}`),
  })),
);
</script>

<template>
  <div class="flex flex-col gap-8">
    <BaseSection :title="t('account.settings.tasks.archive')">
      <div class="list-bleed">
        <BaseList
          :label="t('account.settings.tasks.archive_checked.label')"
          :desc="t('account.settings.tasks.archive_checked.description')"
          select
          :separator="false"
          :model-value="settings.archiveChecked"
          :options="archiveCheckedOptions"
          @update:model-value="
            updateSetting('archiveChecked', $event as ArchiveCheckedTasks)
          "
        />
      </div>
    </BaseSection>

    <BaseSection :title="t('account.settings.tasks.solutions')">
      <div class="list-bleed">
        <BaseList
          :label="t('account.settings.tasks.solution_length.label')"
          :desc="
            t(
              `account.settings.tasks.solution_length.descriptions.${settings.solutionLength}`,
            )
          "
          select
          :separator="false"
          :model-value="settings.solutionLength"
          :options="solutionLengthOptions"
          @update:model-value="
            updateSetting('solutionLength', $event as SolutionLength)
          "
        />
      </div>
    </BaseSection>
  </div>
</template>
