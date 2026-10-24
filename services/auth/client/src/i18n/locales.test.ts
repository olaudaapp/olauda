// Checks the locales against what docs/style-guide.md lets a machine check.
import { describe, expect, it } from 'vitest';
import de from '@/i18n/locales/de';
import en from '@/i18n/locales/en';

type Messages = { [key: string]: string | Messages | unknown[] };

const sources = import.meta.glob<string>(
  ['/src/**/*.{ts,vue}', '!/src/**/*.test.ts', '!/src/**/*.d.ts'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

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
    expect([...deLeaves.keys()].sort()).toEqual([...enLeaves.keys()].sort());
  });

  it('use the same placeholders in every language', () => {
    const mismatches = [...enLeaves].filter(
      ([key, text]) =>
        placeholders(text).join() !== placeholders(deLeaves.get(key)).join(),
    );
    expect(mismatches.map(([key]) => key)).toEqual([]);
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
      breaks?: (text: string, key: string) => boolean;
      skip?: (key: string) => boolean;
    };
    const both = (pattern: RegExp) => ({ en: pattern, de: pattern });
    const rules: Rule[] = [
      { name: 'no "please"', ...both(/\bplease\b|\bbitte\b/i) },
      { name: 'no exclamation marks', ...both(/!/) },
      {
        name: 'no "Are you sure"',
        ...both(/are you sure|bist du (dir )?sicher/i),
      },
      {
        name: 'no abbreviations in running text',
        ...both(/\be\.g\.|\betc\.|z\. ?B\.|\busw\./i),
      },
      {
        name: 'never "we"',
        en: /\b(we|us|our|we’re|we’ll|we’ve)\b/i,
        de: /\b(wir|uns|unser\w*)\b/i,
      },
      { name: 'present tense', en: /\bwill\b|\bwon’t\b|’ll\b/i },
      {
        name: 'turn on or off, never enable or disable',
        en: /\b(enable|disable)/i,
        de: /\b(de)?aktivier/i,
      },
      { name: 'private task, never to-do', ...both(/\bto-?dos?\b/i) },
      {
        name: 'no system words',
        en: /\b(errors?|failed|servers?|tokens?|items?|invalid)\b/i,
        de: /\b(Fehler|fehlgeschlagen|Anfragen?|Server|Token|ungültig\w*)\b/i,
        skip: isAdmin,
      },
      {
        name: 'device-neutral verbs',
        en: /\b(click|tap)/i,
        de: /\b(klick|tipp)/i,
        skip: isGestureVariant,
      },
      {
        name: 'typographic apostrophes',
        breaks: (text) => text.replace(/\{'@'\}/g, '').includes("'"),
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
        breaks: (text, key) =>
          isMessage(key) &&
          /successfully|erfolgreich|failed|fehlgeschlagen/i.test(text),
      },
    ];

    const broken: string[] = [];
    for (const [language, leaves] of [
      ['en', enLeaves],
      ['de', deLeaves],
    ] as const) {
      for (const [key, text] of leaves) {
        if (typeof text !== 'string' || key.startsWith('dashboard.taglines'))
          continue;
        for (const rule of rules) {
          if (rule.skip?.(key)) continue;
          const pattern = rule[language];
          if ((pattern && pattern.test(text)) || rule.breaks?.(text, key)) {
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
