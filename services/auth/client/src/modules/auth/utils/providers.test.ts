import { describe, expect, it } from 'vitest';
import { parseProvider } from './providers';

describe('parseProvider', () => {
  it('reads the providers the server names', () => {
    expect(parseProvider('google')).toBe('google');
    expect(parseProvider('apple')).toBe('apple');
  });

  it('refuses anything else', () => {
    expect(parseProvider('github')).toBeNull();
    expect(parseProvider(null)).toBeNull();
    expect(parseProvider(['apple'])).toBeNull();
  });
});
