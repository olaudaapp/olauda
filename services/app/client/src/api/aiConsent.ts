/**
 * Asks for the member's permission before the first request that hands what
 * they add to a group to Google Gemini. Describing it in the privacy policy is
 * not enough: the App Store's review guidelines (5.1.2(i)) require explicit
 * permission before personal data reaches a third party's AI. The client only
 * knows which requests do; the dialog registers itself here, like reauth, so
 * the client stays free of UI.
 */
type AiConsentHandler = () => Promise<boolean>;

let handler: AiConsentHandler | null = null;

export function setAiConsentHandler(next: AiConsentHandler | null): void {
  handler = next;
}

/** Resolves `true` once the member allowed it, now or before. */
export function requestAiConsent(): Promise<boolean> {
  return handler ? handler() : Promise.resolve(false);
}

/** A request left unsent because the member did not allow the processing. */
export class AiConsentDeclined extends Error {
  constructor() {
    super('Processing by Google Gemini was not allowed.');
    this.name = 'AiConsentDeclined';
  }
}

const GROUP = '/groups/[^/]+';
const TASK = `${GROUP}/items/[^/]+`;

// What the API hands to Gemini (services/app/server: assets/scan.rs,
// items/duplicates.rs, items/solvable.rs, items/solution.rs, notes/draft.rs,
// announcements/suggestions.rs, schedule/import.rs). Writing a task or its
// files checks it again, so every such write is listed.
const SENT_TO_GEMINI: ReadonlyArray<readonly [method: string, path: RegExp]> = [
  ['POST', new RegExp(`^${GROUP}/items$`)],
  ['PATCH', new RegExp(`^${TASK}$`)],
  ['PATCH', new RegExp(`^${TASK}/note$`)],
  ['POST', new RegExp(`^${TASK}/attachments$`)],
  ['DELETE', new RegExp(`^${TASK}/attachments/[^/]+$`)],
  ['POST', new RegExp(`^${GROUP}/items/uploads$`)],
  ['POST', new RegExp(`^${TASK}/solution$`)],
  ['POST', /^\/uploads\/group-avatar$/],
  ['POST', new RegExp(`^${GROUP}/notes/draft$`)],
  ['POST', new RegExp(`^${GROUP}/admin/announcements/suggestions$`)],
  ['POST', new RegExp(`^${GROUP}/admin/schedule/import-image$`)],
];

/** Whether the API passes what this request carries on to Google Gemini. */
export function sendsContentToGemini(method: string, path: string): boolean {
  const upper = method.toUpperCase();
  return SENT_TO_GEMINI.some(
    ([listed, pattern]) => listed === upper && pattern.test(path),
  );
}
