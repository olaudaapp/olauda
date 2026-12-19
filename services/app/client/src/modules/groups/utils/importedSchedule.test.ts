import { describe, expect, it } from 'vitest';
import { importedTimetable } from './importedSchedule';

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

describe('imported timetable', () => {
  it('keeps parallel courses separate and fits the week to the lessons without changing the saved settings', () => {
    const lessons = [
      { ...chemistry, courseName: 'SG', room: 'A10' },
      { ...chemistry, courseName: 'SY', room: 'A12' },
      { ...chemistry, day: 2, slot: 1 },
    ];
    const result = importedTimetable({
      lessons,
      scheduleConfig,
      createdSubjects: ['chemistry'],
    });

    expect(result.lessons).toMatchObject(lessons);
    expect(new Set(result.lessons.map(({ id }) => id)).size).toBe(3);
    expect(result.firstDay).toBe(2);
    expect(result.config).toEqual({ ...scheduleConfig, totalSlots: 6 });
    expect(scheduleConfig.totalSlots).toBe(12);
  });

  it('includes every created subject and the subjects reused on a retry just once', () => {
    const createdSubjects = Array.from(
      { length: 18 },
      (_, i) => `Subject ${i}`,
    );
    const result = importedTimetable({
      lessons: [
        chemistry,
        chemistry,
        { ...chemistry, isDalton: true, subjectName: null },
      ],
      createdSubjects,
      scheduleConfig,
    });
    expect(result.subjects).toEqual([
      ...createdSubjects,
      'chemistry',
      'dalton',
    ]);
  });
});
