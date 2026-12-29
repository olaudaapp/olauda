export interface ChangePasswordErrors {
  current?: string;
  new?: string;
}

export interface SetPasswordErrors {
  code?: string;
  new?: string;
}

export interface ChangeEmailErrors {
  email?: string;
  code?: string;
}

export const CONFIRM_INTENTS = [
  'delete-account',
  'remove-password',
  'data-export',
  'deactivate-mfa',
  'unlink-google',
  'unlink-apple',
  'remove-passkey',
] as const;

export type ConfirmIntent = (typeof CONFIRM_INTENTS)[number];

export const isConfirmIntent = (value: string): value is ConfirmIntent =>
  (CONFIRM_INTENTS as readonly string[]).includes(value);
