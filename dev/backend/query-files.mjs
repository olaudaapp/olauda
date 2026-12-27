import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));

export function replaceQueries(from, to) {
  const queries = readdirSync(from).filter((file) => file.startsWith('query-'));
  if (queries.length === 0) throw new Error('No query was written.');

  let changed = 0;
  for (const file of queries) {
    const current = path.join(to, file);
    const query = read(path.join(from, file));
    // Line endings alone are no change.
    if (existsSync(current) && isDeepStrictEqual(read(current), query))
      continue;
    writeFileSync(current, `${JSON.stringify(query, null, 2)}\n`);
    changed++;
  }
  const stale = readdirSync(to).filter(
    (file) => file.startsWith('query-') && !queries.includes(file),
  );
  for (const file of stale) rmSync(path.join(to, file));
  return { changed, removed: stale.length };
}
