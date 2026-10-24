import { describe, expect, it, vi } from 'vitest';
import type { AccountActionExitDto } from '@/api/schema';
import {
  ACCOUNT_ACTION_MESSAGE,
  returnToApp,
  type ExitWindow,
} from './returnToApp';

function fakeWindow(opener: { postMessage: () => void } | null): ExitWindow {
  return {
    opener,
    close: vi.fn(),
    location: { assign: vi.fn(), origin: 'https://auth.example.com' },
  };
}

const exit = (
  returnTo: AccountActionExitDto['returnTo'],
): AccountActionExitDto => ({
  action: 'passkey',
  outcome: 'done',
  returnTo,
});

describe('returnToApp', () => {
  it('follows a link, which already carries the outcome', () => {
    const win = fakeWindow(null);
    const url =
      'https://app.example.com/app/callback?accountAction=passkey&outcome=done';

    returnToApp(exit({ to: 'link', url }), win);

    expect(win.location.assign).toHaveBeenCalledWith(url);
    expect(win.close).not.toHaveBeenCalled();
  });

  it('tells only the app window that opened the page, then closes', () => {
    const opener = { postMessage: vi.fn() };
    const win = fakeWindow(opener);

    returnToApp(exit({ to: 'opener' }), win);

    expect(opener.postMessage).toHaveBeenCalledWith(
      { type: ACCOUNT_ACTION_MESSAGE, action: 'passkey', outcome: 'done' },
      new URL(import.meta.env.VITE_APP_URL || '/', 'https://auth.example.com')
        .origin,
    );
    expect(win.close).toHaveBeenCalled();
  });

  it('opens the app when no window waits for the outcome', () => {
    const win = fakeWindow(null);

    returnToApp(exit({ to: 'opener' }), win);

    expect(win.location.assign).toHaveBeenCalled();
    expect(win.close).not.toHaveBeenCalled();
  });
});
