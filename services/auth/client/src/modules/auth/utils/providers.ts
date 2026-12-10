import type { Component } from 'vue';
import type { Provider } from '@/api/schema';
import AuthAppleIcon from '@/modules/auth/components/AuthAppleIcon.vue';
import AuthGoogleIcon from '@/modules/auth/components/AuthGoogleIcon.vue';

/** The providers in the order the pages offer them. */
export const PROVIDERS: readonly Provider[] = ['google', 'apple'];

export const PROVIDER_ICONS: Record<Provider, Component> = {
  google: AuthGoogleIcon,
  apple: AuthAppleIcon,
};

/** The provider a value from the address names, or `null`. */
export function parseProvider(value: unknown): Provider | null {
  return PROVIDERS.find((provider) => provider === value) ?? null;
}
