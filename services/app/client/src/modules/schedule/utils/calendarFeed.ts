/**
 * The feed's address for calendar apps, which subscribe to `webcal:` links
 * rather than download them once.
 */
export function webcalUrl(feedUrl: string): string {
  return feedUrl.replace(/^https?:/, 'webcal:');
}

/** Google Calendar's page that adds a calendar by its address. */
export function googleCalendarUrl(feedUrl: string): string {
  const url = new URL('https://calendar.google.com/calendar/r');
  url.searchParams.set('cid', webcalUrl(feedUrl));
  return url.href;
}
