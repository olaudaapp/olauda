<script setup lang="ts">
import { minutesOfDay } from '@/common/utils/timeOfDay';
import { computed, onMounted, ref, watch } from 'vue';
import {
  onBeforeRouteUpdate,
  useRoute,
  useRouter,
  type RouteLocationRaw,
} from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useNow } from '@vueuse/core';
import { useStepBack } from '@/common/composables/useStepBack';
import { provideImpliedCourses } from '@/modules/courses/composables/useImpliedCourse';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupCreateContext } from '@/modules/groups/composables/useGroupCreateContext';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import {
  lessonWeekKey,
  lessonWeekKeyOfNote,
} from '@/modules/notes/utils/noteLessons';
import { useScheduleLesson } from '@/modules/schedule/composables/useScheduleLesson';
import {
  lessonNotePrefill,
  lessonTaskPrefill,
} from '@/modules/schedule/utils/lessonPrefill';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';

import ScheduleChangeModal from '@/modules/schedule/components/ScheduleChangeModal.vue';
import ScheduleLessonSummary from '@/modules/schedule/components/ScheduleLessonSummary.vue';
import ScheduleLessonTasks from '@/modules/schedule/components/ScheduleLessonTasks.vue';
import ScheduleLessonNotes from '@/modules/schedule/components/ScheduleLessonNotes.vue';
import { lessonMinutes } from '@/modules/schedule/utils/slotTimes';
import { isoDate } from '@/common/utils/isoDate';
import { scheduledLessonId } from '@/modules/schedule/utils/lesson';

const props = defineProps<{ embedded?: boolean }>();
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const groupId = useGroupPageId();
provideImpliedCourses(groupId);

// Followed only while the page is shown, not as it leaves for another route.
const date = ref(String(route.params.date));
const lessonId = ref(String(route.params.lessonId));
const fromChanges = ref(route.query.from === 'changes');
onBeforeRouteUpdate((to) => {
  if (props.embedded || !to.params.lessonId) return;
  date.value = String(to.params.date);
  lessonId.value = String(to.params.lessonId);
  fromChanges.value = to.query.from === 'changes';
});

const {
  weekStart,
  loading,
  loadError,
  retrySchedule,
  changesFailed,
  retrySubstitutions,
  getDisplayName,
  lesson,
  lessonDate,
  dayLessons,
  dayHeading,
  times,
  time,
  scheduledLesson,
  scheduledDayHeading,
  existingChange,
  changesLoaded,
} = useScheduleLesson(date, lessonId, fromChanges);

const scheduleRoute = (): RouteLocationRaw => ({
  name: 'group-schedule',
  params: { groupId },
  query: { date: lessonDate.value ?? date.value },
});

function goToSchedule() {
  void router.push(scheduleRoute());
}

const stepBack = useStepBack(scheduleRoute);
function leave() {
  if (props.embedded && !fromChanges.value) goToSchedule();
  else stepBack();
}

// A change can move the lesson to another day, which its URL then follows.
watch(lessonDate, (actualDate) => {
  if (actualDate && actualDate !== date.value) {
    void router.replace({
      ...scheduleLessonRoute(groupId, actualDate, lessonId.value),
      query: route.query,
    });
  }
});

const { checkPermission } = useGroups();
const canManageScheduleChanges = computed(() =>
  checkPermission('manage_schedule_changes'),
);

const isChanging = ref(false);

const NOW_INTERVAL_MS = 60_000;

/*
 * What comes next leads: the tasks due in a lesson still ahead, what was
 * written down in one that has begun — once notes actually exist, so an empty
 * placeholder never pushes due tasks down.
 */
const noteLibrary = useNoteLibrary(groupId);
const now = useNow({ interval: NOW_INTERVAL_MS });
const hasBegun = computed(() => {
  if (!lesson.value || !lessonDate.value || !times.value) return false;
  const current = now.value;
  const today = isoDate(current);
  if (lessonDate.value !== today) return lessonDate.value < today;
  const start = lessonMinutes(times.value, lesson.value).start;
  return start <= minutesOfDay(current);
});
const promoteNotes = computed(() => {
  if (!hasBegun.value || !lesson.value || !lessonDate.value) return false;
  const key = lessonWeekKey(scheduledLessonId(lesson.value), lessonDate.value);
  return noteLibrary.notes.value.some(
    (note) => lessonWeekKeyOfNote(note) === key,
  );
});

