// Checks the locales against what docs/style-guide.md lets a machine check.
import { describe, expect, it } from 'vitest';
import de from '@/i18n/locales/de';
import en from '@/i18n/locales/en';
import es from '@/i18n/locales/es';
import fr from '@/i18n/locales/fr';
import tr from '@/i18n/locales/tr';

type Messages = { [key: string]: string | Messages | unknown[] };

const sources = import.meta.glob<string>(
  ['/src/**/*.{ts,vue}', '!/src/**/*.test.ts', '!/src/**/*.d.ts'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

/** Texts that hold several lines to pick one from at random. */
const holdsLines = (key: string) =>
  key.startsWith('home.greetings.') || key.startsWith('home.invite.titles.');

/** Every leaf key with its text; arrays (taglines, help sections) count as one leaf. */
function leaves(messages: Messages, prefix = ''): Map<string, unknown> {
  const result = new Map<string, unknown>();
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [k, v] of leaves(value, path)) result.set(k, v);
    } else {
      result.set(path, value);
    }
  }
  return result;
}

const enLeaves = leaves(en);
const deLeaves = leaves(de);
const esLeaves = leaves(es);
const frLeaves = leaves(fr);
const trLeaves = leaves(tr);
const otherLocales = [
  ['de', deLeaves],
  ['es', esLeaves],
  ['fr', frLeaves],
  ['tr', trLeaves],
] as const;
const allLocales = [['en', enLeaves], ...otherLocales] as const;
type Language = (typeof allLocales)[number][0];

