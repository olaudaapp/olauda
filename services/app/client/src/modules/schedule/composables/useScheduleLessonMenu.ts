import { computed, onDeactivated, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { menuAnchor, type MenuAnchor } from '@/common/utils/menuAnchor';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useTaskPermissions } from '@/modules/tasks/composables/useTaskPermissions';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import type {
  Lesson,
  ScheduleLessonMenuAction,
} from '@/modules/schedule/types';
import { lessonSubjectId } from '@/modules/schedule/utils/lesson';
import {
  lessonNotePrefill,
  lessonTaskPrefill,
} from '@/modules/schedule/utils/lessonPrefill';
import { pageOf } from '@/modules/schedule/utils/schedulePages';
import { isoDate } from '@/modules/schedule/utils/weekday';
import type { useSchedule } from './useSchedule';
import { useScheduleLessonChange } from './useScheduleLessonChange';

type ScheduleOfLessonMenu = Pick<
  ReturnType<typeof useSchedule>,
  | 'lessons'
  | 'days'
  | 'dateOfPage'
  | 'getDisplayName'
  | 'substitutionsOf'
  | 'substitutionsLoadedFor'
  | 'weekKeyOf'
  | 'formatDayHeading'
>;

interface LessonMenuTarget {
  lesson: Lesson;
  week: number;
}

/**
 * State and actions for a schedule lesson's context menu: adding a task or
 * note prefilled with that lesson, or entering a schedule change for it.
 */
export function useScheduleLessonMenu(schedule: ScheduleOfLessonMenu) {
  const route = useRoute();
  const groupId = useGroupPageId();
  const { checkPermission } = useGroups();
  const { canCreate: canCreateTask } = useTaskPermissions(groupId);
  const { canCreate: canCreateNote } = useNotePermissions(groupId);
  const taskFormModal = useTaskFormModal();
  const noteFormModal = useNoteFormModal();

  const canManageScheduleChanges = computed(() =>
    checkPermission('manage_schedule_changes'),
  );

  const canAddTask = (lesson: Lesson) =>
    canCreateTask.value && !lesson.cancelled;

  const canAddNote = (lesson: Lesson) =>
    canCreateNote.value &&
    !lesson.cancelled &&
    !lesson.isDalton &&
    !!lessonSubjectId(lesson);

  const hasLessonMenu = (lesson: Lesson) =>
    canAddTask(lesson) || canAddNote(lesson) || canManageScheduleChanges.value;

  const isMenuOpen = ref(false);
  const menuTarget = ref<LessonMenuTarget | null>(null);
  const menuPosition = ref<MenuAnchor | null>(null);

  function openLessonMenu(lesson: Lesson, week: number, event: MouseEvent) {
    if (!hasLessonMenu(lesson)) return;
    menuTarget.value = { lesson, week };
    menuPosition.value = menuAnchor(event);
    isMenuOpen.value = true;
  }

  function closeLessonMenu() {
    isMenuOpen.value = false;
  }

  watch(
    () => route.fullPath,
    () => closeLessonMenu(),
  );
  onDeactivated(closeLessonMenu);

  const changing = ref<LessonMenuTarget | null>(null);
  const {
    weekStart: changingWeekStart,
    scheduledLesson: changingLesson,
    scheduledDayHeading: changingDayHeading,
    existingChange: changingExistingChange,
  } = useScheduleLessonChange(
    schedule,
    () => changing.value?.lesson ?? null,
    () => changing.value?.week ?? 0,
  );

  function closeChange() {
    changing.value = null;
  }

  function onLessonMenuAction(action: ScheduleLessonMenuAction) {
    const target = menuTarget.value;
    closeLessonMenu();
    if (!target) return;

    const date = isoDate(
      schedule.dateOfPage(
        pageOf(target.week, schedule.days.indexOf(target.lesson.day)),
      ),
    );

    if (action === 'addTask') {
      if (!canCreateTask.value) return;
      const defaults = lessonTaskPrefill(target.lesson, date);
      if (!defaults) return;
      taskFormModal.openNew(groupId, {
        ...defaults,
        local: true,
        confirm: true,
      });
      return;
    }

    if (action === 'addNote') {
      if (!canCreateNote.value) return;
      const prefill = lessonNotePrefill(target.lesson, date);
      if (!prefill) return;
      noteFormModal.openNew(groupId, {
        prefill,
        local: true,
        confirm: true,
      });
      return;
    }

    if (action === 'change') {
      if (
        !canManageScheduleChanges.value ||
        !schedule.substitutionsLoadedFor(target.week)
      ) {
        return;
      }
      changing.value = target;
    }
  }

  const hasExistingChange = (lesson: Lesson, week: number) => {
    const scheduledId = lesson._originalId ?? lesson.id;
    return schedule
      .substitutionsOf(week)
      .some((sub) => sub.lessonId === scheduledId);
  };

  const menuProps = computed(() => {
    const target = menuTarget.value;
    return {
      open: isMenuOpen.value,
      anchor: menuPosition.value,
      title: target ? schedule.getDisplayName(target.lesson) : undefined,
      canAddTask: !!target && canAddTask(target.lesson),
      canAddNote: !!target && canAddNote(target.lesson),
      canChange: canManageScheduleChanges.value,
      hasChange: !!target && hasExistingChange(target.lesson, target.week),
      changeDisabled: !target || !schedule.substitutionsLoadedFor(target.week),
    };
  });

  const changeProps = computed(() => ({
    lesson: changingLesson.value,
    change: changingExistingChange.value,
    weekStart: changingWeekStart.value,
    dayLabel: changingDayHeading.value,
  }));

  return {
    hasLessonMenu,
    openLessonMenu,
    closeLessonMenu,
    onLessonMenuAction,
    menuProps,
    canManageScheduleChanges,
    changeProps,
    closeChange,
  };
}
