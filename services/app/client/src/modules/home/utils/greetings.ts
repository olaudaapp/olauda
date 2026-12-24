/** A greeting picked at random, never the same twice in a row. */
export function pickGreeting(
  /** The keys of each group; one is picked first, so a small group counts as much as a large one. */
  groups: readonly (readonly string[])[],
  previous: string | null,
  random: () => number = Math.random,
): string | null {
  const pick = <T>(options: readonly T[]) =>
    options[Math.floor(random() * options.length)];
  const fresh = groups
    .map((keys) => keys.filter((key) => key !== previous))
    .filter((keys) => keys.length > 0);
  return pick(pick(fresh) ?? []) ?? previous;
}
