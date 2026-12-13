// Drops the indentation from the pages and scripts the build writes, which costs bytes on every
// page and shows nothing. Run after tsc and pages.ts: `node scripts/unindent.ts [root]`.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * `text` with each line's leading spaces and tabs removed. Throws for a script with a template
 * literal across lines, since its indentation would be its text.
 */
export function unindent(text: string, file: string): string {
  if (file.endsWith('.js') && text.split('\n').some((line) => line.split('`').length % 2 === 0)) {
    throw new Error(`${file} has a template literal across lines`);
  }
  return text.replace(/^[ \t]+/gm, '');
}

if (import.meta.filename === process.argv[1]) {
  const root = process.argv[2] ?? 'site';
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (file.endsWith('.js') || file.endsWith('.html')) {
      const path = join(root, file);
      writeFileSync(path, unindent(readFileSync(path, 'utf8'), file));
    }
  }
}
