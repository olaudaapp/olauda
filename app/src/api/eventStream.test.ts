import { describe, expect, it } from 'vitest';
import { EventStreamParser, eventStreamUrl } from './eventStream';

describe('eventStreamUrl', () => {
  it('leads to a stream without parameters as named', () => {
    expect(eventStreamUrl('/events/public')).toBe('/events/public');
  });

  it('fills in and encodes the path parameters', () => {
    expect(eventStreamUrl('/invites/{token}/events', { token: 'a/b c' })).toBe(
      '/invites/a%2Fb%20c/events',
    );
  });
});

describe('EventStreamParser', () => {
  it('yields each message once its blank line arrived', () => {
    const parser = new EventStreamParser();
    expect(parser.push('data: {"a"')).toEqual([]);
    expect(parser.push(':1}\n')).toEqual([]);
    expect(parser.push('\ndata: two\r\n\r\n')).toEqual(['{"a":1}', 'two']);
  });

  it('joins the data lines of one message and skips comments', () => {
    const parser = new EventStreamParser();
    expect(parser.push(':keep-alive\n\ndata:first\ndata: second\n\n')).toEqual([
      'first\nsecond',
    ]);
  });

  it('leaves named events to their own listeners', () => {
    const parser = new EventStreamParser();
    expect(
      parser.push('event: ping\ndata: x\n\nevent: message\ndata: y\n\n'),
    ).toEqual(['y']);
  });
});
