import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import de from '@/i18n/locales/de';
import en from '@/i18n/locales/en';
import es from '@/i18n/locales/es';
import fr from '@/i18n/locales/fr';
import tr from '@/i18n/locales/tr';
import { compileMessage } from './messageCompiler';

type Messages = { [key: string]: string | Messages | unknown[] };

function collectStrings(
  node: unknown,
  prefix = '',
  out: Array<[string, string]> = [],
): Array<[string, string]> {
  if (typeof node === 'string') {
    out.push([prefix, node]);
  } else if (Array.isArray(node)) {
    node.forEach((item, index) =>
      collectStrings(item, `${prefix}.${index}`, out),
    );
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node as Messages)) {
      collectStrings(value, prefix ? `${prefix}.${key}` : key, out);
    }
  }
  return out;
}

describe('compileMessage', () => {
  it('matches vue-i18n’s built-in compiler across every message in every locale', () => {
    const locales = { de, en, es, fr, tr };
    const baseline = createI18n({ legacy: false, locale: 'en' });
    const custom = createI18n({
      legacy: false,
      locale: 'en',
      messageCompiler: compileMessage,
    });

    for (const [locale, messages] of Object.entries(locales)) {
      baseline.global.setLocaleMessage(locale, messages);
      custom.global.setLocaleMessage(locale, messages);
      for (const [key, source] of collectStrings(messages)) {
        const params: Record<string, string | number> = { count: 2 };
        for (const match of source.matchAll(/\{(\w+)\}/g)) {
          const name = match[1]!;
          if (!(name in params)) params[name] = `[${name}]`;
        }

        if (source.includes('|')) {
          for (const count of [0, 1, 2, 5]) {
            const p = { ...params, count };
            expect(
              custom.global.t(key, p, { locale, plural: count }),
              `${locale}:${key} (plural=${count})`,
            ).toBe(baseline.global.t(key, p, { locale, plural: count }));
          }
        } else {
          expect(
            custom.global.t(key, params, { locale }),
            `${locale}:${key}`,
          ).toBe(baseline.global.t(key, params, { locale }));
        }
      }
    }
  });

  it('handles literal escapes and vnode normalization for i18n-t', () => {
    const instance = createI18n({
      legacy: false,
      locale: 'en',
      messageCompiler: compileMessage,
      messages: {
        en: {
          email: "name{'@'}example.com",
          rich: 'Before {part} after',
        },
      },
    });

    expect(instance.global.t('email')).toBe('name@example.com');
    expect(instance.global.t('rich', { part: 'middle' })).toBe(
      'Before middle after',
    );
  });

  it('rejects unsupported syntax by ensuring no locale uses linked or list syntax', () => {
    for (const messages of [de, en, es, fr, tr]) {
      for (const [key, source] of collectStrings(messages)) {
        expect(source, key).not.toMatch(/@[:.]/);
        for (const match of source.matchAll(/\{([^}]*)\}/g)) {
          expect(match[1], `${key}: ${source}`).toMatch(/^(?:'[^']*'|\w+)$/);
        }
      }
    }
  });
});
