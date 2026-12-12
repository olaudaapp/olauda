import { describe, expect, it } from 'vitest';
import { googleCalendarUrl, webcalUrl } from './calendarFeed';

const FEED = 'https://api.olauda.com/calendar/0a1b.ics';

describe('webcalUrl', () => {
  it('turns the feed into a subscription link', () => {
    expect(webcalUrl(FEED)).toBe('webcal://api.olauda.com/calendar/0a1b.ics');
    expect(webcalUrl('http://localhost:3000/calendar/0a1b.ics')).toBe(
      'webcal://localhost:3000/calendar/0a1b.ics',
    );
  });
});

describe('googleCalendarUrl', () => {
  it('hands Google the subscription link', () => {
    const url = new URL(googleCalendarUrl(FEED));
    expect(url.origin).toBe('https://calendar.google.com');
    expect(url.searchParams.get('cid')).toBe(
      'webcal://api.olauda.com/calendar/0a1b.ics',
    );
  });
});
