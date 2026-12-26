/** More than any menu lists, so groups the user left do not use up the places. */
const KEPT_GROUPS = 10;

/** The groups visited on this device, the last one first. */
export function withVisitedGroup(
  visited: readonly string[],
  groupId: string,
): string[] {
  return [groupId, ...visited.filter((id) => id !== groupId)].slice(
    0,
    KEPT_GROUPS,
  );
}

/** `groups` with those visited last ahead, the others in their own order. */
export function sortByVisit<Group extends { id: string }>(
  groups: readonly Group[],
  visited: readonly string[],
): Group[] {
  const places = new Map(visited.map((id, place) => [id, place]));
  const placeOf = ({ id }: Group) => places.get(id) ?? visited.length;
  return [...groups].sort((a, b) => placeOf(a) - placeOf(b));
}
