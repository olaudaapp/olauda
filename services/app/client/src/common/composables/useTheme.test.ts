import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Mirrors `inlineThemeInitSource` in vite.config.ts.
function normalizeThemeInit(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('theme-init CSP hash', () => {
  it('allows the exact inlined theme-init script in nginx security headers', () => {
    const root = path.resolve(__dirname, '../../..');
    const source = normalizeThemeInit(
      readFileSync(path.join(root, 'public/theme-init.js'), 'utf8'),
    );
    const hash = createHash('sha256').update(source, 'utf8').digest('base64');
    const headers = readFileSync(
      path.join(root, 'nginx/security-headers.conf.template'),
      'utf8',
    );

    expect(headers).toContain(`'sha256-${hash}'`);
  });
});
