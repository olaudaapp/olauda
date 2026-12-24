import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { DOCS_ARTICLES } from '../app/utils/docs.ts';
import { excerptOf, searchDocs, searchTextOf } from '../app/utils/docsSearch.ts';
import { parseDocsText, plainDocsText } from '../app/utils/docsText.ts';

const LANGUAGES = ['en', 'de', 'es', 'fr', 'tr'];
const written = DOCS_ARTICLES.filter(({ slugs }) => slugs);
const isWritten = (id) => written.some((article) => article.id === id);

const readJson = async (path) =>
  JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), 'utf8'));
const readArticle = (language, id) => readJson(`content/docs/${language}/${id}.json`);

const textsOf = (blocks) =>
  blocks.flatMap((block) => {
    if (typeof block === 'string') return block;
    if (block.widget) return [];
    if (block.terms) return block.terms.flatMap(({ term, text }) => [term, text]);
    if (block.shortcuts) return block.shortcuts.map(({ text }) => text);
    return block.steps ?? block.list ?? block.note;
  });

/** What has to match across languages: everything but the wording. */
const shapeOf = (sections) =>
  sections.map(({ id, blocks }) => ({
    id,
    blocks: blocks.map((block) => {
      if (typeof block === 'string') return 'text';
      const [[kind, value]] = Object.entries(block);
      if (kind === 'widget') return value;
      if (kind === 'shortcuts') return value.map(({ keys }) => keys);
      return Array.isArray(value) ? [kind, value.length] : kind;
    }),
    marks: textsOf(blocks)
      .flatMap(parseDocsText)
      .flatMap((part) =>
        part.kind === 'link' ? part.target : part.kind === 'icon' ? part.name : [],
      )
      .sort(),
  }));

test('every article is written in every language, and nothing else is', async () => {
  for (const language of LANGUAGES) {
    const files = await readdir(new URL(`../content/docs/${language}`, import.meta.url));
    assert.deepEqual(files.sort(), written.map(({ id }) => `${id}.json`).sort(), language);
  }
});

test('translations have the same sections, steps, links and icons', async () => {
  for (const { id } of written) {
    const source = shapeOf(await readArticle('en', id));
    for (const language of LANGUAGES) {
      assert.deepEqual(shapeOf(await readArticle(language, id)), source, `${language}/${id}`);
    }
  }
});

test('links lead to an article and section that exist', async () => {
  const sections = new Map(DOCS_ARTICLES.map(({ id }) => [id, []]));
  for (const { id } of written) sections.set(id, await readArticle('en', id));

  for (const [article, content] of sections) {
    for (const part of content.flatMap(({ blocks }) => textsOf(blocks)).flatMap(parseDocsText)) {
      if (part.kind !== 'link' || /^[a-z]+:/.test(part.target)) continue;
      const [target, section] = part.target.split('#');
      assert.ok(sections.has(target), `${article}: ${part.target}`);
      const ids = sections.get(target).map(({ id }) => id);
      assert.ok(!section || ids.includes(section), `${article}: ${part.target}`);
    }
  }
});

test('every icon in the texts is one the page can show', async () => {
  const component = await readFile(
    new URL('../app/components/docs/Text.vue', import.meta.url),
    'utf8',
  );
  const [icons] = component.match(/const ICONS[^}]+}/);
  for (const { id } of written) {
    const parts = (await readArticle('en', id))
      .flatMap(({ blocks }) => textsOf(blocks))
      .flatMap(parseDocsText);
    for (const part of parts) {
      if (part.kind === 'icon') assert.match(icons, new RegExp(`\\b${part.name}'?:`), id);
    }
  }
});

test('addresses are unique per language', () => {
  for (const language of LANGUAGES) {
    const slugs = written.map(({ slugs }) => slugs[language]);
    assert.equal(new Set(slugs).size, slugs.length, language);
    for (const slug of slugs) assert.match(slug, /^[a-z]+(-[a-z]+)*$/);
  }
});

test('marks are split from the text', () => {
  assert.deepEqual(parseDocsText('Select :plus: **Add** or [read on](tasks#add).'), [
    { kind: 'text', text: 'Select ' },
    { kind: 'icon', name: 'plus' },
    { kind: 'text', text: ' ' },
    { kind: 'strong', text: 'Add' },
    { kind: 'text', text: ' or ' },
    { kind: 'link', text: 'read on', target: 'tasks#add' },
    { kind: 'text', text: '.' },
  ]);
  assert.equal(plainDocsText('Select :plus: **Add**.'), 'Select Add.');
  assert.equal(plainDocsText('Due at 11:59 PM'), 'Due at 11:59 PM');
});

async function entriesOf(language) {
  const { articles } = (await readJson(`locales/docs.${language}.json`)).docs;
  const perArticle = await Promise.all(
    DOCS_ARTICLES.map(async ({ id }) => [
      {
        article: id,
        title: articles[id].title,
        keywords: articles[id].keywords,
        text: articles[id].description,
      },
      ...(isWritten(id) ? await readArticle(language, id) : []).map((section) => ({
        article: id,
        section: section.id,
        title: section.title,
        parent: articles[id].title,
        text: searchTextOf(section.blocks),
      })),
    ]),
  );
  return perArticle.flat();
}

test('the search finds what people ask for, in their words', async () => {
  const QUERIES = [
    ['en', 'how do I add homework', 'tasks'],
    ['en', 'how can I cancel a lesson', 'schedule-changes'],
    ['en', 'dark mode', 'preferences'],
    ['en', 'forgot password', 'security'],
    ['en', 'invite', 'members'],
    ['en', 'google calendar', 'calendar'],
    ['en', 'delete account', 'your-data'],
    ['en', 'claude', 'ai-assistants'],
    ['de', 'stunde fällt aus', 'schedule-changes'],
    ['de', 'planaenderung', 'schedule-changes'],
    ['de', 'passwort vergessen', 'security'],
    ['de', 'wie trage ich hausaufgaben ein', 'tasks'],
    ['de', 'gruppe verlassen', 'groups'],
    ['de', 'wie lade ich jemanden ein', 'members'],
    ['es', 'eliminar cuenta', 'your-data'],
    ['es', 'camara pizarra', 'notes'],
    ['fr', 'mot de passe oublie', 'security'],
    ['tr', 'gorev ekle', 'tasks'],
    ['tr', 'karanlık mod', 'preferences'],
  ];
  for (const [language, query, article] of QUERIES) {
    const found = searchDocs(await entriesOf(language), query, 3).map((entry) => entry.article);
    assert.ok(found.includes(article), `${language}: “${query}” found ${found}`);
  }
  assert.deepEqual(searchDocs(await entriesOf('en'), 'xylophone'), []);
  assert.deepEqual(searchDocs(await entriesOf('en'), '  '), []);
});

test('an excerpt shows the sentence that matched', () => {
  assert.equal(excerptOf('One is first. Two is second.', 'two'), 'Two is second.');
  assert.equal(excerptOf('One is first. Two is second.', 'nothing'), 'One is first.');
  assert.equal(excerptOf('Open app.olauda.com now.', 'open'), 'Open app.olauda.com now.');
});
