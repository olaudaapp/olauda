/** Home as a member had it open, without longer pauses. */
export interface HomeVisit {
  /** Whose it is, as members can share a device. */
  userId: string;
  startedAt: number;
  lastSeenAt: number;
  /** When the visit before this one ended; null on the first. */
  previousSeenAt: number | null;
}

/** Coming back within this time continues the visit. */
const VISIT_GAP_MS = 30 * 60 * 1000;

/** The visit `now` belongs to: the known one, or a new one after a pause. */
export function continueVisit(
  known: HomeVisit | null,
  userId: string,
  now: Date,
): HomeVisit {
  const lastSeenAt = now.getTime();
  if (known?.userId !== userId) {
    return {
      userId,
      startedAt: lastSeenAt,
      lastSeenAt,
      previousSeenAt: null,
    };
  }
  if (lastSeenAt - known.lastSeenAt <= VISIT_GAP_MS) {
    return { ...known, lastSeenAt };
  }
  return {
    userId,
    startedAt: lastSeenAt,
    lastSeenAt,
    previousSeenAt: known.lastSeenAt,
  };
}
