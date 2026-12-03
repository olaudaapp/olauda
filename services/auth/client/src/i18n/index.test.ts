import { describe, expect, it } from 'vitest';
import i18n, {
  initialLocaleReady,
  loadLocale,
  SUPPORTED_LOCALES,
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

    expect(i18n.global.t('account.errors.locked', 0, { locale: 'fr' })).toBe(
      i18n.global.t(
        'account.errors.locked',
        { count: 0 },
        { locale: 'fr', plural: 0 },
      ),
    );
    expect(i18n.global.t('account.errors.locked', 1, { locale: 'fr' })).toBe(
      i18n.global.t(
        'account.errors.locked',
        { count: 1 },
        { locale: 'fr', plural: 0 },
      ),
    );
    expect(i18n.global.t('account.errors.locked', 2, { locale: 'fr' })).toBe(
      i18n.global.t(
        'account.errors.locked',
        { count: 2 },
        { locale: 'fr', plural: 1 },
      ),
    );
    expect(
      i18n.global.t('account.errors.locked', 0, { locale: 'fr' }),
    ).not.toBe('account.errors.locked');

    expect(
      i18n.global.t('auth.notices.recovery_codes_low', 0, { locale: 'fr' }),
    ).toBe(
      i18n.global.t(
        'auth.notices.recovery_codes_low',
        { count: 0 },
        { locale: 'fr', plural: 0 },
      ),
    );
    expect(
      i18n.global.t('auth.notices.recovery_codes_low', 1, { locale: 'fr' }),
    ).toBe(
      i18n.global.t(
        'auth.notices.recovery_codes_low',
        { count: 1 },
        { locale: 'fr', plural: 1 },
      ),
    );
    expect(
      i18n.global.t('auth.notices.recovery_codes_low', 2, { locale: 'fr' }),
    ).toBe(
      i18n.global.t(
        'auth.notices.recovery_codes_low',
        { count: 2 },
        { locale: 'fr', plural: 2 },
      ),
    );
  });
});
