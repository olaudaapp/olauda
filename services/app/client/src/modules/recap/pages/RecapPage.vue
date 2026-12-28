<script setup lang="ts">
import {
  computed,
  nextTick,
  onActivated,
  reactive,
  ref,
  useId,
  watch,
} from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useMutation } from '@tanstack/vue-query';
import { useTimeoutFn } from '@vueuse/core';
import { useCardEntrance } from '@/common/composables/useCardEntrance';
import { collapseHeight } from '@/common/utils/collapse';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { saveRecapDays } from '@/modules/home/utils/suggestionQueries';
import RecapDay from '@/modules/recap/components/RecapDay.vue';
import RecapDayPicker from '@/modules/recap/components/RecapDayPicker.vue';
import { useRecap } from '@/modules/recap/composables/useRecap';
import { useRecapCalendar } from '@/modules/recap/composables/useRecapCalendar';
import { useRecapSelection } from '@/modules/recap/composables/useRecapSelection';
import { lastRecapDay, recapDaysOf } from '@/modules/recap/utils/recapDays';
import { useSchedule } from '@/modules/schedule/composables/useSchedule';
import {
  mondayOf,
  parseIsoDate,
  weekdayOf,
  weeksBetween,
} from '@/modules/schedule/utils/weekday';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';
import { provideTasks } from '@/modules/tasks/composables/useTasks';

const { t } = useI18n();
const router = useRouter();
const groupId = useGroupPageId();
const questionId = useId();

const { dismissedItems } = provideTasks({
  tab: 'all',
  type: '',
  showOldEntries: false,
  allCourses: false,
  subject: '',
  hideChecked: false,
});

// The schedule counts weeks from the one it is opened in.
const firstMonday = mondayOf(new Date());
const weekOf = (date: string) =>
  weeksBetween(firstMonday, mondayOf(parseIsoDate(date)));

/*
 * What a lesson gave is often added days later, up to the course's next lesson
 * two weeks on, so those weeks tell which lesson a task is from.
 */
const weeksToKnow = (dates: readonly string[]) =>
  dates.flatMap((date) => [0, 1, 2].map((later) => weekOf(date) + later));

// Those of the link from the start, so what is known already shows at once.
const neededWeeks = ref(weeksToKnow(recapDaysOf(useRoute().query.days)));
const schedule = useSchedule(undefined, { otherWeeks: neededWeeks });
const { now } = schedule;

const {
  calendar,
  isRecapDay,
  loading: loadingCalendar,
} = useRecapCalendar(schedule);

const hasLessonsOn = (date: string) =>
  schedule
    .scheduleOfWeek(weekOf(date))
    .dayEndMinutesByDay.get(weekdayOf(parseIsoDate(date))) != null;

const { days, toggle } = useRecapSelection(
  isRecapDay,
  computed(() =>
    loadingCalendar.value
      ? undefined
      : lastRecapDay(calendar.value, hasLessonsOn),
  ),
);

watch(days, (current) => {
  neededWeeks.value = weeksToKnow(current);
});

/**
 * The recap has archived tasks too, but one archived right here goes away as
 * it does in the task list. Checking one off may archive it as well, and that
 * keeps its place.
 */
const archivedHere = reactive(new Set<string>());
function isPutAway(taskId: string) {
  return archivedHere.has(taskId) && dismissedItems.has(taskId);
}

const {
  recap,
  loading: loadingRecap,
  isDayLoading,
  loadErrors,
} = useRecap(days, schedule, isPutAway);
const loading = computed(() => loadingCalendar.value || loadingRecap.value);

/** Long enough that a day tapped by mistake doesn't count. */
const CAUGHT_UP_AFTER_MS = 2_000;
const { mutate: saveCaughtUp } = useMutation({
  mutationFn: () => saveRecapDays(groupId, days.value),
});
const { start: startCatchingUp, stop: stopCatchingUp } = useTimeoutFn(
  () => saveCaughtUp(),
  CAUGHT_UP_AFTER_MS,
  { immediate: false },
);
watch(
  days,
  (current) => {
    if (current.length > 0) startCatchingUp();
    else stopCatchingUp();
  },
  { immediate: true },
);

function leave() {
  if (router.options.history.state.back) router.back();
  else void router.push({ name: 'group-schedule', params: { groupId } });
}

/*
 * Whoever catches up opens one note or task after the other, so stepping back
 * returns to where the page was left. A lesson keeps it alive beneath; from
 * anywhere else it starts anew, at the place the router left with its address.
 */
const address = window.history.state as { scroll?: { top: number } } | null;
let scrollTop = address?.scroll?.top ?? 0;
onBeforeRouteLeave(() => {
  scrollTop = window.scrollY;
});
const restoreScroll = () =>
  window.scrollTo({ top: scrollTop, behavior: 'instant' });
onActivated(restoreScroll);

const isComplete = computed(
  () => !loading.value && !days.value.some(isDayLoading),
);
// Until then, the page may be too short to be scrolled that far.
if (!isComplete.value) {
  watch(isComplete, () => nextTick(restoreScroll), { once: true });
}

const { isEntering, handleEntranceEnd } = useCardEntrance(
  computed(() => [...days.value]),
  loading,
);

const SKELETON_ROWS = 6;
</script>

<template>
  <div class="flex flex-1 flex-col px-4 pt-0 pb-4">
    <div class="mx-auto flex w-full max-w-192 flex-1 flex-col">
      <BaseDetailHeader @back="leave" />

      <header class="mb-4 flex flex-col gap-1">
        <h1>{{ t('recap.title') }}</h1>
        <p :id="questionId" class="m-0 text-on-ghost-muted">
          {{ t('recap.days_missed') }}
        </p>
      </header>

      <RecapDayPicker
        class="mb-8 max-w-md"
        :aria-labelledby="questionId"
        :days="days"
        :now="now"
        :is-available="isRecapDay"
        @toggle="toggle"
      />

      <BaseLoadError
        v-for="{ text, retry } in loadErrors"
        :key="text"
        class="mb-4"
        @retry="retry"
      >
        {{ text }}
      </BaseLoadError>

      <div v-if="loading" class="flex flex-col gap-4" aria-busy="true">
        <BaseSkeleton width="[45%]" height="24px" />
        <BaseSkeleton
          v-for="row in SKELETON_ROWS"
          :key="row"
          width="[70%]"
          height="20px"
        />
      </div>
      <TransitionGroup
        v-else
        tag="div"
        :css="false"
        class="flex flex-col"
        @leave="(el, done) => collapseHeight(el as HTMLElement, done)"
      >
        <RecapDay
          v-for="day in recap"
          :key="day.date"
          :class="{ 'animate-enter': isEntering(day.date) }"
          :day="day"
          :loading="isDayLoading(day.date)"
          @archive-task="(id) => archivedHere.add(id)"
          @animationend="handleEntranceEnd($event, day.date)"
        />
      </TransitionGroup>
    </div>

    <TaskDialogs />
  </div>
</template>
