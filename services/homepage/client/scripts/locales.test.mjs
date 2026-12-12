import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

async function readMessages(namespace, language) {
  const path = new URL(`../locales/${namespace}${language}.json`, import.meta.url);
  return JSON.parse(await readFile(path, 'utf8'));
}

// A missing paragraph or interpolation is easy to miss when the fallback locale is readable.
function compareTranslations(source, translation, path) {
  if (typeof source === 'string') {
    assert.equal(typeof translation, 'string', path);
    assert.ok(translation.trim(), path);
    const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
    assert.deepEqual(placeholders(translation), placeholders(source), path);
    return;
  }

  assert.equal(Array.isArray(translation), Array.isArray(source), path);
  assert.deepEqual(Object.keys(translation).sort(), Object.keys(source).sort(), path);
  for (const [key, message] of Object.entries(source)) {
    compareTranslations(message, translation[key], `${path}.${key}`);
  }
}

for (const namespace of ['', 'docs.', 'legal.']) {
  test(`${namespace}en.json has complete translations in all four other languages`, async () => {
    const source = await readMessages(namespace, 'en');
    for (const language of ['de', 'es', 'fr', 'tr']) {
      const translation = await readMessages(namespace, language);
      compareTranslations(source, translation, `${namespace}${language}`);
    }
  });
}
