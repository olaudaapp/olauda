import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import type { NoteSummary } from '@/modules/notes/types';

export interface NoteDateSection {
  key: string;
  label: string;
  notes: NoteSummary[];
}

/**
 * The calendar day a note belongs to as YYYY-MM-DD, matching the server's
 * ordering: its lesson's day, or else when it was written in the group's zone.
 */
export function noteSchoolDay(
  note: Pick<NoteSummary, 'lessonDate' | 'createdAt'>,
  timeZone: string,
): string {
  return note.lessonDate ?? schoolDayOf(new Date(note.createdAt), timeZone);
}

/**
 * Groups consecutive notes that share a date section, keeping the input order.
 * If a section key ever recurs non-contiguously, each run keeps its own key.
 */
export function groupNotesBySection(
  notes: readonly NoteSummary[],
  sectionOf: (note: NoteSummary) => { key: string; label: string },
): NoteDateSection[] {
  const sections: NoteDateSection[] = [];
  const runsByKey = new Map<string, number>();
  let previousSectionKey: string | null = null;

  for (const note of notes) {
    const { key, label } = sectionOf(note);
    const last = sections.at(-1);
    if (last && previousSectionKey === key) {
      last.notes.push(note);
      continue;
    }
    const run = runsByKey.get(key) ?? 0;
    runsByKey.set(key, run + 1);
    sections.push({
      key: run === 0 ? key : `${key}:${run}`,
      label,
      notes: [note],
    });
    previousSectionKey = key;
  }

  return sections;
}
