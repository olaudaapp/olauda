import { useI18n } from 'vue-i18n';
import {
  courseLabel,
  courseTypeHint,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import type { CourseType } from '@/modules/courses/types';
import type { NoteShelf } from '@/modules/notes/utils/shelves';

const LEVEL_ORDER: readonly (CourseType | null)[] = [null, 'gk', 'lk', 'zk'];

/** How shelves are named and ordered in the reader's language. */
export function useShelfLabels() {
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);

  const shelfTitle = (shelf: Pick<NoteShelf, 'subjectName'>) =>
    subjectLabel(shelf.subjectName, t, te);

  /**
   * The course or level below the subject, if the shelf is narrowed to one.
   * For a course the member takes, its level (GK/LK/ZK) is omitted — they take
   * at most one course per subject and know which one it is from the subject
   * alone.
   */
  const shelfSubtitle = (
    shelf: Pick<NoteShelf, 'courseName' | 'courseType' | 'isOwn'>,
  ): string | null => {
    if (shelf.courseType) {
      return shelf.isOwn
        ? null
        : (courseTypeHint(shelf.courseType, t, te) ?? null);
    }
    return shelf.courseName ? courseLabel(shelf.courseName, t, te) : null;
  };

  /** Alphabetical like a library, the levels of a subject from GK up. */
  function sortShelves(shelves: readonly NoteShelf[]): NoteShelf[] {
    const collator = new Intl.Collator(i18n.locale.value, {
      sensitivity: 'base',
      numeric: true,
    });
    return shelves.toSorted(
      (a, b) =>
        collator.compare(shelfTitle(a), shelfTitle(b)) ||
        LEVEL_ORDER.indexOf(a.courseType) - LEVEL_ORDER.indexOf(b.courseType) ||
        collator.compare(shelfSubtitle(a) ?? '', shelfSubtitle(b) ?? ''),
    );
  }

  return { shelfTitle, shelfSubtitle, sortShelves };
}
