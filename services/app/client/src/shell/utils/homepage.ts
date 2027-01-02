// A build without the variable still links to the live pages instead of
// failing as the module loads.
export const HOMEPAGE_URL = (
  (import.meta.env.VITE_HOMEPAGE_URL as string | undefined) ||
  'https://olauda.com'
).replace(/\/$/, '');
