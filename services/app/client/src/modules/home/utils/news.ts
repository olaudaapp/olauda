/** What others added to the group since an instant, in the order it came in. */
export function addedByOthersSince<
  T extends { createdAt: string; createdBy?: string | null },
>(entries: readonly T[], since: Date, userId: string | undefined): T[] {
  return entries.filter(
    ({ createdAt, createdBy }) =>
      new Date(createdAt) > since && (!createdBy || createdBy !== userId),
  );
}
