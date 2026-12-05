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

    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.tasks.list') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          toggle
          :separator="false"
          :checked="settings.groupByDueDate"
          @update:checked="updateSetting('groupByDueDate', $event)"
        >
          <template #label>
            {{ t('account.settings.tasks.group_by_due_date.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.tasks.group_by_due_date.description') }}
          </template>
        </BaseList>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.tasks.archive') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          select
          :model-value="settings.archiveChecked"
          :options="archiveCheckedOptions"
          :title="t('account.settings.tasks.archive_checked.label')"
          @update:model-value="
            updateSetting('archiveChecked', $event as ArchiveCheckedTasks)
          "
        >
          <template #label>
            {{ t('account.settings.tasks.archive_checked.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.tasks.archive_checked.description') }}
          </template>
        </BaseList>

        <BaseList
          toggle
          :separator="false"
          :checked="settings.archiveOtherCoursesPastDue"
          @update:checked="updateSetting('archiveOtherCoursesPastDue', $event)"
        >
          <template #label>
            {{ t('account.settings.tasks.archive_other_courses.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.tasks.archive_other_courses.description') }}
          </template>
        </BaseList>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.tasks.solutions') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          select
          :separator="false"
          :model-value="settings.solutionLength"
          :options="solutionLengthOptions"
          :title="t('account.settings.tasks.solution_length.label')"
          @update:model-value="
            updateSetting('solutionLength', $event as SolutionLength)
          "
        >
          <template #label>
            {{ t('account.settings.tasks.solution_length.label') }}
          </template>
          <template #desc>
            {{
              t(
                `account.settings.tasks.solution_length.descriptions.${settings.solutionLength}`,
              )
            }}
          </template>
        </BaseList>
      </div>
    </section>
  </div>
</template>
