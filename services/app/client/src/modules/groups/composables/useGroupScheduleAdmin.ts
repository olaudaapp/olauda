import { computed, type Ref } from 'vue';
import { useNow } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import { toastError } from '@/api/toastError';
import type { ScheduleConfigDto, ScheduleLessonDto } from '@/api/schema';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useToast } from '@/common/composables/useToast';
import { useGroupPageId } from './useGroupPageId';
import { useSession } from '@/modules/auth/composables/useSession';
import type { ScheduleDraft } from '@/modules/groups/types';
import type {
  AbWeeks,
  Lesson,
  Schedule,
  ScheduleBreaks,
  ScheduleConfig,
} from '@/modules/schedule/types';
import { isUuid } from '@/common/utils/uuid';
import { groupKeys } from '@/modules/groups/utils/groupQueries';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { wholeScheduleQuery } from '@/modules/schedule/utils/scheduleQueries';
import { lessonsUnder, timetableOn } from '@/modules/schedule/utils/timetables';
import { isoDate } from '@/common/utils/isoDate';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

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

/** What is left out stays as the timetable has it. */
export type SavedSchedule = Pick<ScheduleDraft, 'lessons' | 'config'> &
  Partial<Pick<ScheduleDraft, 'schoolDays' | 'abWeeks'>> & {
    /** The timetable that was changed. */
    timetableId: string;
    /** The first day of a new one in its place; none corrects it. */
    startsOn: string | null;
    /** The version of the schedule that was edited. */
    revision: number | undefined;
  };

const abWeeksPayload = (abWeeks: AbWeeks | null) => abWeeks && [...abWeeks];

/**
 * The group's weekly schedule, as admins edit it: the timetable with an id, or
 * else today's.
 */
export function useGroupScheduleAdmin(
  shownId?: Readonly<Ref<string | undefined>>,
) {
  const groupId = useGroupPageId();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { checkAuthStatus } = useSession();
  const confirmModal = useConfirmModal();
  const toast = useToast();

  const { placeholderSchedule } = useScheduleDisplay();
  const now = useNow({ interval: 60_000 });
  const today = computed(() => isoDate(now.value));

  const query = useQuery(wholeScheduleQuery(groupId));
  const schedule = computed<Schedule>(
    () => query.data.value ?? placeholderSchedule.value,
  );
  const timetable = computed(
    () =>
      schedule.value.timetables.find(({ id }) => id === shownId?.value) ??
      timetableOn(schedule.value, today.value),
  );
  const lessons = computed(() => lessonsUnder(schedule.value, timetable.value));
  const revision = computed(() => query.data.value?.revision);
  const abWeeks = computed<AbWeeks | null>(() =>
    timetable.value.hasAbWeeks ? schedule.value.abWeeks : null,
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
            timetableId: schedule.timetableId,
            startsOn: schedule.startsOn,
            revision: schedule.revision,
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

  /** The id of the timetable it is saved in; null after a failure, which is reported. */
  async function saveScheduleBatch(
    saved: SavedSchedule,
  ): Promise<string | null> {
    const isCurrent = () =>
      timetableOn(schedule.value, today.value).id === saved.timetableId;
    const wasCurrent = isCurrent();
    try {
      const { timetableId } = await save.mutateAsync(saved);
      return timetableId;
    } catch (error) {
      if (apiErrorCode(error) !== 'EDIT_CONFLICT') {
        toastError(error, t('schedule.errors.save'));
        return null;
      }
    }

    const isConfirmed = await confirmModal.ask({
      title: t('schedule.editor.confirm_replace.title'),
      content: t('schedule.editor.confirm_replace.description'),
      submitText: t('common.actions.save'),
      danger: true,
    });
    if (!isConfirmed) return null;
    await query.refetch();
    // Another one started in its place, so this would rewrite the past.
    if (wasCurrent && !isCurrent()) {
      toast.error(t('schedule.errors.timetable_replaced'));
      return null;
    }
    return saveScheduleBatch({ ...saved, revision: revision.value });
  }

  const move = useMutation({
    mutationFn: ({ id, startsOn }: { id: string; startsOn: string }) =>
      unwrap(
        api.PATCH('/groups/{group_id}/admin/schedule/timetables/{id}', {
          params: { path: { group_id: groupId, id } },
          body: { startsOn },
        }),
      ),
    onSuccess: reload,
  });

  /** Whether it starts on the day now; a failure is reported. */
  async function moveTimetable(id: string, startsOn: string): Promise<boolean> {
    try {
      await move.mutateAsync({ id, startsOn });
      return true;
    } catch (error) {
      toastError(error, t('schedule.errors.change_timetable_start'));
      return false;
    }
  }

  const removal = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/groups/{group_id}/admin/schedule/timetables/{id}', {
          params: { path: { group_id: groupId, id } },
        }),
      ),
    onSuccess: reload,
  });

  /** Whether it was deleted; a failure is reported. */
  async function deleteTimetable(id: string): Promise<boolean> {
    try {
      await removal.mutateAsync(id);
      return true;
    } catch (error) {
      toastError(error, t('schedule.errors.delete_timetable'));
      return false;
    }
  }

  return {
    schedule,
    today,
    /** The one shown, and what it has. */
    timetable,
    lessons,
    config: computed(() => timetable.value.config),
    schoolDays: computed(() => timetable.value.schoolDays),
    abWeeks,
    revision,
    moving: move.isPending,
    moveTimetable,
    deleteTimetable,
    loadingLessons: query.isPending,
    lessonsLoaded: query.isSuccess,
    lessonsLoadFailed: query.isLoadingError,
    loadLessons: () => void query.refetch(),
    savingScheduleConfig: save.isPending,
    saveScheduleBatch,
    saveTimes,
  };
}
