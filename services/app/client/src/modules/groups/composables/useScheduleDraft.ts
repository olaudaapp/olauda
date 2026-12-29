import { computed, ref, shallowRef } from 'vue';
import { cloneFnJSON, useManualRefHistory } from '@vueuse/core';
import type { ScheduleDraft } from '@/modules/groups/types';
import {
  sameLesson,
  withLessonDays,
} from '@/modules/groups/utils/draftLessons';
import type { AbWeeks, Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { sameTimes } from '@/modules/schedule/utils/breaks';
import { lessonLastSlot } from '@/modules/schedule/utils/lesson';
import { scheduleConfigOrDefault } from '@/modules/schedule/utils/slotTimes';
import { DEFAULT_SCHOOL_DAYS } from '@/modules/schedule/utils/weekday';

const MAX_UNDO_STEPS = 50;

export type EditableScheduleDraft = ReturnType<typeof useScheduleDraft>;

/**
 * A schedule being edited, its lessons and the times of its day alike; nothing
 * is saved by it. A form changes it as it is filled in, and all it changed
 * until `finishEdit` is one step to undo; every other change is a step of its
 * own.
 */
export function useScheduleDraft() {
  const draft = ref<ScheduleDraft>({
    lessons: [],
    config: scheduleConfigOrDefault(null),
    schoolDays: DEFAULT_SCHOOL_DAYS,
    abWeeks: null,
  });
  const history = useManualRefHistory(draft, {
    clone: true,
    capacity: MAX_UNDO_STEPS,
  });
  /** The lessons it started from. */
  const saved = shallowRef<readonly Lesson[]>([]);
  /** Whether a form has changed something that is no step yet. */
  const hasOpenEdit = ref(false);

  const abWeeks = computed(() => draft.value.abWeeks);
  /** Turned off, A and B weeks leave every lesson taking place each week. */
  const lessons = computed(() =>
    abWeeks.value
      ? draft.value.lessons
      : draft.value.lessons.map((lesson) =>
          lesson.abWeek ? { ...lesson, abWeek: null } : lesson,
        ),
  );
  const config = computed(() => draft.value.config);
  /** The days picked, and every other one a lesson is on, such as from an import. */
  const schoolDays = computed(() =>
    withLessonDays(draft.value.schoolDays, draft.value.lessons),
  );
  /** The last period a lesson fills, which the day cannot end before. */
  const lastUsedSlot = computed(() =>
    Math.max(1, ...lessons.value.map(lessonLastSlot)),
  );

  function edit(changes: Partial<ScheduleDraft>) {
    draft.value = { ...draft.value, ...changes };
    hasOpenEdit.value = true;
  }

  function finishEdit() {
    if (!hasOpenEdit.value) return;
    hasOpenEdit.value = false;
    history.commit();
  }

  function change(changes: Partial<ScheduleDraft>) {
    finishEdit();
    draft.value = { ...draft.value, ...changes };
    history.commit();
  }

  let draftIdCount = 0;
  // Never a UUID, so the server stores a draft lesson as a new one.
  const nextDraftId = () => `draft-${++draftIdCount}`;

  /** Changes the lesson with the id, or adds a new one without it. Gives its id. */
  function editLesson(lesson: Omit<Lesson, 'id'>, id?: string): string {
    if (!id) {
      const added = { ...lesson, id: nextDraftId() };
      edit({ lessons: [...lessons.value, added] });
      return added.id;
    }
    const current = lessons.value.find((other) => other.id === id);
    if (current && !sameLesson(current, lesson)) {
      edit({
        lessons: lessons.value.map((other) =>
          other === current ? { ...lesson, id } : other,
        ),
      });
    }
    return id;
  }

  function editConfig(changed: ScheduleConfig) {
    if (!sameTimes(changed, config.value)) edit({ config: changed });
  }

  const editSchoolDays = (changed: readonly number[]) =>
    edit({ schoolDays: changed });

  const editAbWeeks = (changed: AbWeeks | null) => edit({ abWeeks: changed });

  /** Starts over from a schedule, with nothing to undo. */
  function load(schedule: ScheduleDraft) {
    hasOpenEdit.value = false;
    saved.value = schedule.lessons;
    draft.value = cloneFnJSON(schedule);
    history.commit();
    history.clear();
  }

  return {
    lessons,
    saved,
    config,
    schoolDays,
    abWeeks,
    /** Whether someone has yet to say which of A and B weeks a week is. */
    asksForAbWeek: computed(() => abWeeks.value?.length === 0),
    lastUsedSlot,
    canUndo: computed(() => hasOpenEdit.value || history.canUndo.value),
    canRedo: computed(() => !hasOpenEdit.value && history.canRedo.value),
    undo() {
      finishEdit();
      history.undo();
    },
    redo() {
      finishEdit();
      history.redo();
    },
    load,
    /** Replaces what is given in one step; the rest stays. */
    replace: (schedule: Partial<ScheduleDraft>) =>
      change(cloneFnJSON(schedule)),
    editLesson,
    editConfig,
    editSchoolDays,
    editAbWeeks,
    finishEdit,
    deleteLessons: (ids: ReadonlySet<string>) =>
      change({ lessons: lessons.value.filter(({ id }) => !ids.has(id)) }),
  };
}
