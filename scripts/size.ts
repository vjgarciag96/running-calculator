// Checks that each page, with everything it loads, stays within 10 KiB gzipped, so it arrives
// quickly on a slow phone connection. Run after the build: `node scripts/size.ts [root]`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export const BUDGET = 10240;

// Any origin will do: it only resolves paths, and tells a reference to another site apart.
const BASE = 'http://site/';

/**
 * The page and every local file it loads: stylesheet and icon links, module scripts and
 * modulepreloads, and static `import`/`export … from` in those scripts, followed through.
 * Each file is listed once, relative to root. Off-site URLs are ignored.
 */
export function pageFiles(root: string, page: string): string[] {
  const files = new Set<string>();
  const visit = (file: string): void => {
    if (files.has(file)) {
      return;
    }
    files.add(file);
    for (const reference of references(readFileSync(join(root, file), 'utf8'), file)) {
      const url = new URL(reference, BASE + file);
      if (url.origin === new URL(BASE).origin) {
        visit(decodeURIComponent(url.pathname.slice(1)));
      }
    }
  };
  visit(page);
  return [...files];
}

// What a file loads, as written in it. tsc writes plain `from './x.js'`, with comments removed,
// so patterns are enough.
function references(text: string, file: string): string[] {
  if (file.endsWith('.html')) {
    const links = [...text.matchAll(/<link\b[^>]*>/g)]
      .map(([tag]) => tag)
      .filter((tag) => /\brel="(stylesheet|icon|modulepreload)"/.test(tag));
    const scripts = [...text.matchAll(/<script\b[^>]*>/g)].map(([tag]) => tag);
    return [...links, ...scripts].flatMap((tag) =>
      [...tag.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(([, url]) => url)
    );
  }
  if (file.endsWith('.js')) {
    return [...text.matchAll(/\b(?:from|import)\s*['"]([^'"]+)['"]/g)].map(([, url]) => url);
  }
  return [];
}

/** Each index.html under root as its URL path ('/', '/en/', '/en/distance/') with its total gzip -9 bytes. */
export function pageSizes(root: string): { path: string; bytes: number }[] {
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file === 'index.html' || file.endsWith('/index.html'))
    .map((page) => ({
      path: `/${page.slice(0, -'index.html'.length)}`,
      bytes: pageFiles(root, page)
        .map((file) => gzipSync(readFileSync(join(root, file)), { level: 9 }).length)
        .reduce((sum, bytes) => sum + bytes, 0),
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

if (import.meta.filename === process.argv[1]) {
  const sizes = pageSizes(process.argv[2] ?? 'site');
  for (const { path, bytes } of sizes) {
    console.log(`${path} ${bytes} B gzipped (budget ${BUDGET})`);
  }
  if (sizes.some(({ bytes }) => bytes > BUDGET)) {
    process.exitCode = 1;
  }
}
