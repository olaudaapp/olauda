/** A task or note the user opened. Its title is looked up, so it is never out of date. */
export interface RecentPage {
  groupId: string;
  kind: 'task' | 'note';
  id: string;
  /** In ms since the epoch. */
  openedAt: number;
}

/** What this device remembers, and for whom. */
export interface RecentPagesRecord {
  userId: string;
  /** The page that joined last first. */
  pages: RecentPage[];
}

/**
 * How many pages a group keeps: more than are listed, since those deleted or
 * archived meanwhile drop out of the list.
 */
export const KEPT_PAGES_PER_GROUP = 16;

const isSamePage = (a: RecentPage, b: RecentPage) =>
  a.kind === b.kind && a.id === b.id && a.groupId === b.groupId;

/** The task or note a route shows, if any. */
export function pageOfRoute(
  { name, params }: { name?: unknown; params: Record<string, unknown> },
  openedAt: number,
): RecentPage | null {
  const { groupId } = params;
  if (typeof groupId !== 'string') return null;
  if (name === 'group-task' && typeof params.taskId === 'string') {
    return { groupId, kind: 'task', id: params.taskId, openedAt };
  }
  if (name === 'group-note' && typeof params.noteId === 'string') {
    return { groupId, kind: 'note', id: params.noteId, openedAt };
  }
  return null;
}

/**
 * Remembers that `page` was opened. A page already listed keeps its place, so
 * the list never rearranges under the pointer that chose from it; a new one
 * joins on top and pushes out the one not opened for the longest time.
 */
export function rememberPage(
  record: RecentPagesRecord | null,
  userId: string,
  page: RecentPage,
): RecentPagesRecord {
  const pages = record?.userId === userId ? record.pages : [];
  if (pages.some((other) => isSamePage(other, page))) {
    return {
      userId,
      pages: pages.map((other) => (isSamePage(other, page) ? page : other)),
    };
  }

  const ofGroup = pages.filter(({ groupId }) => groupId === page.groupId);
  const oldest =
    ofGroup.length >= KEPT_PAGES_PER_GROUP
      ? ofGroup.reduce((a, b) => (b.openedAt < a.openedAt ? b : a))
      : null;
  return { userId, pages: [page, ...pages.filter((p) => p !== oldest)] };
}
