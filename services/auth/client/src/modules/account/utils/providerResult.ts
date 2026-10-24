import type { LocationQuery } from 'vue-router';
import type { IdentityProvider } from '@/api/schema';
import { PROVIDERS } from '@/modules/auth/utils/providers';

/**
 * What a round trip to Google or Apple brought back to the page of an
 * account action, under the provider's name in the query.
 */
export type ProviderResult = { provider: IdentityProvider } & (
  | { kind: 'confirmed' | 'second-factor' | 'linked' }
  | { kind: 'error'; reason: string | null }
);

const SUCCESSES = ['confirmed', 'second-factor', 'linked'] as const;

/** The result in the page's query, or `null` without one. */
export function providerResult(query: LocationQuery): ProviderResult | null {
  const provider = PROVIDERS.find(
    (provider) => typeof query[provider] === 'string',
  );
  if (!provider) return null;

  const result = query[provider];
  const success = SUCCESSES.find((kind) => kind === result);
  if (success) return { provider, kind: success };

  const reason = query.reason;
  return {
    provider,
    kind: 'error',
    reason: typeof reason === 'string' ? reason : null,
  };
}
