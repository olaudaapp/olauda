import { describe, expect, it } from 'vitest';
import { parseLastSignIn } from './lastSignIn';

describe('parseLastSignIn', () => {
  it('finds the method among other cookies', () => {
    expect(parseLastSignIn('a=1; __Host-last_sign_in=google; b=2')).toBe(
      'google',
    );
    expect(parseLastSignIn('__Host-last_sign_in=password')).toBe('password');
  });

  it('knows nothing on a first visit', () => {
    expect(parseLastSignIn('')).toBeNull();
    expect(parseLastSignIn('last_sign_in=google')).toBeNull();
  });

  it('refuses a method the page has no text for', () => {
    expect(parseLastSignIn('__Host-last_sign_in=github')).toBeNull();
    expect(parseLastSignIn('__Host-last_sign_in=')).toBeNull();
  });
});
