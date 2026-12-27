import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { it } from 'node:test';
import { replaceQueries } from '../../backend/query-files.mjs';

const folder = (files) => {
  const made = mkdtempSync(path.join(tmpdir(), 'queries-'));
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(path.join(made, name), text);
  }
  return made;
};

it('leaves unchanged queries alone, line endings included', () => {
  const to = folder({
    'query-a.json': '{\r\n  "query": 1\r\n}',
    'query-old.json': '{}',
  });
  const from = folder({
    'query-a.json': '{"query":1}',
    'query-b.json': '{"query":2}',
  });
  assert.deepEqual(replaceQueries(from, to), { changed: 1, removed: 1 });
  assert.deepEqual(readdirSync(to).sort(), ['query-a.json', 'query-b.json']);
  assert.match(readFileSync(path.join(to, 'query-a.json'), 'utf8'), /\r\n/);
});

it('never empties the folder when nothing was written', () => {
  const to = folder({ 'query-a.json': '{}' });
  assert.throws(() => replaceQueries(folder({}), to));
  assert.deepEqual(readdirSync(to), ['query-a.json']);
});
