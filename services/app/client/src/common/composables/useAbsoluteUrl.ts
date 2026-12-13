import { useRouter, type RouteLocationRaw } from 'vue-router';
import { isNativeApp } from '@/api/platform';

/** Full URLs of app routes, for links shared outside the app. */
export function useAbsoluteUrl() {
  const router = useRouter();

  function absoluteUrl(to: RouteLocationRaw): string {
    // Capacitor's local origin cannot be opened on the recipient's device.
    const origin = isNativeApp
      ? import.meta.env.VITE_APP_URL
      : window.location.origin;
    return new URL(router.resolve(to).href, origin).href;
  }

  return { absoluteUrl };
}
