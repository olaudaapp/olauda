import { describe, expect, it } from 'vitest';
import i18n, {
  chosenLocale,
  initialLocaleReady,
  loadLocale,
  showPageIn,
  SUPPORTED_LOCALES,
  switchLocale,
} from '@/i18n';

describe('loadLocale', () => {
  it('loads only the language the app starts in', async () => {
    await initialLocaleReady;
    const started = i18n.global.locale.value;

    expect(i18n.global.getLocaleMessage(started)).toHaveProperty('common');
    for (const locale of SUPPORTED_LOCALES) {
      if (locale !== started) {
        expect(i18n.global.getLocaleMessage(locale)).toEqual({});
      }
    }
  });

  it('loads a language once, however often it is asked for', async () => {
    const first = loadLocale('de');
    expect(loadLocale('de')).toBe(first);
    await first;

    expect(i18n.global.getLocaleMessage('de')).toHaveProperty('common');
  });

  it('uses singular for zero in French two-part plurals and keeps three-part zero branches', async () => {
    await loadLocale('fr');

    expect(i18n.global.t('tasks.count', 0, { locale: 'fr' })).toBe(
      i18n.global.t('tasks.count', { count: 0 }, { locale: 'fr', plural: 0 }),
    );
    expect(i18n.global.t('tasks.count', 1, { locale: 'fr' })).toBe(
      i18n.global.t('tasks.count', { count: 1 }, { locale: 'fr', plural: 0 }),
    );
    expect(i18n.global.t('tasks.count', 2, { locale: 'fr' })).toBe(
      i18n.global.t('tasks.count', { count: 2 }, { locale: 'fr', plural: 1 }),
    );
    expect(i18n.global.t('tasks.count', 0, { locale: 'fr' })).not.toBe(
      'tasks.count',
    );

    expect(i18n.global.t('tasks.open_count', 0, { locale: 'fr' })).toBe(
      i18n.global.t(
        'tasks.open_count',
        { count: 0 },
        { locale: 'fr', plural: 0 },
      ),
    );
    expect(i18n.global.t('tasks.open_count', 1, { locale: 'fr' })).toBe(
      i18n.global.t(
        'tasks.open_count',
        { count: 1 },
        { locale: 'fr', plural: 1 },
      ),
    );
    expect(i18n.global.t('tasks.open_count', 2, { locale: 'fr' })).toBe(
      i18n.global.t(
        'tasks.open_count',
        { count: 2 },
        { locale: 'fr', plural: 2 },
      ),
    );
  });
});

describe('showPageIn', () => {
  it('overrules the chosen language until the page is left', async () => {
    await Promise.all([loadLocale('en'), switchLocale('de')]);

    showPageIn('en');
    expect(i18n.global.locale.value).toBe('en');
    expect(chosenLocale.value).toBe('de');

    showPageIn(null);
    expect(i18n.global.locale.value).toBe('de');
  });

  it('keeps a language chosen meanwhile for afterwards', async () => {
    showPageIn('en');
    await switchLocale('fr');
    expect(i18n.global.locale.value).toBe('en');

    showPageIn(null);
    expect(i18n.global.locale.value).toBe('fr');
  });
});