// Every navigation resets the title, also one that only moves the lesson.
watch(
  [lesson, () => route.fullPath],
  ([shownLesson]) => {
    if (shownLesson && route.name === 'group-schedule-lesson') {
      document.title = `${getDisplayName(shownLesson)} | Olauda`;
    }
  },
  { immediate: true },
);

onMounted(() => {
  if (!props.embedded) window.scrollTo({ top: 0, behavior: 'instant' });
});

useGroupCreateContext({
  task: () => {
    const shown = lesson.value;
    const shownDate = lessonDate.value;
    if (!shown || !shownDate) return {};
    const defaults = lessonTaskPrefill(shown, shownDate);
    return defaults ? { ...defaults, onScreen: true } : {};
  },
  note: () => {
    const shown = lesson.value;
    const shownDate = lessonDate.value;
    if (!shown || !shownDate) return {};
    const prefill = lessonNotePrefill(shown, shownDate);
    return prefill ? { prefill, onScreen: true } : {};
  },
});
</script>

<template>
  <div class="page-body">
    <div class="page-column">
      <BaseDetailHeader :embedded="embedded" @back="leave">
        <template v-if="canManageScheduleChanges && lesson" #actions>
          <BaseButton
            variant="glass"
            :disabled="!changesLoaded"
            @click="isChanging = true"
          >
            {{
              existingChange
                ? t('schedule.actions.edit_change')
                : t('schedule.actions.add_change')
            }}
          </BaseButton>
        </template>
      </BaseDetailHeader>

      <BaseLoadError
        v-if="changesFailed && lesson"
        class="mb-4"
        @retry="retrySubstitutions"
      >
        {{ t('schedule.errors.load_changes') }}
      </BaseLoadError>

      <div v-if="lesson && lessonDate && times" class="flex flex-col gap-8">
        <ScheduleLessonSummary
          class="order-0"
          :lesson="lesson"
          :day-heading="dayHeading"
          :time="time"
          :get-display-name="getDisplayName"
        />

        <ScheduleLessonNotes
          v-if="!lesson.isDalton"
          :lesson="lesson"
          :date="lessonDate"
          :class="promoteNotes ? 'order-1' : 'order-3'"
        />

        <ScheduleLessonTasks
          class="order-2"
          :lesson="lesson"
          :date="lessonDate"
          :day-lessons="dayLessons"
          :times="times"
          :has-begun="hasBegun"
        />
      </div>

      <BaseLoadError v-else-if="loadError" @retry="retrySchedule">
        {{ t('schedule.errors.load') }}
      </BaseLoadError>

      <BaseEmptyState
        v-else-if="!loading"
        :message="t('schedule.lesson.not_found.description')"
        :primary-label="t('schedule.actions.back_to_schedule')"
        class="flex-1"
        :primary-action="goToSchedule"
      >
        {{ t('schedule.lesson.not_found.title') }}
      </BaseEmptyState>

      <div v-else class="flex flex-col gap-3" aria-busy="true">
        <BaseSkeleton width="[50%]" height="32px" class="mb-2" />
        <BaseSkeleton width="[45%]" height="20px" />
        <BaseSkeleton width="[35%]" height="20px" />
        <BaseSkeleton width="[20%]" height="20px" />
      </div>
    </div>

    <ScheduleChangeModal
      v-if="canManageScheduleChanges"
      :lesson="isChanging ? scheduledLesson : null"
      :change="existingChange"
      :week-start="weekStart"
      :day-label="scheduledDayHeading"
      :course-id="lesson?.courseId"
      @close="isChanging = false"
      @saved="isChanging = false"
    />
  </div>
</template>
