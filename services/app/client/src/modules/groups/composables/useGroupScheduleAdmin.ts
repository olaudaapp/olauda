import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { ScheduleConfigDto, ScheduleLessonDto } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useGroupPageId } from './useGroupPageId';
import { useSession } from '@/modules/auth/composables/useSession';
import type { ScheduleDraft } from '@/modules/groups/types';
import type {
  AbWeeks,
  Lesson,
  ScheduleBreaks,
  ScheduleConfig,
  Timetable,
} from '@/modules/schedule/types';
import { isUuid } from '@/common/utils/uuid';
import { groupKeys } from '@/modules/groups/utils/groupQueries';
import { timetableQuery } from '@/modules/schedule/utils/scheduleQueries';

function scheduleLessonPayload(lesson: Lesson): ScheduleLessonDto {
  const isDalton = lesson.isDalton === true;
  return {
    // Lessons drafted in the editor carry a temporary id the server never saw.
    ...(isUuid(lesson.id) ? { id: lesson.id } : {}),
    day: Number(lesson.day),
    slot: Number(lesson.slot),
    duration: Number(lesson.duration),
    room: lesson.room?.trim() || null,
    subjectId: isDalton ? null : (lesson.subjectId ?? null),
    courseId: isDalton ? null : (lesson.courseId ?? null),
    isDalton,
    abWeek: lesson.abWeek ?? null,
  };
}

function scheduleConfigPayload(config: ScheduleConfig): ScheduleConfigDto {
  const dayBreaks = Object.entries(config.dayBreaks).filter(
    (entry): entry is [string, ScheduleBreaks] => entry[1] !== undefined,
  );
  return { ...config, dayBreaks: Object.fromEntries(dayBreaks) };
}

/** What is left out stays as the group has it. */
type SavedSchedule = Pick<ScheduleDraft, 'lessons' | 'config'> &
  Partial<Pick<ScheduleDraft, 'schoolDays' | 'abWeeks'>>;

const abWeeksPayload = (abWeeks: AbWeeks | null) => abWeeks && [...abWeeks];

/** The group's weekly schedule, as admins edit it. */
export function useGroupScheduleAdmin() {
  const groupId = useGroupPageId();
  const { t } = useI18n();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { checkAuthStatus } = useSession();

  const query = useQuery(timetableQuery(groupId));
  const lessons = computed<Lesson[]>(() => query.data.value?.lessons ?? []);
  const abWeeks = computed<AbWeeks | null>(
    () => query.data.value?.abWeeks ?? null,
  );

  // The session's group list carries the school days and their layout.
  const reload = () =>
    Promise.all([
      checkAuthStatus(),
      queryClient.invalidateQueries({
        queryKey: groupKeys.topic(groupId, 'schedule'),
      }),
    ]);

  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t('schedule.errors.load')),
  );

  const save = useMutation({
    mutationFn: (schedule: SavedSchedule) =>
      unwrap(
        api.PUT('/groups/{group_id}/admin/schedule', {
          params: { path: { group_id: groupId } },
          body: {
            lessons: schedule.lessons.map(scheduleLessonPayload),
            scheduleConfig: scheduleConfigPayload(schedule.config),
            ...(schedule.schoolDays && {
              schoolDays: [...schedule.schoolDays],
            }),
            ...(schedule.abWeeks !== undefined && {
              abWeeks: abWeeksPayload(schedule.abWeeks),
            }),
          },
        }),
      ),
    onSuccess: reload,
  });

  const saveTimesOnly = useMutation({
    mutationFn: ({
      config,
      schoolDays,
      abWeeks,
    }: Omit<ScheduleDraft, 'lessons'>) =>
      unwrap(
        api.PUT('/groups/{group_id}/admin/schedule/times', {
          params: { path: { group_id: groupId } },
          body: {
            scheduleConfig: scheduleConfigPayload(config),
            schoolDays: [...schoolDays],
            // Not known yet which week is which, they are asked for again.
            abWeeks: abWeeks?.length ? abWeeksPayload(abWeeks) : null,
          },
        }),
      ),
    onSuccess: reload,
  });

  /**
   * Keeps the times of a schedule without lessons, for its setup to go on from
   * there another time. Fails silently, since they are saved with the lessons
   * again.
   */
  function saveTimes(times: Omit<ScheduleDraft, 'lessons'>) {
    saveTimesOnly.mutate(times);
  }

  async function saveScheduleBatch(schedule: SavedSchedule): Promise<boolean> {
    try {
      await save.mutateAsync(schedule);
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, t('schedule.errors.save')));
      return false;
    }
  }

  return {
    lessons,
    abWeeks,
    timetable: computed<Timetable>(() => ({
      lessons: lessons.value,
      abWeeks: abWeeks.value,
    })),
    loadingLessons: query.isPending,
    lessonsLoaded: query.isSuccess,
    lessonsLoadFailed: query.isLoadingError,
    loadLessons: () => void query.refetch(),
    savingScheduleConfig: save.isPending,
    saveScheduleBatch,
    saveTimes,
  };
}
