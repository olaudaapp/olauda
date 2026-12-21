import { expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { FileDraftDto } from '@/api/schema';
import { useTaskFormTiming } from './useTaskFormTiming';

vi.mock('./useTaskFormCalendar', () => ({
  useTaskFormCalendar: () => ref(null),
}));

const suggestion: FileDraftDto = {
  title: 'Geometry',
  kind: 'exam',
  type: 'written_exam',
  dueDate: '2027-01-18',
  dueTime: { kind: 'period', slot: 3 },
  lengthMins: 90,
};

function form(dateGiven: boolean) {
  return useTaskFormTiming({
    groupId: ref('group'),
    category: ref('exam'),
    type: ref('written_exam'),
    subject: ref(null),
    initialDate: '2027-01-12',
    dateGiven,
    now: new Date('2027-01-10'),
  });
}

it('keeps schedule dates and ignores a time belonging to a different date', () => {
  const timing = form(true);
  timing.applyDraft(suggestion, () => true);
  expect(timing.date.value).toBe('2027-01-12');
  expect(timing.timeChoice.value).toEqual({ kind: 'lesson' });
  expect(timing.lengthMins.value).toBe(90);
});

it('uses an explicit deadline instead of the automatic day', () => {
  const timing = form(false);
  timing.applyDraft(suggestion, () => true);
  expect(timing.date.value).toBe('2027-01-18');
  expect(timing.timeChoice.value).toEqual(suggestion.dueTime);
});

it('keeps a date chosen while waiting and respects cleared duration and time', () => {
  const timing = form(false);
  timing.date.value = '2027-01-16';
  timing.applyDraft(
    { ...suggestion, dueDate: null },
    (key) => key !== 'time' && key !== 'length',
  );
  expect(timing.date.value).toBe('2027-01-16');
  expect(timing.timeChoice.value).toEqual({ kind: 'lesson' });
  expect(timing.lengthMins.value).toBeNull();
});
