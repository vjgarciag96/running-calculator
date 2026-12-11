import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { pageFiles, pageSizes } from '../scripts/size.ts';

const SCRIPT = fileURLToPath(new URL('../scripts/size.ts', import.meta.url));

/** A fresh site root holding `files`, by path. */
function site(files: Record<string, string | Buffer>): string {
  const root = mkdtempSync(join(tmpdir(), 'size-'));
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  }
  return root;
}

/** `bytes` bytes that gzip can't shrink, the same on every run. */
function incompressible(bytes: number): Buffer {
  const blocks = [];
  for (let i = 0; i * 32 < bytes; i++) {
    blocks.push(createHash('sha256').update(String(i)).digest());
  }
  return Buffer.concat(blocks).subarray(0, bytes);
}

test('pageFiles follows links, scripts, preloads and imports in imported scripts', () => {
  const root = site({
    'en/index.html':
      `<link rel="icon" href="../icon.svg"><link rel="stylesheet" href="../styles.css">
<script type="module" src="../app.js"></script><link rel="modulepreload" href="../format.js">`,
    'icon.svg': '<svg/>',
    'styles.css': 'body{}',
    'app.js': `import { a } from './inputs.js';`,
    'inputs.js': `export { b } from './pace.js';`,
    'pace.js': 'export const b = 1;',
    'format.js': 'export const c = 1;',
  });

  const files = pageFiles(root, 'en/index.html');

  assert.deepEqual(files.sort(), [
    'app.js',
    'en/index.html',
    'format.js',
    'icon.svg',
    'inputs.js',
    'pace.js',
    'styles.css',
  ]);
});

test('pageFiles lists a file loaded from several places once, even when scripts import each other', () => {
  const root = site({
    'index.html': `<script type="module" src="app.js"></script>
<link rel="modulepreload" href="strings.js">`,
    'app.js': `import { a } from './strings.js';\nimport './strings.js';`,
    'strings.js': `import './app.js';\nexport const a = 1;`,
  });

  const files = pageFiles(root, 'index.html');

  assert.deepEqual(files.sort(), ['app.js', 'index.html', 'strings.js']);
});

test('pageFiles skips files on other sites', () => {
  const root = site({
    'index.html': `<link rel="stylesheet" href="https://example.com/styles.css">
<link rel="canonical" href="https://example.com/">
<script src="//cdn.example.com/app.js"></script>`,
  });

  const files = pageFiles(root, 'index.html');

  assert.deepEqual(files, ['index.html']);
});

test('pageFiles does not count the pages a page links to', () => {
  const root = site({
    'en/index.html': `<link rel="alternate" hreflang="es" href="../es/index.html">`,
    'es/index.html': '<p>es</p>',
  });

  const files = pageFiles(root, 'en/index.html');

  assert.deepEqual(files, ['en/index.html']);
});

test('pageSizes names each page by its path on the site', () => {
  const root = site({
    'index.html': '<p>root</p>',
    'en/index.html': '<p>en</p>',
    'en/distance/index.html': '<p>distance</p>',
    'styles.css': 'body{}',
  });

  const paths = pageSizes(root).map(({ path }) => path);

  assert.deepEqual(paths, ['/', '/en/', '/en/distance/']);
});

test('the size check passes a page within the budget', () => {
  const root = site({
    'index.html': '<link rel="stylesheet" href="a.css">',
    'a.css': incompressible(6000),
  });

  const run = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });

  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test('the size check fails a page that loads more than the budget, counting every file', () => {
  const root = site({
    'index.html': '<link rel="stylesheet" href="a.css"><link rel="icon" href="b.css">',
    'a.css': incompressible(6000),
    'b.css': incompressible(6000),
  });

  const run = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });

  assert.equal(run.status, 1, run.stdout);
});
