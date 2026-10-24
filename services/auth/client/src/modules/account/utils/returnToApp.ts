import type { AccountActionExitDto } from '@/api/schema';

/** Where the app lives, the only window an account action reports to. */
const APP_URL: string = import.meta.env.VITE_APP_URL || '/';

/**
 * What the app window that opened an account action receives. The app
 * matches the type, so both sides keep the same string.
 */
export const ACCOUNT_ACTION_MESSAGE = 'olauda:account-action';

export interface AccountActionMessage {
  type: typeof ACCOUNT_ACTION_MESSAGE;
  action: AccountActionExitDto['action'];
  outcome: AccountActionExitDto['outcome'];
}

/** The parts of the window an exit uses, so tests can stand in for it. */
export type ExitWindow = Pick<Window, 'opener' | 'close'> & {
  location: Pick<Location, 'assign' | 'origin'>;
};

/**
 * Hands the outcome back to the app: as a message to the app window that
 * opened this one, which then closes, or by following the link that carries
 * it, such as the one a native app is opened with.
 */
export function returnToApp(exit: AccountActionExitDto, win: ExitWindow): void {
  if (exit.returnTo.to === 'link') {
    win.location.assign(exit.returnTo.url);
    return;
  }

  const opener = win.opener as Window | null;
  if (!opener) {
    // Opened some other way, the page has nobody to tell; the app shows the
    // change when it loads.
    win.location.assign(APP_URL);
    return;
  }

  const message: AccountActionMessage = {
    type: ACCOUNT_ACTION_MESSAGE,
    action: exit.action,
    outcome: exit.outcome,
  };
  opener.postMessage(message, new URL(APP_URL, win.location.origin).origin);
  win.close();
}
