/** A page Spotlight finds by its title and description. */
export interface SpotlightItem {
  /** The page's path in the app, which also identifies the item. */
  path: string;
  title: string;
  description?: string;
}

/** Which groups' items the device holds, and for whom. */
export interface SpotlightRecord {
  userId: string;
  groups: string[];
}

/** One line of what tells two items apart, its empty parts left out. */
export function spotlightDescription(
  parts: readonly (string | null | undefined)[],
): string | undefined {
  const present = parts.map((part) => part?.trim()).filter(Boolean);
  return present.length > 0 ? present.join(' · ') : undefined;
}

/** Groups whose items stay findable although the user left them. */
export function groupsToForget(
  indexed: readonly string[],
  current: readonly string[],
): string[] {
  const kept = new Set(current);
  return indexed.filter((group) => !kept.has(group));
}

/** The stored record, or `null` when it is missing or unreadable. */
export function parseSpotlightRecord(
  raw: string | null,
): SpotlightRecord | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { userId, groups } = value as Record<string, unknown>;
    if (typeof userId !== 'string' || !Array.isArray(groups)) return null;
    return {
      userId,
      groups: groups.filter((g): g is string => typeof g === 'string'),
    };
  } catch {
    return null;
  }
}
