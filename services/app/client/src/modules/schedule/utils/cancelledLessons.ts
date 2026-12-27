import type {
  Lesson,
  LessonGroup,
  ScheduleConfig,
} from '@/modules/schedule/types';
import { lessonLastSlot, lessonsSlotRange, type SlotRange } from './lesson';
import { slotStartMinutes } from './slotTimes';

/** Whether the lesson takes place and the member, as far as known, has to be there. */
export const isAttended = (
  lesson: Pick<Lesson, 'cancelled' | 'outsideCourseSelection'>,
) => !lesson.cancelled && !lesson.outsideCourseSelection;

export interface FreeTimeAfterLesson {
  /** When it ends, in minutes since midnight. */
  until: number;
  /** No lesson comes before it, so its end is when school starts. */
  isBeforeSchool: boolean;
}

/**
 * The time a cancelled lesson leaves free, until the next lesson of its day
 * starts, breaks and free slots before it included. Where the member's courses
 * are not known, that lesson may not be theirs, so this is the least they have
 * free. Null when no lesson follows or the lesson leaves them no free time.
 */
export function freeTimeAfter(
  lesson: Lesson,
  dayLessons: readonly Lesson[],
  config: ScheduleConfig,
  knowsCourses: boolean,
): FreeTimeAfterLesson | null {
  if (!lesson.cancelled || lesson.outsideCourseSelection) return null;
  const attended = dayLessons.filter(isAttended);
  const lastSlot = lessonLastSlot(lesson);
  const attendsAnother = attended.some(
    (other) => other.slot <= lastSlot && lessonLastSlot(other) >= lesson.slot,
  );
  if (knowsCourses && attendsAnother) return null;

  const slots = attended.map(({ slot }) => slot);
  const laterSlots = slots.filter((slot) => slot > lastSlot);
  if (laterSlots.length === 0) return null;
  return {
    until: slotStartMinutes(config, lesson.day, Math.min(...laterSlots)),
    isBeforeSchool: laterSlots.length === slots.length,
  };
}

export interface DayCells extends SlotRange {
  /** The cells before and after these slots, whose lessons are all cancelled. */
  cancelledCells: SlotRange[];
}

/**
 * The slots a day needs rows for, up to its last lesson and, with lessons
 * cancelled before it, from its first; none if nothing takes place.
 */
export function daySlots(groups: readonly LessonGroup[]): DayCells {
  const cells = groups.map(({ lessons }) => ({
    ...lessonsSlotRange(lessons),
    takesPlace: lessons.some(({ cancelled }) => !cancelled),
  }));
  const firstIndex = cells.findIndex(({ takesPlace }) => takesPlace);
  const lastIndex = cells.findLastIndex(({ takesPlace }) => takesPlace);
  return {
    firstSlot: firstIndex > 0 ? (cells[firstIndex]?.firstSlot ?? 1) : 1,
    lastSlot: cells[lastIndex]?.lastSlot ?? 0,
    cancelledCells: cells
      .filter((_, index) => index < firstIndex || index > lastIndex)
      .map(({ firstSlot, lastSlot }) => ({ firstSlot, lastSlot })),
  };
}
