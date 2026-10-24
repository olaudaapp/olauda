// Generates the app's types from the servers' OpenAPI descriptions: the
// API's, and the authorization server's for the native apps' token requests.
// `--check` fails instead of writing when a committed file is outdated.
import { readFile, writeFile } from 'node:fs/promises';
import openapiTS, { astToString } from 'openapi-typescript';
import ts from 'typescript';

const TARGETS = [
  { spec: 'server/openapi.json', output: 'src/api/schema.d.ts' },
  { spec: '../auth/server/openapi.json', output: 'src/api/authSchema.d.ts' },
];

// Files travel as Blobs in the browser, which the default `string` hides.
const BLOB = ts.factory.createTypeReferenceNode('Blob');

let outdated = false;

for (const { spec, output } of TARGETS) {
  const header = `// Generated from ${spec} by scripts/generate-api-types.mjs.
// Do not edit; run \`pnpm api:types\` after changing the API.\n\n`;

  const ast = await openapiTS(new URL(`../../${spec}`, import.meta.url), {
    rootTypes: true,
    rootTypesNoSchemaPrefix: true,
    transform(schema) {
      if (schema.format === 'binary') return BLOB;
    },
  });
  const generated = header + astToString(ast);
  const file = new URL(`../${output}`, import.meta.url);

  if (process.argv.includes('--check')) {
    // Git may check the file out with CRLF line endings on Windows.
    const committed = (await readFile(file, 'utf8').catch(() => '')).replace(
      /\r\n/g,
      '\n',
    );
    if (committed !== generated) {
      console.error(`${output} is outdated; run \`pnpm api:types\`.`);
      outdated = true;
    }
  } else {
    await writeFile(file, generated);
  }
}

if (outdated) process.exit(1);
