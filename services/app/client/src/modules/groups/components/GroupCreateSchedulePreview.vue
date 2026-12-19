<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ImportedScheduleDto } from '@/api/schema';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import { importedTimetable } from '@/modules/groups/utils/importedSchedule';
import GroupSettingsScheduleEditor from './GroupSettingsScheduleEditor.vue';

const props = defineProps<{ schedule: ImportedScheduleDto }>();
defineEmits<{
  openGroup: [];
  openSettings: [tab: 'schedule' | 'subjects'];
}>();

const i18n = useI18n();
const { t, locale } = i18n;
const te = i18n.te.bind(i18n);

const timetable = computed(() => importedTimetable(props.schedule));
const subjects = computed(() =>
  timetable.value.subjects
    .map((name) => ({ name, label: subjectLabel(name, t, te) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale.value)),
);
</script>

<template>
  <div class="flex flex-col gap-6 xl:flex-row xl:items-start">
    <section
      class="isolate min-w-0 flex-1 [--header-height:--spacing(7.5)]"
      :aria-label="t('schedule.title')"
    >
      <GroupSettingsScheduleEditor
        :lessons="timetable.lessons"
        :schedule-config="timetable.config"
        :initial-day="timetable.firstDay"
        in-modal
      />
    </section>

    <section class="flex flex-col gap-3 xl:sticky xl:top-7.5 xl:w-48 xl:pt-3">
      <h4>{{ t('courses.subject_list.title') }}</h4>
      <ul
        class="grid grid-cols-2 gap-x-3 gap-y-2 text-sm text-on-ghost xs:grid-cols-3 md:grid-cols-4 xl:grid-cols-1"
      >
        <li
          v-for="subject in subjects"
          :key="subject.name"
          class="wrap-anywhere"
        >
          {{ subject.label }}
        </li>
      </ul>
    </section>
  </div>

  <div
    class="sticky -bottom-4 z-10 mt-4 -mb-4 flex flex-col gap-2 border-t border-ghost-border bg-canvas py-3 md:flex-row md:items-center md:justify-between"
  >
    <div class="flex items-center justify-evenly gap-1">
      <BaseButton
        type="button"
        class="max-md:shrink! max-md:px-2! max-md:whitespace-normal!"
        @click="$emit('openSettings', 'schedule')"
      >
        {{ t('groups.create.schedule_step.actions.edit_schedule') }}
      </BaseButton>
      <BaseButton
        type="button"
        class="max-md:shrink! max-md:px-2! max-md:whitespace-normal!"
        @click="$emit('openSettings', 'subjects')"
      >
        {{ t('groups.create.schedule_step.actions.edit_subjects') }}
      </BaseButton>
    </div>
    <BaseButton type="button" variant="action" form @click="$emit('openGroup')">
      {{ t('groups.create.schedule_step.actions.open_group') }}
    </BaseButton>
  </div>
</template>
