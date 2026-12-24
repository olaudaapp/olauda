import { describe, expect, it } from 'vitest';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { useScheduleDraft } from './useScheduleDraft';

const lesson = (id: string, slot: number, duration = 1): Lesson => ({
  id,
  day: 1,
  slot,
  duration,
  isDalton: false,
});

const config: ScheduleConfig = {
  startTime: '08:00',
  totalSlots: 8,
  lessonDurationMins: 45,
  breaks: { 2: 20 },
  dayBreaks: {},
};

const schoolDays = [1, 2, 3, 4];

describe('useScheduleDraft', () => {
  it('starts from a loaded schedule with nothing to undo', () => {
    const draft = useScheduleDraft();
    draft.load({ lessons: [lesson('a', 1)], config, schoolDays });

    expect(draft.lessons.value).toEqual([lesson('a', 1)]);
    expect(draft.config.value).toEqual(config);
    expect(draft.canUndo.value).toBe(false);
  });

  it('undoes lessons and times in the order they were changed', () => {
    const draft = useScheduleDraft();
    draft.load({ lessons: [], config, schoolDays });
    draft.editLesson(lesson('ignored', 1));
    draft.finishEdit();
    draft.editConfig({ ...config, startTime: '07:45' });

    draft.undo();
    expect(draft.config.value.startTime).toBe('08:00');
    expect(draft.lessons.value).toHaveLength(1);

    draft.undo();
    expect(draft.lessons.value).toHaveLength(0);
    expect(draft.canUndo.value).toBe(false);

    draft.redo();
    expect(draft.lessons.value).toHaveLength(1);
  });

  it('replaces lessons and times in one step', () => {
    const draft = useScheduleDraft();
    draft.load({ lessons: [lesson('a', 1)], config, schoolDays });
    draft.replace({
      lessons: [lesson('b', 2)],
      config: { ...config, totalSlots: 10 },
    });

    draft.undo();
    expect(draft.lessons.value).toEqual([lesson('a', 1)]);
    expect(draft.config.value.totalSlots).toBe(8);
  });

  it('changes a lesson by its id and gives a new one an id of its own', () => {
    const draft = useScheduleDraft();
    draft.load({
      lessons: [lesson('a', 1), lesson('b', 2)],
      config,
      schoolDays,
    });
    draft.editLesson({ ...lesson('a', 1), room: 'A101' }, 'a');
    draft.editLesson(lesson('ignored', 3));

    const [a, b, added] = draft.lessons.value;
    expect([a?.room, b?.room]).toEqual(['A101', undefined]);
    expect(added?.slot).toBe(3);
    expect(['a', 'b', 'ignored']).not.toContain(added?.id);

    draft.deleteLessons(new Set(['a', 'b']));
    expect(draft.lessons.value).toEqual([added]);
  });

  it('undoes all a form changed in one step, even while it is open', () => {
    const draft = useScheduleDraft();
    draft.load({ lessons: [], config, schoolDays });
    const id = draft.editLesson(lesson('ignored', 1));
    draft.editLesson({ ...lesson('ignored', 1), room: 'A' }, id);
    draft.editLesson({ ...lesson('ignored', 1), room: 'A1' }, id);
    expect(draft.canUndo.value).toBe(true);
    expect(draft.canRedo.value).toBe(false);

    draft.undo();
    expect(draft.lessons.value).toHaveLength(0);
    draft.redo();
    expect(draft.lessons.value[0]?.room).toBe('A1');
  });

  it('takes the same lesson or times for no change', () => {
    const draft = useScheduleDraft();
    draft.load({ lessons: [lesson('a', 1)], config, schoolDays });
    draft.editLesson({ ...lesson('a', 1), room: null }, 'a');
    draft.editConfig({ ...config, breaks: { ...config.breaks } });

    expect(draft.canUndo.value).toBe(false);
  });

  it('does not bring back a lesson that is gone', () => {
    const draft = useScheduleDraft();
    draft.load({ lessons: [lesson('a', 1)], config, schoolDays });
    draft.deleteLessons(new Set(['a']));
    draft.editLesson({ ...lesson('a', 1), room: 'A1' }, 'a');

    expect(draft.lessons.value).toHaveLength(0);
  });

  it('leaves the schedule it was loaded from alone', () => {
    const saved = { lessons: [lesson('a', 1)], config, schoolDays };
    const draft = useScheduleDraft();
    draft.load(saved);
    draft.lessons.value[0]!.room = 'A101';

    expect(saved.lessons[0]!.room).toBeUndefined();
  });

  it('knows the last period a lesson fills', () => {
    const draft = useScheduleDraft();
    expect(draft.lastUsedSlot.value).toBe(1);

    draft.load({
      lessons: [lesson('a', 1), lesson('b', 5, 2)],
      config,
      schoolDays,
    });
    expect(draft.lastUsedSlot.value).toBe(6);
  });

  it('has school on the days picked and on every day with a lesson', () => {
    const draft = useScheduleDraft();
    draft.load({ lessons: [], config, schoolDays });
    draft.replace({ lessons: [{ ...lesson('a', 1), day: 6 }] });
    expect(draft.schoolDays.value).toEqual([1, 2, 3, 4, 6]);

    draft.undo();
    expect(draft.schoolDays.value).toEqual(schoolDays);

    draft.editSchoolDays([1, 2]);
    draft.finishEdit();
    expect(draft.schoolDays.value).toEqual([1, 2]);
    draft.undo();
    expect(draft.schoolDays.value).toEqual(schoolDays);
  });
});
