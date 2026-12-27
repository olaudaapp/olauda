/** A number from 0 to 1 that is always the same for the same input. */
export function noise(...input) {
  let hash = 2166136261;
  for (const char of input.join('|')) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 2246822507);
  hash ^= hash >>> 13;
  return (hash >>> 0) / 2 ** 32;
}

/** How busy a school app is at that moment, from 0 at night to 1 before school. */
export function schoolLoad(date) {
  const hour = date.getHours() + date.getMinutes() / 60;
  const bump = (center, width) => Math.exp(-(((hour - center) / width) ** 2));
  const weekday = date.getDay();
  if (weekday === 0) return 0.05 + 0.55 * bump(19, 2.6);
  if (weekday === 6) return 0.05 + 0.15 * bump(15, 4);
  return Math.min(
    1,
    0.03 +
      0.95 * bump(7.6, 0.6) +
      0.45 * bump(10.5, 2.4) +
      0.7 * bump(17.5, 2.8),
  );
}
