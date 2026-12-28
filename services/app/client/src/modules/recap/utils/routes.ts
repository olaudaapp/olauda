import type { RouteLocationNamedRaw } from 'vue-router';

/** The recap of YYYY-MM-DD days; without any, it opens on the last one it has. */
export function recapRoute(
  groupId: string,
  days: readonly string[] = [],
): RouteLocationNamedRaw {
  return {
    name: 'group-recap',
    params: { groupId },
    query: days.length > 0 ? { days: days.join(',') } : {},
  };
}