const namespaces = Object.keys(en).join('|');
const keyPattern = new RegExp(
  `['"\`]((?:${namespaces})\\.[\\w.-]+?)(\\$\\{|['"\`])`,
  'g',
);
// `:open="announcements.isOpen"` is a Vue expression, not a key.
const vueBinding = /(?:[:@#]|v-)[\w.:-]*="$/;

/** Keys written out in code, and the fixed starts of keys built from enum values. */
const references = (() => {
  const keys = new Set<string>();
  const prefixes = new Set<string>();
  for (const code of Object.values(sources)) {
    for (const match of code.matchAll(keyPattern)) {
      const [quoted, key = '', end] = match;
      if (
        quoted.startsWith('"') &&
        vueBinding.test(code.slice(match.index - 40, match.index + 1))
      ) {
        continue;
      }
      (end === '${' ? prefixes : keys).add(key);
    }
  }
  return { keys, prefixes };
})();

const isNode = (key: string) =>
  [...enLeaves.keys()].some((leaf) => leaf.startsWith(`${key}.`));
const placeholders = (text: unknown) =>
  typeof text === 'string'
    ? [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    : [];

describe('locales', () => {
  it('have the same keys in every language', () => {
    const enKeys = [...enLeaves.keys()].sort();
    for (const [language, map] of otherLocales) {
      expect([...map.keys()].sort(), language).toEqual(enKeys);
    }
  });

  it('use the same placeholders in every language', () => {
    const mismatches: string[] = [];
    for (const [language, map] of otherLocales) {
      for (const [key, text] of enLeaves) {
        if (placeholders(text).join() !== placeholders(map.get(key)).join()) {
          mismatches.push(`${language}:${key}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('have as many lines to pick from in every language', () => {
    const counts = (map: Map<string, unknown>) =>
      [...map]
        .filter(([key]) => holdsLines(key))
        .map(([key, lines]) => [key, (lines as unknown[]).length]);
    for (const [language, map] of otherLocales) {
      expect(counts(map), language).toEqual(counts(enLeaves));
    }
  });

  it('keep the lines to pick from calm', () => {
    const broken = allLocales.flatMap(([language, map]) =>
      [...map]
        .filter(([key]) => holdsLines(key))
        .flatMap(([key, lines]) =>
          (lines as string[])
            .filter((line) => /[!¡'…]|\.$|\.\.\./.test(line))
            .map((line) => `${language}:${key}: ${line}`),
        ),
    );
    expect(broken).toEqual([]);
  });

  it('define every key the code uses', () => {
    const missing = [...references.keys].filter(
      (key) => !enLeaves.has(key) && !isNode(key),
    );
    const missingPrefixes = [...references.prefixes].filter(
      (prefix) =>
        ![...enLeaves.keys()].some(
          (leaf) => leaf.startsWith(prefix) || prefix.startsWith(`${leaf}.`),
        ),
    );
    expect([...missing, ...missingPrefixes]).toEqual([]);
  });

  it('contain no key the code never uses', () => {
    const used = (leaf: string) =>
      references.keys.has(leaf) ||
      [...references.keys].some((key) => leaf.startsWith(`${key}.`)) ||
      [...references.prefixes].some((prefix) => leaf.startsWith(prefix));
    expect([...enLeaves.keys()].filter((leaf) => !used(leaf))).toEqual([]);
  });

  it('follow the wording rules of docs/style-guide.md', () => {
    const isMessage = (key: string) => /\.(errors|success|notices)\./.test(key);
    const isAdmin = (key: string) => key.startsWith('admin.');
    const isGestureVariant = (key: string) => /\.(mouse|touch)$/.test(key);
    type Rule = {
      name: string;
      en?: RegExp;
      de?: RegExp;
      es?: RegExp;
      fr?: RegExp;
      tr?: RegExp;
      breaks?: (text: string, key: string, language: Language) => boolean;
      skip?: (key: string) => boolean;
    };
    const rules: Rule[] = [
      {
        name: 'no "please"',
        en: /\bplease\b/i,
        de: /\bbitte\b/i,
        es: /(?<!\p{L})por favor(?!\p{L})/iu,
        fr: /(?<!\p{L})(?:s’il (?:te|vous) plaît|veuillez)(?!\p{L})/iu,
        tr: /(?<!\p{L})lütfen(?!\p{L})/iu,
      },
      {
        name: 'no exclamation marks',
        breaks: (text) => /[!¡]/.test(text),
      },
      {
        name: 'no "Are you sure"',
        en: /are you sure/i,
        de: /bist du (dir )?sicher/i,
        es: /(?<!\p{L})(?:estás segur[oa]|segur[oa] (?:de )?que quieres)(?!\p{L})/iu,
        fr: /(?<!\p{L})(?:es-tu|tu es|êtes-vous|vous êtes) sûre?s?(?!\p{L})/iu,
        tr: /(?<!\p{L})emin misin(?:iz)?(?!\p{L})/iu,
      },
      {
        name: 'no abbreviations in running text',
        en: /\be\.g\.|\betc\./i,
        de: /z\. ?B\.|\busw\./i,
        es: /(?<!\p{L})(?:p\.\s?ej\.|etc\.)/iu,
        fr: /(?<!\p{L})(?:p\.\s?ex\.|par ex\.|etc\.)/iu,
        tr: /(?<!\p{L})(?:ör\.|vb\.|vs\.)/iu,
      },
      {
        name: 'never "we"',
        en: /\b(we|us|our|we’re|we’ll|we’ve)\b/i,
        de: /\b(wir|uns|unser\w*)\b/i,
        es: /(?<!\p{L})(?:nosotros|nosotras|nos|nuestr[oa]s?)(?!\p{L})/iu,
        fr: /(?<!\p{L})(?:nous|notre|nos)(?!\p{L})/iu,
        tr: /(?<!\p{L})biz(?:i|e|de|den|im\p{L}*)?(?!\p{L})/iu,
      },
      {
        name: 'informal address only',
        es: /(?<!\p{L})usted(?!\p{L})/iu,
        fr: /(?<!\p{L})(?:vous|votre|vos)(?!\p{L})/iu,
        tr: /(?<!\p{L})siz(?:i|e|de|den|in\p{L}*)?(?!\p{L})/iu,
      },
      { name: 'present tense', en: /\bwill\b|\bwon’t\b|’ll\b/i },
      {
        name: 'turn on or off, never enable or disable',
        en: /\b(enable|disable)/i,
        de: /\b(de)?aktivier/i,
        es: /(?<!\p{L})(?:des)?habilit\p{L}*/iu,
        tr: /(?<!\p{L})(?:etkinleştir\p{L}*|devre dışı)/iu,
      },
      {
        name: 'no system words',
        en: /\b(errors?|failed|servers?|tokens?|items?|invalid)\b/i,
        de: /\b(Fehler|fehlgeschlagen|Anfragen?|Server|Token|ungültig\w*)\b/i,
        es: /(?<!\p{L})(?:error(?:es)?|fallid[oa]s?|fall[oó]|fallos|solicitud(?:es)?|servidor(?:es)?|tokens?|elementos?|inválid[oa]s?)(?!\p{L})/iu,
        fr: /(?<!\p{L})(?:erreurs?|échoué(?:e?s)?|échecs?|requêtes?|serveurs?|jetons?|tokens?|éléments?|invalides?)(?!\p{L})/iu,
        tr: /(?<!\p{L})(?:hata(?:lar|lı|sı|sız|yı|ya|da|dan)?|başarısız\p{L}*|[iİ]stek(?:ler\p{L}*|i|e|te|ten)?|[iİ]steğ\p{L}*|sunucu\p{L}*|belirte[çc](?:ler|i|in|e|te|ten)?|token\p{L}*|ö[ğg]e(?:ler\p{L}*|yi|ye|si|de|den)?|geçersiz\p{L}*)(?!\p{L})/iu,
        skip: isAdmin,
      },
      {
        name: 'device-neutral verbs',
        en: /\b(click|tap)/i,
        de: /\b(klick|tipp)/i,
        es: /(?<!\p{L})(?:clics?|clicar|clique\p{L}*|puls(?:a|ar|e|ando)\p{L}*|presion(?:a|ar|e|ando)\p{L}*|toc(?:a|ar|ando)\p{L}*)(?!\p{L})/iu,
        fr: /(?<!\p{L})(?:cliqu\p{L}*|clics?|tapot\p{L}*|appuy\p{L}*|appuie\p{L}*)(?!\p{L})/iu,
        tr: /(?<!\p{L})(?:tıkla\p{L}*|dokun\p{L}*)(?!\p{L})/iu,
        skip: isGestureVariant,
      },
      {
        name: 'typographic apostrophes',
        breaks: (text) => text.replace(/\{'@'\}/g, '').includes("'"),
      },
      {
        name: 'no dots between details',
        breaks: (text) => /[·•]/.test(text),
      },
      {
        name: 'ellipsis character only for progress',
        breaks: (text, key) =>
          text.includes('...') ||
          (text.endsWith('…') && !key.startsWith('common.states.')),
      },
      {
        name: 'messages are full sentences',
        breaks: (text, key) => isMessage(key) && !text.endsWith('.'),
      },
      {
        name: 'no "successfully" in messages',
        en: /successfully|failed/i,
        de: /erfolgreich|fehlgeschlagen/i,
        es: /(?<!\p{L})(?:con éxito|exitos[oa]s?|exitosamente|fallid[oa]s?|fall[oó])(?!\p{L})/iu,
        fr: /(?<!\p{L})(?:avec succès|réussi(?:e?s)?|échoué(?:e?s)?|échecs?)(?!\p{L})/iu,
        tr: /(?<!\p{L})(?:başarıyla|başarılı\p{L}*|başarısız\p{L}*)(?!\p{L})/iu,
        skip: (key) => !isMessage(key),
      },
      {
        name: 'Spanish questions open with ¿',
        breaks: (text, _key, language) =>
          language === 'es' && text.includes('?') && !text.includes('¿'),
      },
      {
        name: 'French non-breaking spaces before punctuation and inside guillemets',
        breaks: (text, _key, language) => {
          if (language !== 'fr') return false;
          const stripped = text.replace(
            /\b(?:https?:\/\/\S+|mailto:\S+|\d{1,2}:\d{2})\b/g,
            '',
          );
          return (
            /(?:^|[^\u00A0])[?;:]/.test(stripped) ||
            /«(?!\u00A0)/.test(stripped) ||
            /(?<!\u00A0)»/.test(stripped)
          );
        },
      },
    ];

    const broken: string[] = [];
    for (const [language, leaves] of allLocales) {
      for (const [key, text] of leaves) {
        if (typeof text !== 'string' || key.startsWith('home.taglines'))
          continue;
        // JS `/iu` does not fold Turkish `İ` (U+0130) to `i`, so fold Turkish
        // text explicitly before testing per-language regexes.
        const target = language === 'tr' ? text.toLocaleLowerCase('tr') : text;
        for (const rule of rules) {
          if (rule.skip?.(key)) continue;
          const pattern = rule[language];
          if (
            (pattern && pattern.test(target)) ||
            rule.breaks?.(text, key, language)
          ) {
            broken.push(`${rule.name} (${language}) ${key}: ${text}`);
          }
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it('write English names in title case', () => {
    const minorWords = new Set(
      'a an the and but or nor as at by for from in into of on onto to with via per'.split(
        ' ',
      ),
    );
    const isName = (key: string) =>
      !key.includes('.options.') &&
      (/\.(title|label|short_title)$/.test(key) ||
        /\.(actions|tabs|columns|sections|fields)\.[\w-]+$/.test(key));
    const lowercaseWord = (text: string) =>
      text
        .replace(/\{\w+\}\w*|“[^”]*”|\([^)]*\)/g, '')
        .split(/[\s-]+/)
        .some(
          (word, index) =>
            /^[a-z]/.test(word) && (index === 0 || !minorWords.has(word)),
        );
    const broken = [...enLeaves].filter(
      ([key, text]) =>
        typeof text === 'string' &&
        isName(key) &&
        !text.endsWith('.') &&
        lowercaseWord(text),
    );
    expect(broken.map(([key, text]) => `${key}: ${String(text)}`)).toEqual([]);
  });
});
