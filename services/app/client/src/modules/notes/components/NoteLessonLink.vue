<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { CalendarDays, ChevronRight } from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { scheduleQuery } from '@/modules/schedule/utils/scheduleQueries';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import { lessonsSlotRange } from '@/modules/schedule/utils/lesson';
import {
  formatMinuteRange,
  lessonMinutes,
  scheduleConfigOrDefault,
} from '@/modules/schedule/utils/slotTimes';
import { lessonDay } from '@/modules/notes/utils/noteLessons';
import { useNoteDay } from '@/modules/notes/composables/useNoteDay';

const props = defineProps<{
  groupId: string;
  /** Gone once the lesson left the schedule; its date stays. */
  lessonId: string | null;
  /** YYYY-MM-DD */
  date: string;
}>();

const { t } = useI18n();
const { findGroup } = useGroups();
const { formatDay } = useNoteDay();

const { data: schedule } = useQuery(
  computed(() => ({
    ...scheduleQuery(props.groupId),
    enabled: !!props.lessonId,
  })),
);

/** The weekly lesson, for its period; its changes of that week are left out. */
const lesson = computed(() =>
  schedule.value?.lessons.find(({ id }) => id === props.lessonId),
);

const when = computed(() => {
  if (!lesson.value) return null;
  const { firstSlot, lastSlot } = lessonsSlotRange([lesson.value]);
  const period =
    firstSlot === lastSlot
      ? t('schedule.period', { slot: firstSlot })
      : t('schedule.periods', { first: firstSlot, last: lastSlot });
  const config = scheduleConfigOrDefault(
    findGroup(props.groupId)?.scheduleConfig,
  );
  return `${period} · ${formatMinuteRange(lessonMinutes(config, lesson.value))}`;
});

const day = computed(() => formatDay(lessonDay(props)));
</script>

<template>
  <component
    :is="lessonId ? 'RouterLink' : 'div'"
    v-wave="!!lessonId"
    :to="lessonId ? scheduleLessonRoute(groupId, date, lessonId) : undefined"
    class="flex items-center gap-3 rounded-xl border border-ghost-border bg-surface px-4 py-3 text-on-ghost outline-none transition-[background-color] duration-(--duration-hover) ease-(--ease-hover)"
    :class="
      lessonId &&
      '[@media(hover:hover)]:hover:bg-surface-highlight active:bg-surface-highlight focus-visible:shadow-focus-ring'
    "
  >
    <CalendarDays :size="20" class="shrink-0 text-on-ghost-muted" />
    <div class="flex min-w-0 flex-1 flex-col">
      <span class="font-medium">
        {{ t('notes.lesson.from', { day }) }}
      </span>
      <span
        v-if="when"
        class="truncate text-sm text-on-ghost-muted tabular-nums"
      >
        {{ when }}
      </span>
    </div>
    <ChevronRight
      v-if="lessonId"
      :size="20"
      class="shrink-0 text-on-ghost-muted"
      aria-hidden="true"
    />
  </component>
</template>
