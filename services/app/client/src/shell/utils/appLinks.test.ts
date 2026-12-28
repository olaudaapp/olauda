import { describe, expect, it } from 'vitest';
import { appLinkLocation } from './appLinks';

const ORIGIN = 'https://app.olauda.com';
const location = (link: string) => appLinkLocation(new URL(link), ORIGIN);

describe('appLinkLocation', () => {
  it('opens invites, requests to join and group pages with their query', () => {
    expect(location(`${ORIGIN}/invite/abc123`)).toBe('/invite/abc123');
    expect(location(`${ORIGIN}/invite/request/abc123`)).toBe(
      '/invite/request/abc123',
    );
    expect(location(`${ORIGIN}/groups`)).toBe('/groups');
    expect(location(`${ORIGIN}/groups/g1/tasks/t1?x=1#top`)).toBe(
      '/groups/g1/tasks/t1?x=1#top',
    );
  });

  it('leaves other pages and other origins alone', () => {
    expect(location(`${ORIGIN}/app/callback?code=1`)).toBeNull();
    expect(location(`${ORIGIN}/account/security`)).toBeNull();
    expect(location(`${ORIGIN}/groupsx`)).toBeNull();
    expect(location(`${ORIGIN}/invite/a/b`)).toBeNull();
    expect(location('https://evil.example/groups/g1')).toBeNull();
    expect(location('http://app.olauda.com/groups/g1')).toBeNull();
  });
});
