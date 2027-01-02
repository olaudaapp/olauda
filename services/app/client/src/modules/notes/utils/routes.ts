import type { RouteLocation, RouteLocationNamedRaw } from 'vue-router';
import type { NearExam } from './examNotes';
import { openShelf, type ShelfView } from './shelves';

/** Stands for every course of a shelf in its link. */
const ALL_COURSES = 'all';

export function noteLibraryRoute(groupId: string): RouteLocationNamedRaw {
  return { name: 'group-notes', params: { groupId } };
}

/** A shelf of the library; its link names the course unless it opens with it. */
export function noteShelfRoute(
  groupId: string,
  { shelf, course }: ShelfView,
  exam?: NearExam,
): RouteLocationNamedRaw {
  const opensWithIt = openShelf(shelf).course?.id === course?.id;
  return {
    name: 'group-note-shelf',
    params: { groupId, shelfKey: shelf.key },
    query: {
      ...(opensWithIt ? {} : { course: course?.id ?? ALL_COURSES }),
      ...(exam ? { exam } : {}),
    },
  };
}

/** The course a shelf's link names: null for all, undefined for none. */
export function shelfCourseOfRoute({
  query,
}: Pick<RouteLocation, 'query'>): string | null | undefined {
  if (typeof query.course !== 'string') return undefined;
  return query.course === ALL_COURSES ? null : query.course;
}

/** The exam whose notes alone a shelf's link asks for, if any. */
export function shelfExamOfRoute({
  query: { exam },
}: Pick<RouteLocation, 'query'>): NearExam | undefined {
  return exam === 'next' || exam === 'last' ? exam : undefined;
}

export function noteRoute(
  groupId: string,
  noteId: string,
): RouteLocationNamedRaw {
  return { name: 'group-note', params: { groupId, noteId } };
}
