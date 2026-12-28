/**
 * What the member is likely up to while they open home, such as sitting in a
 * lesson or having an exam tomorrow. Each has modules of its own.
 */
export type HomeMomentKind =
  | 'holidays'
  /** After the last lesson before them. */
  | 'holidays_start'
  /** Their last day. */
  | 'holidays_end'
  | 'exam_day'
  /** From the last lesson of the day before it. */
  | 'exam_eve'
  | 'exam_night'
  | 'morning'
  | 'lesson'
  | 'break'
  | 'free_period'
  | 'dalton'
  | 'afternoon'
  | 'evening'
  | 'night'
  | 'weekend'
  /** The evening before the first school day of a week. */
  | 'week_ahead'
  | 'day_off'
  | 'welcome_back'
  /** Whether school is over is unknown, as during the day without a timetable. */
  | 'any_time';

/** One part of the page below its greeting. Without anything to show, it takes no space. */
export type HomeModule =
  /** Goes on with setting up the group: its schedule, then the others in it. */
  | { kind: 'setup' }
  | {
      kind: 'tasks';
      /** YYYY-MM-DD: tasks due until then take the place of the next ones. */
      dueBy?: string;
      /** Leaves the module out while nothing is due until then. */
      onlyDue?: boolean;
      /** YYYY-MM-DD: the last day of the holidays its tasks wait behind. */
      afterHolidays?: string;
      /** Shown by another module already. */
      excludedId?: string;
    }
  | { kind: 'dalton_tasks' }
  /** Tasks others added since an instant. */
  | { kind: 'new_tasks'; since: Date }
  | {
      kind: 'exam';
      examId: string;
      /** With the class notes to review, where the exam is what the moment is about. */
      withNotes: boolean;
    }
  /** The lessons of a day, those of today without the ones already over. */
  | { kind: 'day'; date: string }
  | { kind: 'next_lesson' }
  /** What is due on each of the days from the first to the last. */
  | { kind: 'week'; from: string; to: string }
  | { kind: 'changes' }
  /** Class notes others added since an instant. */
  | { kind: 'notes'; since: Date };

export interface HomeMoment {
  kind: HomeMomentKind;
  /** The most important one first. */
  modules: HomeModule[];
  /** Whether it is a time to answer if a lesson gave homework. */
  asksForHomework: boolean;
}

/** Lines of `home.greetings`, a moment's own or for what else is true of the day. */
export type HomeGreetingGroup =
  | Exclude<HomeMomentKind, 'any_time' | 'lesson' | 'dalton' | 'exam_day'>
  | 'monday'
  | 'before_day_off'
  /** The last school day before holidays. */
  | 'last_day'
  | 'exam_done';
