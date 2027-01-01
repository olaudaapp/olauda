import type { StyleValue } from 'vue';
import type {
  AbWeekStart,
  DayOffDto,
  HolidayDto,
  LessonDto,
  PastCoursesDto,
  ScheduleSubDto,
  ShortDaysDto,
  SubstitutionDto,
  SuggestedLessonChangeDto,
  SuggestedScheduleChangesDto,
  TimetableDto,
} from '@/api/schema';

export type { AbWeek } from '@/api/schema';

/** The weeks known to be an A or a B week, from each of which on the two alternate. */
export type AbWeeks = readonly AbWeekStart[];

/** A lesson as the server sends it, plus what the client works out for it. */
export interface Lesson extends LessonDto {
  /** On a copy split off per course, the id of the lesson the schedule holds. */
  _originalId?: string;
  /** The lesson before a change of its week was applied. */
  _original?: Lesson;
  /** The subject a change gives the lesson for one week. */
  subject?: string | null;
  cancelled?: boolean;
  isSubstitutedSubject?: boolean;
  /** Shown to the member although they take none of its courses. */
  outsideCourseSelection?: boolean;
  /** How many courses a lesson for a whole subject stands for. */
  courseCount?: number;
}

/** The times and school days of a group from a day on, until the next one starts. */
export interface Timetable extends Pick<
  TimetableDto,
  'id' | 'schoolDays' | 'hasAbWeeks' | 'createdOn'
> {
  /** Null for the group's first, which covers every day before the second. */
  startsOn: string | null;
  config: ScheduleConfig;
}

/** The regular lessons and times of a group, past and coming ones included. */
export interface Schedule {
  /** One after the other; there is always at least the first. */
  timetables: readonly Timetable[];
  /** The lessons of all of them, each with the days it is like that. */
  lessons: readonly Lesson[];
  /** Which weeks are A and B weeks, under a timetable that has them. */
  abWeeks: AbWeeks | null;
  /** The days with the shorter times of their timetable, if it has any. */
  shortDays: readonly ShortDays[];
}

/** A schedule as a member gets it. */
export interface MemberSchedule extends Schedule {
  /** The courses they took before those they take now, in order. */
  pastCourses: readonly PastCourses[];
  /** How many of today's lessons are left out as they do not take their courses. */
  hiddenByCourses: number;
  /** Goes up with every change, to notice one made while editing. */
  revision: number;
}

/** A day or run of days with shorter lessons, both ends included. */
export type ShortDays = ShortDaysDto;

/** The courses a member took until a day, by their subject. */
export type PastCourses = PastCoursesDto;

/**
 * A day or run of days the group has no school on, both ends included: a
 * holiday of its region, or a day off it added itself.
 */
export type Holiday = HolidayDto;

/** A day off the group added, as it is edited. */
export type DayOff = DayOffDto;

/** Days the group added that are not like the others: without school, or short. */
export type AddedDays =
  | ({ kind: 'off' } & Omit<DayOff, 'id'>)
  | ({ kind: 'short' } & Omit<ShortDays, 'id'>);

/** Lessons of the same day whose slots overlap share one cell, earliest first. */
export interface LessonGroup {
  key: string;
  day: number;
  lessons: Lesson[];
}

export interface ScheduleCourse {
  id: string;
  name: string;
}

export interface ScheduleSubject {
  id: string;
  name: string;
  courses?: ScheduleCourse[] | null;
}

/** What the time labels count while now is in a lesson, break or free time. */
export type NowMarkerTime = 'remaining' | 'duration';

export interface SchedulePreferences {
  nowMarkerTime: NowMarkerTime;
}

/** Minutes of break after a slot, by that slot. */
export type ScheduleBreaks = Record<number, number>;

export interface ScheduleConfig {
  startTime: string;
  totalSlots: number;
  lessonDurationMins: number;
  /** Every day's breaks, except on the days that have their own. */
  breaks: ScheduleBreaks;
  /** The days whose breaks differ, each with all of its breaks. */
  dayBreaks: Partial<Record<number, ScheduleBreaks>>;
  /** The times of a short day, if the group has set them. */
  shortDay?: ShortDayTimes | null;
}

/** When the same periods start and end on a short day, such as in a heat wave. */
export interface ShortDayTimes {
  startTime: string;
  lessonDurationMins: number;
  breaks: ScheduleBreaks;
}

export type Substitution = SubstitutionDto;

/** What a change makes of its lesson, stored or yet to be. */
export type LessonChange = Omit<
  ScheduleSubDto,
  'lessonId' | 'weekStart' | 'courseId'
>;

/** Changes someone told of, such as in an announcement, ready to be entered. */
export type SuggestedChanges = SuggestedScheduleChangesDto;
export type SuggestedLessonChange = SuggestedLessonChangeDto;

export type ScheduleRow =
  | {
      kind: 'lesson';
      gridRow: number;
      slot: number;
      startTime: string;
      /** Runs into the previous slot's row without a gap between them. */
      joinsPrevious: boolean;
    }
  | {
      kind: 'break';
      gridRow: number;
      afterSlot: number;
      startTime: string;
      /** How long the break lasts on each day that shows it here. */
      durationMinsByDay: ReadonlyMap<number, number>;
    }
  | { kind: 'dayEnd'; gridRow: number; afterSlot: number; startTime: string }
  | {
      /** A cell before the day's first or after its last lesson, all cancelled. */
      kind: 'cancelled';
      gridRow: number;
      firstSlot: number;
      lastSlot: number;
      startTime: string;
    }
  | {
      kind: 'deadline';
      gridRow: number;
      /** Minutes since midnight of the deadline(s) placed on this row. */
      minutes: number;
      /** Zero-based index when a day has multiple deadlines at the same minute. */
      occurrence: number;
      startTime: string;
    };

export interface ScheduleLayout {
  rows: ScheduleRow[];
  gridRowOfSlot: (slot: number) => number;
  /** The grid's rows, each slot's row also named as --slot-N-row. */
  gridStyle: Record<string, string>;
  /** Places a cell of lessons in the given column, across the rows of its slots. */
  groupStyle: (
    group: readonly Lesson[],
    gridColumn: number,
  ) => Record<string, string>;
  /** When a cell takes place, if its day's times differ from those its rows show. */
  differingTimeOf: (group: readonly Lesson[]) => string | null;
}

/** A time label showing how long until the next time instead, as now passes it. */
export interface ScheduleNowLabel {
  gridRow: number;
  /** Shown in place of the row's start time; `null` keeps the start time while still marking it. */
  text: string | null;
  /** Selecting the label switches between time left and duration. */
  toggleable?: boolean;
}

/** How long the time a cancelled lesson leaves free lasts. */
export interface LessonFreeTime {
  text: string;
  /** Now is in it. */
  isNow: boolean;
}

/** What a phone shows for one day, laid out on a grid of its own. */
export interface ScheduleDayPanel {
  gridStyle?: StyleValue;
  /** Whether the day reaches down to the bottom of the screen. */
  fillsScreen?: boolean;
}

/** What a lesson's context menu offers. */
export type ScheduleLessonMenuAction = 'addTask' | 'addNote' | 'change';
