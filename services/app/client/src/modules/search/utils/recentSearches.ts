/** Something picked from the search. Its text is looked up, so it is never out of date. */
export interface RecentSearch {
  /** The id of the `SearchItem`. */
  id: string;
  /** Set for what only this group has, such as a note. */
  groupId?: string;
}

/** What this device remembers, and for whom. */
export interface RecentSearchesRecord {
  userId: string;
  /** The last pick first. */
  searches: RecentSearch[];
}

/**
 * How many searches a group keeps, and as many that belong to none: more than
 * are listed, since what was deleted meanwhile drops out of the list.
 */
export const KEPT_SEARCHES = 16;

/** Puts `search` on top, ahead of those before it. */
export function rememberSearch(
  record: RecentSearchesRecord | null,
  userId: string,
  { id, groupId }: RecentSearch,
): RecentSearchesRecord {
  const earlier = record?.userId === userId ? record.searches : [];
  let kept = 0;
  return {
    userId,
    searches: [
      { id, groupId },
      ...earlier.filter((search) => search.id !== id),
    ].filter((search) => search.groupId !== groupId || ++kept <= KEPT_SEARCHES),
  };
}

/** The searches that lead somewhere while `groupId` is the group on screen. */
export function searchesIn(
  record: RecentSearchesRecord | null,
  userId: string | undefined,
  groupId: string | null,
): RecentSearch[] {
  if (!record || record.userId !== userId) return [];
  return record.searches.filter(
    (search) => !search.groupId || search.groupId === groupId,
  );
}
