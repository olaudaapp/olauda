/*
 * Chance that falls the same way on every reset, so bookmarks into the seeded
 * data stay valid and a bug seen once can be seen again.
 */
import { createHash } from 'node:crypto';
import { noise } from '../backend/outside/noise.mjs';

/** A stable UUID for what `names` name. */
export function id(...names) {
  const hex = createHash('sha256').update(names.join('/')).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const INVITE_TOKEN_ALPHABET =
  '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** An invite's token in the API's format (`group/invite_token.rs`). */
export const inviteToken = (...names) =>
  [...createHash('sha256').update(names.join('/')).digest()]
    .slice(0, 12)
    .map((byte) => INVITE_TOKEN_ALPHABET[byte % INVITE_TOKEN_ALPHABET.length])
    .join('');

/** From 0 to 1. */
export const chance = (...seed) => noise(...seed);

/** A whole number from `min` to `max`. */
export const between = (min, max, ...seed) =>
  min + Math.floor(noise(...seed) * (max - min + 1));

export const pick = (list, ...seed) =>
  list[Math.floor(noise(...seed) * list.length)];

export const shuffled = (list, ...seed) =>
  list
    .map((value, i) => [noise(...seed, i), value])
    .sort(([a], [b]) => a - b)
    .map(([, value]) => value);
