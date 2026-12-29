import { computed, shallowRef, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import type { Schedule, Timetable } from '@/modules/schedule/types';
import { timetableOn } from '@/modules/schedule/utils/timetables';
import { hasPastDays } from '@/modules/groups/utils/timetableStart';

/**
 * Which timetable is being edited, and from when on the changes to it hold.
 * That is only asked for today's timetable once days went by it: one that is
 * over or still ahead is changed as a whole.
 */
export function useTimetableEdit(
  schedule: Readonly<Ref<Schedule>>,
  today: Readonly<Ref<string>>,
) {
  const { t } = useI18n();
  const toast = useToast();

  const isCurrent = ({ id }: Timetable) =>
    timetableOn(schedule.value, today.value).id === id;

  const edited = shallowRef<Timetable | null>(null);
  let wasCurrent = false;

  function begin(timetable: Timetable) {
    edited.value = timetable;
    wasCurrent = isCurrent(timetable);
  }

  function end() {
    edited.value = null;
  }

  /** The timetable the question is about, while it is asked. */
  const asked = shallowRef<Timetable | null>(null);
  let settle: ((start: { startsOn: string | null } | null) => void) | undefined;

  /**
   * The day a new timetable starts on, or none to correct the timetable
   * itself, as without asking where the changes make no difference to any day
   * yet. Null if they cannot be saved or the question was closed.
   */
  async function askStart({ changesDays = true } = {}): Promise<{
    startsOn: string | null;
  } | null> {
    const timetable = edited.value;
    if (!timetable) return null;
    // Someone else saved meanwhile, or the next one started: these changes
    // would now rewrite the past and leave today as it is.
    if (wasCurrent && !isCurrent(timetable)) {
      toast.error(t('schedule.errors.timetable_replaced'));
      return null;
    }
    if (
      !changesDays ||
      !isCurrent(timetable) ||
      !hasPastDays(timetable, today.value)
    ) {
      return { startsOn: null };
    }
    asked.value = timetable;
    return new Promise((resolve) => {
      settle = resolve;
    });
  }

  function answer(startsOn: string | null) {
    asked.value = null;
    settle?.({ startsOn });
  }

  function cancel() {
    asked.value = null;
    settle?.(null);
  }

  return {
    edited,
    isEditing: computed(() => edited.value !== null),
    begin,
    end,
    asked,
    askStart,
    answer,
    cancel,
  };
}
