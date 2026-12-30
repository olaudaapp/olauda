import type { MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useCourseTypeNames } from '@/modules/courses/composables/useCourseTypeNames';
import {
  courseLabel,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import type { CourseType } from '@/modules/courses/types';
import type {
  NoteShelf,
  ShelfCourse,
  ShelfView,
} from '@/modules/notes/utils/shelves';

const LEVEL_ORDER: readonly (CourseType | null)[] = [null, 'gk', 'lk', 'zk'];

/** How a group's shelves are named and ordered in the reader's language. */
export function useShelfLabels(groupId: MaybeRefOrGetter<string>) {
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);
  const { typeHint } = useCourseTypeNames(groupId);

  const shelfTitle = (shelf: Pick<NoteShelf, 'subjectName'>) =>
    subjectLabel(shelf.subjectName, t, te);

  const shelfLevel = (shelf: Pick<NoteShelf, 'level'>) => typeHint(shelf.level);

  const shelfCourseName = (course: Pick<ShelfCourse, 'name'>) =>
    courseLabel(course.name, t, te);

  /** The whole name of what is on screen, such as "German GK Mr. Miller". */
  const shelfName = ({ shelf, course }: ShelfView) =>
    [shelfTitle(shelf), shelfLevel(shelf), course && shelfCourseName(course)]
      .filter(Boolean)
      .join(' ');

  /**
   * Alphabetical like a library, the levels of a subject from GK up, and on
   * each shelf the member's own course before the others.
   */
  function sortShelves(shelves: readonly NoteShelf[]): NoteShelf[] {
    const collator = new Intl.Collator(i18n.locale.value, {
      sensitivity: 'base',
      numeric: true,
    });
    const byCourse = (a: ShelfCourse, b: ShelfCourse) =>
      Number(b.isOwn) - Number(a.isOwn) ||
      collator.compare(shelfCourseName(a), shelfCourseName(b));
    const firstCourseName = ({ courses: [course] }: NoteShelf) =>
      course ? shelfCourseName(course) : '';

    return shelves
      .map((shelf) => ({ ...shelf, courses: shelf.courses.toSorted(byCourse) }))
      .sort(
        (a, b) =>
          collator.compare(shelfTitle(a), shelfTitle(b)) ||
          LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level) ||
          collator.compare(firstCourseName(a), firstCourseName(b)),
      );
  }

  return { shelfTitle, shelfLevel, shelfCourseName, shelfName, sortShelves };
}
