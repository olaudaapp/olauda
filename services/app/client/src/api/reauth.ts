/** The sensitive API request that triggered identity confirmation. */
export interface ReauthRequest {
  method: string;
  path: string;
}

/**
 * Asks the user to confirm who they are when the API requires a recent sign-in.
 * The API client only knows that a confirmation is needed; the handler that
 * starts it registers itself here, so the client stays free of UI.
 */
type ReauthHandler = (request: ReauthRequest) => Promise<boolean>;

let handler: ReauthHandler | null = null;

export function setReauthHandler(next: ReauthHandler | null): void {
  handler = next;
}

/** Resolves `true` once the user confirmed, `false` if they cancelled. */
export function requestReauth(request: ReauthRequest): Promise<boolean> {
  return handler ? handler(request) : Promise.resolve(false);
}
