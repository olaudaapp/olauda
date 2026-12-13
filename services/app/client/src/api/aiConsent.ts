/**
 * Asks for the member's permission when the API refuses a request because it
 * would hand content to Google Gemini (`AI_PROCESSING_NOT_ALLOWED`). The App
 * Store's review guidelines (5.1.2(i)) require explicit permission before
 * personal data reaches a third party's AI. The client only learns that it is
 * missing; the dialog registers itself here, like reauth, so the client stays
 * free of UI.
 */
type AiConsentHandler = () => Promise<boolean>;

let handler: AiConsentHandler | null = null;

export function setAiConsentHandler(next: AiConsentHandler | null): void {
  handler = next;
}

/** Resolves `true` once the member allowed it and the setting is saved. */
export function requestAiConsent(): Promise<boolean> {
  return handler ? handler() : Promise.resolve(false);
}
