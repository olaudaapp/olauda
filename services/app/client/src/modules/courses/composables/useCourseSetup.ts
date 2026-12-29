import { computed, shallowRef, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { Enrollment } from './useCourseSelection';
import { useGroupSubjects } from './useGroupSubjects';
import { wholeScheduleQuery } from '@/modules/schedule/utils/scheduleQueries';
import {
  lessonsUnder,
  scheduleOfGroup,
} from '@/modules/schedule/utils/timetables';
import {
  courseLevelsOf,
  coursesAtLevel,
  initialCourseLevels,
  withPickedLevels,
  type CourseLevel,
} from '@/modules/courses/utils/courseLevels';
import {
  createCourseResolver,
  initialCoursePicks,
  pruneCoursePicks,
  type CourseCandidates,
  type CoursePicks,
} from '@/modules/courses/utils/courseResolution';
import { inScheduleOrder } from '@/modules/courses/utils/scheduleOrder';

/**
 * An Abitur member's course choice: a level per subject first, then the exact
 * course wherever a level leaves more than one, picked in the timetable.
 * Pre-fills from saved enrollments when editing existing choices.
 */
export function useCourseSetup(groupId: string) {
  const userStore = useUserStore();
  const { findGroup } = useGroups();

  const { courseSubjects: subjects, loaded: subjectsLoaded } =
    useGroupSubjects(groupId);

  const levelOptions = computed(
    () =>
      new Map(
        subjects.value.map((subject) => [subject.id, courseLevelsOf(subject)]),
      ),
  );

  const pickedLevels = shallowRef<Record<string, CourseLevel | null>>({});

  /** What the member chose, over what is saved or goes without saying. */
  const levels = computed<Record<string, CourseLevel | null>>({
    get: () =>
      withPickedLevels(
        initialCourseLevels(
          subjects.value,
          levelOptions.value,
          userStore.user?.courses ?? [],
          findGroup(groupId)?.courseSetup === 'done',
        ),
        levelOptions.value,
        pickedLevels.value,
      ),
    set: (next) => {
      const changed = Object.entries(next).filter(
        ([subjectId, level]) => level !== levels.value[subjectId],
      );
      pickedLevels.value = {
        ...pickedLevels.value,
        ...Object.fromEntries(changed),
      };
    },
  });

  /** A subject offering a single level has it settled without asking. */
  const levelChoiceSubjects = computed(() =>
    subjects.value.filter(
      (subject) => (levelOptions.value.get(subject.id)?.length ?? 0) > 1,
    ),
  );

  const hasAllLevels = computed(() =>
    subjects.value.every((subject) => levels.value[subject.id] != null),
  );

  const candidates = computed<CourseCandidates>(
    () =>
      new Map(
        subjects.value.flatMap((subject) => {
          const level = levels.value[subject.id];
          const courseIds = level
            ? coursesAtLevel(subject, level).map((course) => course.id)
            : [];
          return courseIds.length > 0 ? [[subject.id, courseIds]] : [];
        }),
      ),
  );

  /** Some level leaves more than one course, so the timetable has to tell. */
  const needsLessonChoice = computed(() =>
    [...candidates.value.values()].some((courseIds) => courseIds.length > 1),
  );

  /*
   * The whole group's lessons, since the member's own schedule hides the
   * courses not yet taken. Only an Abitur group picks courses in it.
   */
  const timetable = useQuery(
    computed(() => ({
      ...wholeScheduleQuery(groupId),
      enabled: findGroup(groupId)?.groupType === 'abitur',
    })),
  );
  const schedule = computed(
    () => timetable.data.value ?? scheduleOfGroup(findGroup(groupId)),
  );
  /** The last one, as courses are picked for what is coming. */
  const lastTimetable = computed(() => schedule.value.timetables.at(-1)!);
  const lessons = computed(() =>
    lessonsUnder(schedule.value, lastTimetable.value),
  );
  const loadingLessons = computed(
    () => timetable.isFetching.value && !timetable.data.value,
  );
  /** Why the timetable is missing, until it loads. */
  const lessonsError = computed(() =>
    timetable.data.value ? null : timetable.error.value,
  );

  function retryLessons() {
    void timetable.refetch();
  }

  const scheduleConfig = computed(() => lastTimetable.value.config);

  const resolver = computed(() =>
    createCourseResolver(candidates.value, lessons.value),
  );
  const picks = shallowRef<CoursePicks>(new Map());
  let picksInitialized = false;

  // Saved courses are matched against both, so neither may be missing.
  watch(
    [() => timetable.isSuccess.value && subjectsLoaded.value, resolver],
    ([loaded, currentResolver]) => {
      if (!loaded) return;
      if (!picksInitialized) {
        picks.value = initialCoursePicks(
          currentResolver,
          candidates.value,
          userStore.user?.courses ?? [],
        );
        picksInitialized = true;
      } else {
        picks.value = pruneCoursePicks(picks.value, candidates.value);
      }
    },
    { immediate: true },
  );

  const resolution = computed(() => resolver.value.resolve(picks.value));

  function toggleCourse(courseId: string) {
    picks.value = resolver.value.togglePick(
      resolution.value,
      picks.value,
      courseId,
    );
  }

  const canToggleCourse = (courseId: string) =>
    resolver.value.isPickable(resolution.value, courseId);

  /*
   * Lessons of a subject nobody picks a course in concern everyone, and so do
   * course-less lessons of a subject the member takes. Course lessons show
   * only while the member could still attend that course.
   */
  const setupLessons = computed(() => {
    const courseSubjectIds = new Set(
      subjects.value.map((subject) => subject.id),
    );
    return lessons.value.filter(({ subjectId, courseId }) => {
      if (courseId && resolver.value.subjectOf.has(courseId)) return true;
      if (!subjectId || !courseSubjectIds.has(subjectId)) return true;
      return !courseId && candidates.value.has(subjectId);
    });
  });

  const enrollments = computed<Enrollment[]>(() =>
    [...resolution.value.chosen].map(([subjectId, courseId]) => ({
      subjectId,
      courseId,
    })),
  );

  /** Subjects the member takes whose course is still undecided. */
  const openSubjects = computed(() =>
    inScheduleOrder(
      subjects.value.filter(
        (subject) =>
          candidates.value.has(subject.id) &&
          !resolution.value.chosen.has(subject.id),
      ),
      candidates.value,
      resolution.value.states,
      lessons.value,
    ),
  );

  return {
    levelOptions,
    levelChoiceSubjects,
    levels,
    hasAllLevels,
    needsLessonChoice,
    loadingLessons,
    lessonsError,
    retryLessons,
    scheduleConfig,
    setupLessons,
    resolution,
    toggleCourse,
    canToggleCourse,
    enrollments,
    openSubjects,
  };
}
