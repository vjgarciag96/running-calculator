import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unindent } from '../scripts/unindent.ts';

test('unindent drops the indentation of every line of a page', () => {
  const page = '<main>\n  <p>\n\t\t<span>Hi</span>\n  </p>\n</main>\n';

  assert.equal(unindent(page, 'en/index.html'), '<main>\n<p>\n<span>Hi</span>\n</p>\n</main>\n');
});

test('unindent keeps spaces inside a line', () => {
  assert.equal(unindent('    const a = 1;  // b', 'app.js'), 'const a = 1;  // b');
});

test('unindent refuses a script with a template literal across lines', () => {
  const script = 'const a = `one\n    two`;\n';

  assert.throws(() => unindent(script, 'app.js'), /app\.js has a template literal across lines/);
});

test('unindent accepts a script with template literals on one line', () => {
  const script = '    const a = `s${n}` + `-${id}`;\n';

  assert.equal(unindent(script, 'app.js'), 'const a = `s${n}` + `-${id}`;\n');
});

test('unindent accepts a page with a lone backtick', () => {
  assert.equal(unindent('  <code>`</code>\n', 'en/index.html'), '<code>`</code>\n');
});
