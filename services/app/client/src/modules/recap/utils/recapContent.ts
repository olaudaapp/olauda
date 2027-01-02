import type { NoteSummary } from '@/modules/notes/types';
import type { Lesson } from '@/modules/schedule/types';
import type { DayTask } from '@/modules/schedule/utils/dayItems';
import { notesOnDay } from '@/modules/schedule/utils/dayItems';
import type { DayLessonRow } from '@/modules/schedule/utils/dayLessons';
import {
  lessonCourseId,
  lessonSubjectId,
  scheduledLessonId,
} from '@/modules/schedule/utils/lesson';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { isDueInLesson } from '@/modules/tasks/utils/dueLesson';
import {
  lessonThatGave,
  type LessonsAround,
} from '@/modules/tasks/utils/givenLesson';

/** What the group has from a day or one of its lessons. */
export interface RecapItems {
  notes: NoteSummary[];
  /** Due then or given then, by due date. */
  tasks: DayTask[];
}

export interface RecapLesson extends DayLessonRow, RecapItems {
  isCancelled: boolean;
  /**
   * What is known about its homework without a task that says it: that it gave
   * none, or some that nobody added. Null while nobody can tell.
   */
  homework: 'none' | 'missing' | null;
}

export interface RecapDay {
  /** YYYY-MM-DD */
  date: string;
  lessons: RecapLesson[];
  /** What belongs to none of its lessons. */
  others: RecapItems;
}

export interface RecapSource extends LessonsAround {
  /** The lessons of a day as the recap lists them. */
  rowsOn: (date: string) => readonly DayLessonRow[];
  /** Whether the group has school on a day at all. */
  hasSchoolOn: (date: string) => boolean;
  tasks: readonly DayTask[];
  notes: readonly NoteSummary[];
  /** Whether lessons gave homework, by {@link lessonKey}, where that is clear. */
  gaveHomework: ReadonlyMap<string, boolean>;
}

/** A lesson of the weekly schedule on one of its days. */
export const lessonKey = (lessonId: string, date: string) =>
  `${lessonId}@${date}`;

/**
 * The missed day something added on a date belongs to: that day, or for a
 * weekend or holiday the school day before it, as what a Friday gave is often
 * added on Saturday.
 */
function missedDayOf(
  date: string,
  days: ReadonlySet<string>,
  hasSchoolOn: (date: string) => boolean,
): string | null {
  const [first] = days;
  if (!first) return null;
  for (
    let day = date;
    day >= first;
    day = isoDate(addDays(parseIsoDate(day), -1))
  ) {
    if (days.has(day)) return day;
    if (hasSchoolOn(day)) return null;
  }
  return null;
}

/**
 * What the group has from the days a member missed: each lesson with its
 * notes, the tasks that were due in it and those it gave, and what else came
 * in. A task shows once, where it was given if that was missed too.
 *
 * `days` are in order, as YYYY-MM-DD.
 */
export function recapOf(
  days: readonly string[],
  source: RecapSource,
): RecapDay[] {
  if (days.length === 0) return [];
  const missed = new Set(days);
  const recap = days.map((date): RecapDay => ({
    date,
    lessons: source.rowsOn(date).map((row) => ({
      ...row,
      isCancelled: row.lessons.every(({ cancelled }) => cancelled),
      notes: [],
      tasks: [],
      homework: null,
    })),
    others: { notes: [], tasks: [] },
  }));
  const dayOn = new Map(recap.map((day) => [day.date, day]));

  const rowOf = (date: string, { slot }: Pick<Lesson, 'slot'>) =>
    dayOn
      .get(date)
      ?.lessons.find(
        ({ firstSlot, lastSlot }) => firstSlot <= slot && slot <= lastSlot,
      );

  for (const entry of source.tasks) {
    const { task } = entry;
    // Nobody misses what they wrote down for themself.
    if (task.private) continue;
    const addedOn = schoolDayOf(new Date(task.createdAt), source.timeZone);
    // What was there before the first missed day was not given on one.
    const gave = addedOn >= days[0]! ? lessonThatGave(task, source) : null;
    if (gave && missed.has(gave.date)) {
      rowOf(gave.date, gave.lesson)?.tasks.push(entry);
      continue;
    }

    const dueDate = schoolDayOf(new Date(task.dueDate), source.timeZone);
    if (missed.has(dueDate)) {
      const dayLessons = source.lessonsOn(dueDate);
      const dueIn = dayLessons.find((lesson) =>
        isDueInLesson(
          task,
          {
            lesson,
            date: dueDate,
            dayLessons,
            config: source.timesOn(dueDate),
          },
          source.courses,
          source.timeZone,
        ),
      );
      const place =
        (dueIn && rowOf(dueDate, dueIn)) ?? dayOn.get(dueDate)!.others;
      place.tasks.push(entry);
      continue;
    }

    const missedDay = missedDayOf(addedOn, missed, source.hasSchoolOn);
    if (missedDay) dayOn.get(missedDay)!.others.tasks.push(entry);
  }

  for (const day of recap) {
    const dayLessons = source.lessonsOn(day.date);
    for (const note of notesOnDay(day.date, source.notes)) {
      const lesson =
        dayLessons.find(
          (lesson) => scheduledLessonId(lesson) === note.lessonId,
        ) ??
        // Written without naming the lesson, or in one deleted since.
        dayLessons.find(
          (lesson) =>
            !!note.subjectId &&
            lessonSubjectId(lesson) === note.subjectId &&
            (!note.courseId ||
              !lessonCourseId(lesson) ||
              lessonCourseId(lesson) === note.courseId),
        );
      const place = (lesson && rowOf(day.date, lesson)) ?? day.others;
      place.notes.push(note);
    }

    for (const row of day.lessons) {
      if (row.isCancelled || row.tasks.length > 0) continue;
      // Of a double period, homework comes at its end.
      const known = dayLessons
        .filter(
          ({ slot }) => row.firstSlot <= Number(slot) && slot <= row.lastSlot,
        )
        .flatMap(
          (lesson) =>
            source.gaveHomework.get(
              lessonKey(scheduledLessonId(lesson), day.date),
            ) ?? [],
        )
        .at(-1);
      if (known !== undefined) row.homework = known ? 'missing' : 'none';
    }

    for (const { tasks } of [...day.lessons, day.others]) {
      tasks.sort(
        (a, b) => Date.parse(a.task.dueDate) - Date.parse(b.task.dueDate),
      );
    }
  }

  return recap;
}

/** Whether the group has nothing from the day that its schedule doesn't say. */
export const isRecapEmpty = ({ lessons, others }: RecapDay) =>
  [...lessons, others].every(
    ({ notes, tasks }) => notes.length === 0 && tasks.length === 0,
  ) && lessons.every(({ homework }) => homework === null);
