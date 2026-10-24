import { describe, expect, it } from 'vitest';
import i18n, { initialLocaleReady, loadLocale } from '@/i18n';

describe('loadLocale', () => {
  it('loads only the language the app starts in', async () => {
    await initialLocaleReady;
    const started = i18n.global.locale.value;
    const other = started === 'de' ? 'en' : 'de';

    expect(i18n.global.getLocaleMessage(started)).toHaveProperty('common');
    expect(i18n.global.getLocaleMessage(other)).toEqual({});
  });

  it('loads a language once, however often it is asked for', async () => {
    const first = loadLocale('de');
    expect(loadLocale('de')).toBe(first);
    await first;

    expect(i18n.global.getLocaleMessage('de')).toHaveProperty('common');
  });
});
