import { minutesOfDay } from '@/common/utils/timeOfDay';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import {
  lessonMinutes,
  slotRangeMinutes,
} from '@/modules/schedule/utils/slotTimes';
import type { Task } from '@/modules/tasks/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import {
  isDueInLesson,
  type DueLessonSchedule,
} from '@/modules/tasks/utils/dueLesson';

/**
 * Whether home may set itself up for the exam. A subject typed in by hand
 * counts as everybody's elsewhere, but nobody chose it; an exam taken in turns
 * names no day of the member's own; a presentation is nothing to review for.
 */
function isExamOfMember(task: Task): boolean {
  return (
    task.category === 'exam' &&
    task.type !== 'presentation' &&
    task.takesCourse &&
    !!task.subjectId &&
    !task.individualDates
  );
}

export interface ExamDay {
  /** YYYY-MM-DD */
  date: string;
  /** The day's lessons with their changes. */
  lessons: readonly Lesson[];
  config: ScheduleConfig;
  courses: DueLessonSchedule['courses'];
  timeZone: string;
}

/** When an exam on the day is over, in minutes since midnight; null if unknown. */
export function examEndMinutes(exam: Task, day: ExamDay): number | null {
  const { date, lessons, config, courses, timeZone } = day;
  if (exam.dueTime?.kind === 'time') {
    return (
      exam.dueTime.minutes + (exam.lengthMins ?? config.lessonDurationMins)
    );
  }
  const lesson = lessons.find((lesson) =>
    isDueInLesson(
      exam,
      { lesson, date, dayLessons: lessons, config },
      courses,
      timeZone,
    ),
  );
  if (lesson) return lessonMinutes(config, lesson).end;
  return exam.dueTime?.kind === 'period' && lessons[0]
    ? slotRangeMinutes(config, lessons[0].day, exam.dueTime.slot).end
    : null;
}

export interface MemberExams {
  /** The next one, unless it is over. */
  next: { task: Task; date: string } | null;
  /** The one that took place today and is over. */
  done: Task | null;
}

/** The member's exams from today on, told apart by whether they are over. */
export function memberExams(
  exams: readonly Task[],
  now: Date,
  today: ExamDay,
  /** When the member's school day ends, for an exam at no known time. */
  schoolEndMinutes: number | null,
): MemberExams {
  const minutes = minutesOfDay(now);
  let next: MemberExams['next'] = null;
  let done: Task | null = null;
  for (const task of exams) {
    if (!isExamOfMember(task)) continue;
    const date = schoolDayOf(new Date(task.dueDate), today.timeZone);
    if (date < today.date) continue;
    if (date === today.date) {
      const end = examEndMinutes(task, today) ?? schoolEndMinutes;
      if (end !== null && end <= minutes) {
        done = task;
        continue;
      }
    }
    if (!next || date < next.date) next = { task, date };
  }
  return { next, done };
}
