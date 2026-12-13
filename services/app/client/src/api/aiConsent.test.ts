import { afterEach, describe, expect, it } from 'vitest';
import {
  requestAiConsent,
  sendsContentToGemini,
  setAiConsentHandler,
} from './aiConsent';

const GROUP = '/groups/0b6c1f9e-3a52-4d0e-9a51-7f5e2a4c8d10';
const TASK = `${GROUP}/items/5d2a9c41-8e7b-4f3a-b6d0-1c9e8f7a2b34`;

describe('sendsContentToGemini', () => {
  it.each([
    ['POST', `${GROUP}/items`],
    ['PATCH', TASK],
    ['PATCH', `${TASK}/note`],
    ['POST', `${TASK}/attachments`],
    ['DELETE', `${TASK}/attachments/7`],
    ['POST', `${GROUP}/items/uploads`],
    ['POST', `${TASK}/solution`],
    ['POST', '/uploads/group-avatar'],
    ['POST', `${GROUP}/notes/draft`],
    ['POST', `${GROUP}/admin/announcements/suggestions`],
    ['POST', `${GROUP}/admin/schedule/import-image`],
  ])('covers %s %s', (method, path) => {
    expect(sendsContentToGemini(method, path)).toBe(true);
  });

  it.each([
    ['GET', `${GROUP}/items`],
    ['DELETE', TASK],
    ['POST', `${GROUP}/items/reports`],
    ['POST', `${GROUP}/notes`],
    ['POST', `${GROUP}/admin/announcements`],
    ['PUT', '/user/dismissed-notices/aiProcessing'],
  ])('leaves out %s %s', (method, path) => {
    expect(sendsContentToGemini(method, path)).toBe(false);
  });

  it('matches the method in any case', () => {
    expect(sendsContentToGemini('post', `${GROUP}/items`)).toBe(true);
  });
});

describe('requestAiConsent', () => {
  afterEach(() => setAiConsentHandler(null));

  it('refuses while no dialog can ask', async () => {
    await expect(requestAiConsent()).resolves.toBe(false);
  });

  it('answers with the dialog', async () => {
    setAiConsentHandler(() => Promise.resolve(true));
    await expect(requestAiConsent()).resolves.toBe(true);
  });
});
