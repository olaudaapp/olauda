import type { NoteDto, NoteSummaryDto } from '@/api/schema';

/** A note of a group with its full text and files. */
export type Note = NoteDto;

/** A note as lists show it: its start, its file count and first file. */
export type NoteSummary = NoteSummaryDto;

/** The occurrence of a weekly lesson a note was taken in. */
export interface NoteLesson {
  lessonId: string;
  /** YYYY-MM-DD */
  date: string;
}

/** What a new note's form starts out with, such as the lesson it is from. */
export interface NotePrefill {
  subjectId?: string;
  courseId?: string;
  topic?: string;
  lesson?: NoteLesson;
}

/** What the menu of an opened note offers beside its own buttons. */
export type NoteMenuAction = 'files' | 'info' | 'report' | 'delete';

/** Mirrors the server's limits in `notes::service`. */
export const NOTE_TITLE_MAX_LENGTH = 80;
export const NOTE_TOPIC_MAX_LENGTH = 40;
export const NOTE_CONTENT_MAX_LENGTH = 10_000;
