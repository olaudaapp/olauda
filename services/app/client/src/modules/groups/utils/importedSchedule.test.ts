import { describe, expect, it } from 'vitest';
import { isUuid } from '@/common/utils/uuid';
import { importedDraft } from './importedSchedule';

const scheduleConfig = {
  startTime: '08:00',
  totalSlots: 12,
  lessonDurationMins: 45,
  breaks: { 2: 15 },
  dayBreaks: { 3: { 2: 30 } },
};

const chemistry = {
  subjectName: 'chemistry',
  isDalton: false,
  day: 3,
  slot: 5,
  duration: 2,
};

describe('importedDraft', () => {
  it('keeps parallel courses apart, under ids the server takes for new lessons', () => {
    const lessons = [
      { ...chemistry, courseName: 'SG', room: 'A10' },
      { ...chemistry, courseName: 'SY', room: 'A12' },
      { ...chemistry, day: 2, slot: 1 },
    ];
    const draft = importedDraft({ lessons, scheduleConfig });

    expect(draft.lessons).toMatchObject(lessons);
    const ids = draft.lessons.map(({ id }) => id);
    expect(new Set(ids).size).toBe(3);
    expect(ids.some(isUuid)).toBe(false);
  });

  it('takes over the times read from the image', () => {
    expect(importedDraft({ lessons: [], scheduleConfig }).config).toEqual(
      scheduleConfig,
    );
  });
});
