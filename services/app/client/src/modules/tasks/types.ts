import type { Attachment, StoredFile, Upload } from '@/api/files';
import type {
  ArchiveCheckedTasks,
  ItemDto,
  ItemType,
  SolutionLength,
} from '@/api/schema';

/** A task of a group, as the API describes it. */
export type Task = ItemDto;

/** Whether a task is an assignment or an exam. */
export type TaskCategory = ItemDto['category'];

/** What kind of assignment or exam a task is, such as homework or a test. */
export type TaskType = ItemType;

/** A category, or `all` for the list that shows every category. */
export type TaskCategoryTab = TaskCategory | 'all';

/** What a new task's form starts out with, such as the lesson it is due in. */
export interface TaskPrefill extends Pick<
  Task,
  'dueTime' | 'lengthMins' | 'individualDates'
> {
  title?: string;
  focusTitle?: boolean;
  sharedFiles?: File[];
  type?: TaskType;
  subjectId?: string;
  courseId?: string;
  /** YYYY-MM-DD */
  dueDate?: string;
}

/** What a task new to the group is held back for until the member has looked at it. */
export interface ExistingTasks {
  /** The one the new task may duplicate, or the written exams on its day. */
  tasks: readonly [Task, ...Task[]];
  isExamConflict: boolean;
}

export type { ArchiveCheckedTasks, SolutionLength };

export interface TaskPreferences {
  archiveChecked: ArchiveCheckedTasks;
  solutionLength: SolutionLength;
}

export function isValidCategoryTab(value: unknown): value is TaskCategoryTab {
  return value === 'assignment' || value === 'exam' || value === 'all';
}

export type TaskMenuAction =
  | 'files'
  | 'edit'
  | 'addNote'
  | 'pin'
  | 'archive'
  | 'share'
  | 'stopSharing'
  | 'info'
  | 'report'
  | 'delete';

export type { Attachment, StoredFile, Upload };

/**
 * A file in the task form: an attachment of an existing task, or an upload
 * that becomes one when a new task is created.
 */
export type TaskFile = Attachment | Upload;
