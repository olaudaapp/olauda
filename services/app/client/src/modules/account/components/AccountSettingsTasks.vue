<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import type { HelpSection } from '@/common/types';
import type { UnitOption } from '@/common/components/BaseSelect.vue';
import type {
  ArchiveCheckedTasks,
  SolutionLength,
} from '@/modules/tasks/types';

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const tm = i18n.tm.bind(i18n);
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
    <BaseHelpSummary
      :title="t('tasks.help.title')"
      :description="t('tasks.help.description')"
      :sections="tm('tasks.help.sections') as HelpSection[]"
    />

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
