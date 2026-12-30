import { describe, expect, it } from 'vitest';
import type { SuggestedChanges } from '@/modules/schedule/types';
import { suggestedDays } from './suggestedChanges';

type Change = SuggestedChanges['lessons'][number];

const lessonOn = (id: string, date: string, change: object = {}) =>
  ({
    date,
    lesson: { id, subjectName: id.split(' ')[0], slot: 1, duration: 1 },
    change: { lessonId: id, cancelled: true, ...change },
  }) as Change;

describe('suggestedDays', () => {
  it('puts everything of the same days together, earliest first', () => {
    const days = suggestedDays({
      lessons: [
        lessonOn('math', '2027-01-07'),
        lessonOn('art', '2027-01-05'),
        lessonOn('german', '2027-01-07'),
      ],
      daysOff: [
        { name: 'Studientag', startDate: '2027-01-08', endDate: '2027-01-08' },
      ],
      shortDays: [
        { startDate: '2027-01-05', endDate: '2027-01-08' },
        { startDate: '2027-01-07', endDate: '2027-01-07' },
      ],
      replacesAnnouncement: false,
    });

    expect(
      days.map(({ startDate, endDate, lessons, daysOff, areShort }) => [
        startDate,
        endDate,
        lessons.map(([{ lesson }]) => lesson.id),
        daysOff.map(({ name }) => name),
        areShort,
      ]),
    ).toEqual([
      ['2027-01-05', '2027-01-05', ['art'], [], false],
      ['2027-01-05', '2027-01-08', [], [], true],
      ['2027-01-07', '2027-01-07', ['math', 'german'], [], true],
      ['2027-01-08', '2027-01-08', [], ['Studientag'], false],
    ]);
  });

  it('puts what happens to parallel courses into one entry', () => {
    const [day] = suggestedDays({
      lessons: [
        lessonOn('religion ev', '2027-01-07'),
        lessonOn('ethics', '2027-01-07'),
        lessonOn('religion rk', '2027-01-07'),
        lessonOn('religion isl', '2027-01-07', { cancelled: false, room: '2' }),
      ],
      daysOff: [],
      shortDays: [],
      replacesAnnouncement: true,
    });

    expect(
      day?.lessons.map((entry) => entry.map(({ lesson }) => lesson.id)),
    ).toEqual([['religion ev', 'religion rk'], ['ethics'], ['religion isl']]);
  });
});
