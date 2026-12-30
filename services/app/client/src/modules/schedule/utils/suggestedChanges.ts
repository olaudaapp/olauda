import type {
  SuggestedChanges,
  SuggestedLessonChange,
} from '@/modules/schedule/types';

/** Suggested changes of the same day or run of days. */
export interface SuggestedDays {
  /** YYYY-MM-DD, both ends included. */
  startDate: string;
  endDate: string;
  /** The same change to parallel courses of a subject is one entry. */
  lessons: [SuggestedLessonChange, ...SuggestedLessonChange[]][];
  daysOff: SuggestedChanges['daysOff'];
  /** Whether they get shorter lessons. */
  areShort: boolean;
}

/** What two parallel courses share when the same happens to their lessons. */
function sharedBy({ lesson, change }: SuggestedLessonChange): string {
  const { subjectId, subjectName, isDalton, slot, duration, room } = lesson;
  const isRoomShown = !!change && !change.cancelled;
  return JSON.stringify([
    [subjectId, subjectName, isDalton, slot, duration, isRoomShown && room],
    { ...change, lessonId: null, courseId: null },
  ]);
}

/** The changes by the days they are for, earliest first. */
export function suggestedDays({
  lessons,
  daysOff,
  shortDays,
}: SuggestedChanges): SuggestedDays[] {
  const byDays = new Map<string, SuggestedDays>();
  const daysFrom = (startDate: string, endDate: string) => {
    const key = `${startDate}/${endDate}`;
    let days = byDays.get(key);
    if (!days) {
      days = { startDate, endDate, lessons: [], daysOff: [], areShort: false };
      byDays.set(key, days);
    }
    return days;
  };

  for (const change of lessons) {
    const sameDay = daysFrom(change.date, change.date).lessons;
    const parallel = sameDay.find(
      ([other]) => sharedBy(other) === sharedBy(change),
    );
    if (parallel) parallel.push(change);
    else sameDay.push([change]);
  }
  for (const dayOff of daysOff) {
    daysFrom(dayOff.startDate, dayOff.endDate).daysOff.push(dayOff);
  }
  for (const { startDate, endDate } of shortDays) {
    daysFrom(startDate, endDate).areShort = true;
  }
  return [...byDays.values()].sort(
    (a, b) =>
      a.startDate.localeCompare(b.startDate) ||
      a.endDate.localeCompare(b.endDate),
  );
}
