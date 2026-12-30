<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { courseLabel } from '@/modules/courses/utils/subjectLabels';
import { changeDayHeading } from '@/modules/groups/utils/scheduleChangeDays';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import type { SuggestedChanges } from '@/modules/schedule/types';
import {
  lessonsSlotRange,
  periodsLabel,
} from '@/modules/schedule/utils/lesson';
import { changedLesson } from '@/modules/schedule/utils/substitutions';
import {
  suggestedDays,
  type SuggestedDays,
} from '@/modules/schedule/utils/suggestedChanges';
import ScheduleChangeOutcome from './ScheduleChangeOutcome.vue';

/** What the schedule turns into once the suggested changes are entered. */
const props = defineProps<{ changes: SuggestedChanges }>();

const i18n = useI18n();
const { t, locale } = i18n;
const te = i18n.te.bind(i18n);
const { getDisplayName } = useScheduleDisplay();

const today = isoDate(new Date());

const rangeFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { dateStyle: 'long' }),
);

function headingOf({ startDate, endDate }: SuggestedDays) {
  return startDate === endDate
    ? changeDayHeading(startDate, today, locale.value)
    : {
        name: rangeFormat.value.formatRange(
          parseIsoDate(startDate),
          parseIsoDate(endDate),
        ),
        date: '',
      };
}

const days = computed(() =>
  suggestedDays(props.changes).map((day) => ({
    ...day,
    key: `${day.startDate}/${day.endDate}`,
    heading: headingOf(day),
    lessons: day.lessons.map((parallel) => {
      const [{ lesson: original, change }] = parallel;
      const lesson = changedLesson(original, change ?? {});
      return {
        original,
        lesson,
        name: getDisplayName(lesson),
        courses: parallel
          .flatMap(({ lesson: { courseName } }) => courseName ?? [])
          .map((course) => courseLabel(course, t, te))
          .join(', '),
        periods: periodsLabel(lessonsSlotRange([lesson]), t),
      };
    }),
  })),
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <section v-for="day in days" :key="day.key">
      <h4>
        {{ day.heading.name }}
        <span v-if="day.heading.date" class="font-medium text-on-ghost-muted">
          {{ day.heading.date }}
        </span>
      </h4>
      <div class="list-bleed [--list-inset:--spacing(4)]">
        <BaseList
          v-for="dayOff in day.daysOff"
          :key="dayOff.name"
          readonly
          :label="dayOff.name"
          :desc="t('schedule.days_off.no_school')"
          :separator="false"
        />
        <BaseList
          v-if="day.areShort"
          readonly
          :label="t('schedule.short_days.value')"
          :separator="false"
        />
        <BaseList
          v-for="(
            { lesson, original, name, courses, periods }, index
          ) in day.lessons"
          :key="lesson.id"
          readonly
          :value="periods"
          :separator="index < day.lessons.length - 1"
        >
          <template #label>
            {{ name }}
            <span v-if="courses" class="font-normal text-on-ghost-muted">
              {{ courses }}
            </span>
          </template>
          <template #desc>
            <ScheduleChangeOutcome :lesson="lesson" :original="original" />
          </template>
        </BaseList>
      </div>
    </section>
  </div>
</template>
