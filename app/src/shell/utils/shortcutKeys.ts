/**
 * Whether a keystroke is Alt (Option) plus `letter`. On a Mac, Option turns
 * the letter into another character (Option+P types “π”), so the physical key
 * decides there. Elsewhere the typed letter does, which keeps the shortcut on
 * its letter in layouts like AZERTY.
 */
export function isAltLetter(
  event: Pick<KeyboardEvent, 'key' | 'code' | 'altKey' | 'ctrlKey' | 'metaKey'>,
  letter: string,
): boolean {
  if (!event.altKey || event.ctrlKey || event.metaKey) return false;
  return /^[a-z]$/i.test(event.key)
    ? event.key.toLowerCase() === letter
    : event.code === `Key${letter.toUpperCase()}`;
}
