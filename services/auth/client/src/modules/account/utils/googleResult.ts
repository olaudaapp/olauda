import type { LocationQuery } from 'vue-router';

/** What a round trip to Google brought back to the page of an account action. */
export type GoogleResult =
  | { kind: 'confirmed' | 'second-factor' | 'linked' }
  | { kind: 'error'; reason: string | null };

const SUCCESSES = ['confirmed', 'second-factor', 'linked'] as const;

/** The result in the page's query, or `null` without one. */
export function googleResult(query: LocationQuery): GoogleResult | null {
  const result = query.google;
  if (typeof result !== 'string') return null;

  const success = SUCCESSES.find((kind) => kind === result);
  if (success) return { kind: success };

  const reason = query.reason;
  return { kind: 'error', reason: typeof reason === 'string' ? reason : null };
}
