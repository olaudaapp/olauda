import { hashString } from './avatarColor';

/**
 * Drawn characters for people without a picture of their own, each printed in
 * several sets of inks: `<character>-<inks>.webp`.
 */
const PORTRAITS = new Map(
  Object.entries(
    import.meta.glob<string>('@/assets/portraits/*.webp', {
      eager: true,
      query: '?url',
      import: 'default',
    }),
  ).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]),
);
// They are dealt by name alone, so the folder can move.
const FILES = [...PORTRAITS.keys()];

// The hashes of similar names have similar high bits, which decide the bids.
function scramble(hash: number): number {
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/**
 * Every portrait bids for the person and the highest bid wins. So one that is
 * added or dropped changes only whose it is, where counting through the list
 * would deal everybody a new one.
 */
export function dealPortrait(
  personId: string,
  files: readonly string[],
): string | undefined {
  const person = hashString(personId);
  let dealt: string | undefined;
  let highest = -1;
  for (const file of files) {
    const bid = scramble(person ^ hashString(file));
    if (bid > highest) {
      highest = bid;
      dealt = file;
    }
  }
  return dealt;
}

/** The person's portrait, the same one everywhere and under any name. */
export function portraitOf(personId: string): string | undefined {
  const file = dealPortrait(personId, FILES);
  return file && PORTRAITS.get(file);
}
