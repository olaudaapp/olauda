export interface ChangePasswordErrors {
  current?: string;
  new?: string;
}

export interface SetPasswordErrors {
  code?: string;
  new?: string;
}

export interface ForgotPasswordErrors {
  email?: string;
  code?: string;
  password?: string;
}
