import type { Component } from 'vue';
import type { IdentityProvider } from '@/api/schema';
import AuthAppleIcon from '@/modules/auth/components/AuthAppleIcon.vue';
import AuthGoogleIcon from '@/modules/auth/components/AuthGoogleIcon.vue';

/** The providers an account can sign in with, besides a password and passkeys. */
export const PROVIDERS: readonly IdentityProvider[] = ['google', 'apple'];

/** The provider a query parameter names, or `null` for anything else. */
export function identityProvider(value: unknown): IdentityProvider | null {
  return PROVIDERS.find((provider) => provider === value) ?? null;
}

export const providerIcons: Record<IdentityProvider, Component> = {
  google: AuthGoogleIcon,
  apple: AuthAppleIcon,
};
