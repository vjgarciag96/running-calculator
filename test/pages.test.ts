import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { page, robots, rootPage, sitemap } from '../scripts/pages.ts';
import { STRINGS } from '../src/strings.ts';

const template = readFileSync(new URL('../src/page.html', import.meta.url), 'utf8');

test('page puts the locale, title and description in the head', () => {
  const html = page(template, 'es');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /<title>Calculadora de ritmo<\/title>/);
  assert.ok(html.includes(`<meta name="description" content="${STRINGS.es.description}">`));
});

test('page fills every data-t with the locale text', () => {
  const html = page(template, 'es');
  assert.doesNotMatch(html, /data-t=/);
  assert.match(html, /<legend>Distancia<\/legend>/);
  assert.match(html, /<span>Media maratón<\/span>/);
});

test('page has no mode toggle, Goal legend or results block', () => {
  const html = page(template, 'es');

  assert.doesNotMatch(html, /name="mode"/, 'mode toggle');
  assert.doesNotMatch(html, /<legend>Objetivo<\/legend>/, 'Goal legend');
  assert.doesNotMatch(html, /<output/, 'results block');
});

test('the Spanish page labels and tags both boxes', () => {
  const html = page(template, 'es');

  assert.match(
    html,
    /<label for="time">Tiempo final<\/label><span id="time-tag" class="tag">Tu objetivo<\/span>/,
  );
  assert.match(
    html,
    /<label for="pace">Ritmo por km<\/label><span id="pace-tag" class="tag">Calculado<\/span>/,
  );
});

test('the English page labels and tags both boxes', () => {
  const html = page(template, 'en');

  assert.match(
    html,
    /<label for="time">Finish time<\/label><span id="time-tag" class="tag">Your goal<\/span>/,
  );
  assert.match(
    html,
    /<label for="pace">Pace per km<\/label><span id="pace-tag" class="tag">Calculated<\/span>/,
  );
});

test('the English page has a hidden heading that names the calculator', () => {
  const html = page(template, 'en');

  assert.match(
    html,
    /<h1 class="sr">Running calculator: pace, finish time and 1 km splits<\/h1>/,
  );
});

test('the Spanish page has a hidden heading that names the calculator', () => {
  const html = page(template, 'es');

  assert.match(html, /<h1 class="sr">Calculadora de ritmo: tiempo final y parciales de 1 km<\/h1>/);
});

test('page has no help line', () => {
  const html = page(template, 'en');

  assert.doesNotMatch(html, /id="help"/);
});

test('the hub opens on the 10K with a 50:00 goal and a 5:00 pace', () => {
  const html = page(template, 'en');

  assert.deepEqual(formState(html), { checked: ['10k'], time: '5000', pace: '500' });
});

test('the form opts out of restoring its fields on reload', () => {
  const html = page(template, 'en');

  assert.match(html, /<form autocomplete="off">/);
});

test('page fails on a data-t with no string', () => {
  assert.throws(() => page('<p data-t="nope">x</p>', 'en'), /nope/);
});

test('pages link to each other when the origin is known', () => {
  const html = page(template, 'es', { origin: 'https://example.com' });
  assert.ok(html.includes('<link rel="canonical" href="https://example.com/es/">'));
  assert.ok(html.includes('<link rel="alternate" hreflang="en" href="https://example.com/en/">'));
  assert.ok(
    html.includes('<link rel="alternate" hreflang="x-default" href="https://example.com/">'),
  );
  assert.ok(
    rootPage('https://example.com').includes('<link rel="canonical" href="https://example.com/">'),
  );
});

test('without the origin there are no links to alternates', () => {
  assert.ok(!page(template, 'en').includes('hreflang'));
});

// Each distance page, with the text it is found by and the distance and goal it opens on.
const DISTANCE_PAGES = [
  {
    locale: 'en',
    preset: '5k',
    path: 'en/5k/',
    en: 'en/5k/',
    es: 'es/5k/',
    title: '5K pace calculator',
    description:
      'Pace per km, finish time and 1 km splits for a 5K (5 km), with the world records.',
    heading: '5K pace calculator: finish time and 1 km splits',
    form: { checked: ['5k'], time: '2500', pace: '500' },
  },
  {
    locale: 'en',
    preset: '10k',
    path: 'en/10k/',
    en: 'en/10k/',
    es: 'es/10k/',
    title: '10K pace calculator',
    description:
      'Pace per km, finish time and 1 km splits for a 10K (10 km), with the world records.',
    heading: '10K pace calculator: finish time and 1 km splits',
    form: { checked: ['10k'], time: '5000', pace: '500' },
  },
  {
    locale: 'en',
    preset: 'half',
    path: 'en/half-marathon/',
    en: 'en/half-marathon/',
    es: 'es/media-maraton/',
    title: 'Half marathon pace calculator',
    description:
      'Pace per km, finish time and 1 km splits for a half marathon (21.0975 km), with the world records.',
    heading: 'Half marathon pace calculator: finish time and 1 km splits',
    form: { checked: ['half'], time: '14500', pace: '459' },
  },
  {
    locale: 'en',
    preset: 'marathon',
    path: 'en/marathon/',
    en: 'en/marathon/',
    es: 'es/maraton/',
    title: 'Marathon pace calculator',
    description:
      'Pace per km, finish time and 1 km splits for a marathon (42.195 km), with the world records.',
    heading: 'Marathon pace calculator: finish time and 1 km splits',
    form: { checked: ['marathon'], time: '33000', pace: '459' },
  },
  {
    locale: 'es',
    preset: '5k',
    path: 'es/5k/',
    en: 'en/5k/',
    es: 'es/5k/',
    title: 'Calculadora de ritmo para 5K',
    description:
      'Ritmo por km, tiempo final y parciales de 1 km para un 5K (5 km), con los récords mundiales.',
    heading: 'Calculadora de ritmo para 5K: tiempo final y parciales de 1 km',
    form: { checked: ['5k'], time: '2500', pace: '500' },
  },
  {
    locale: 'es',
    preset: '10k',
    path: 'es/10k/',
    en: 'en/10k/',
    es: 'es/10k/',
    title: 'Calculadora de ritmo para 10K',
    description:
      'Ritmo por km, tiempo final y parciales de 1 km para un 10K (10 km), con los récords mundiales.',
    heading: 'Calculadora de ritmo para 10K: tiempo final y parciales de 1 km',
    form: { checked: ['10k'], time: '5000', pace: '500' },
  },
  {
    locale: 'es',
    preset: 'half',
    path: 'es/media-maraton/',
    en: 'en/half-marathon/',
    es: 'es/media-maraton/',
    title: 'Calculadora de ritmo para media maratón',
    description:
      'Ritmo por km, tiempo final y parciales de 1 km para una media maratón (21,0975 km), con los récords mundiales.',
    heading: 'Calculadora de ritmo para media maratón: tiempo final y parciales de 1 km',
    form: { checked: ['half'], time: '14500', pace: '459' },
  },
  {
    locale: 'es',
    preset: 'marathon',
    path: 'es/maraton/',
    en: 'en/marathon/',
    es: 'es/maraton/',
    title: 'Calculadora de ritmo para maratón',
    description:
      'Ritmo por km, tiempo final y parciales de 1 km para un maratón (42,195 km), con los récords mundiales.',
    heading: 'Calculadora de ritmo para maratón: tiempo final y parciales de 1 km',
    form: { checked: ['marathon'], time: '33000', pace: '459' },
  },
] as const;

for (
  const { locale, preset, path, en, es, title, description, heading, form } of DISTANCE_PAGES
) {
  test(`/${path} has its own title, description and heading`, () => {
    const html = page(template, locale, { preset });

    assert.deepEqual(
      {
        title: html.match(/<title>([^<]*)<\/title>/)![1],
        description: html.match(/<meta name="description" content="([^"]*)">/)![1],
        heading: html.match(/<h1 class="sr">([^<]*)<\/h1>/)![1],
      },
      { title, description, heading },
    );
  });

  test(`/${path} opens on its distance and goal`, () => {
    const html = page(template, locale, { preset });

    assert.deepEqual(formState(html), form);
  });

  test(`/${path} is its own canonical and links to its other language`, () => {
    const html = page(template, locale, { preset, origin: 'https://example.com' });

    assert.deepEqual(linkTags(html), [
      `<link rel="canonical" href="https://example.com/${path}">`,
      `<link rel="alternate" hreflang="en" href="https://example.com/${en}">`,
      `<link rel="alternate" hreflang="es" href="https://example.com/${es}">`,
      `<link rel="alternate" hreflang="x-default" href="https://example.com/${en}">`,
    ]);
  });
}

test('without the origin a distance page has no canonical or alternates', () => {
  const html = page(template, 'es', { preset: 'marathon' });

  assert.deepEqual(linkTags(html), []);
});

test('a distance page loads its styles, script and icon from the site root', () => {
  const html = page(template, 'es', { preset: 'marathon' });

  assert.deepEqual(
    [...html.matchAll(/(?:href|src)="([^"]*\.(?:css|js|svg))"/g)].map(([, url]) => url),
    [
      '../../icon.svg',
      '../../styles.css',
      '../../app.js',
      '../../format.js',
      '../../inputs.js',
      '../../pace.js',
      '../../records.js',
      '../../strings.js',
    ],
  );
});

test("the brand on a distance page goes to its language's hub", () => {
  const html = page(template, 'es', { preset: 'marathon' });

  assert.match(html, /<a class="brand" href="\.\.\/"/);
});

test('the brand on a hub stays on the hub', () => {
  const html = page(template, 'es');

  assert.match(html, /<a class="brand" href="\.\/"/);
});

test("the Spanish hub's footer links to the four Spanish distance pages", () => {
  const html = page(template, 'es');

  assert.equal(
    footerList(html),
    '<ul><li><a href="5k/">5K</a></li><li><a href="10k/">10K</a></li><li><a href="media-maraton/">Media maratón</a></li><li><a href="maraton/">Maratón</a></li></ul>',
  );
});

test("a distance page's footer links to its siblings and marks itself as current", () => {
  const html = page(template, 'es', { preset: 'marathon' });

  assert.equal(
    footerList(html),
    '<ul><li><a href="../5k/">5K</a></li><li><a href="../10k/">10K</a></li><li><a href="../media-maraton/">Media maratón</a></li><li><a href="../maraton/" aria-current="page">Maratón</a></li></ul>',
  );
});

test('the English footer names the English pace calculators', () => {
  const html = page(template, 'en', { preset: 'half' });

  assert.equal(
    footerList(html),
    '<ul><li><a href="../5k/">5K</a></li><li><a href="../10k/">10K</a></li><li><a href="../half-marathon/" aria-current="page">Half marathon</a></li><li><a href="../marathon/">Marathon</a></li></ul>',
  );
});

test('the English footer is headed in English', () => {
  const html = page(template, 'en');

  assert.match(html, /<h2 id="pages">Pace calculators<\/h2>/);
});

test('the Spanish footer is headed in Spanish', () => {
  const html = page(template, 'es');

  assert.match(html, /<h2 id="pages">Calculadoras de ritmo<\/h2>/);
});

test('the sitemap lists the ten hub and distance pages under the origin', () => {
  const xml = sitemap('https://example.com');

  assert.equal(xml, EXAMPLE_SITEMAP);
});

test('robots allows everything and points to the sitemap', () => {
  const text = robots('https://example.com');

  assert.equal(text, 'User-agent: *\nAllow: /\n\nSitemap: https://example.com/sitemap.xml\n');
});

test('a build with the origin writes the sitemap and robots', () => {
  const site = build('https://example.com/');

  assert.deepEqual(
    {
      sitemap: readFileSync(join(site, 'sitemap.xml'), 'utf8'),
      robots: readFileSync(join(site, 'robots.txt'), 'utf8'),
    },
    {
      sitemap: EXAMPLE_SITEMAP,
      robots: 'User-agent: *\nAllow: /\n\nSitemap: https://example.com/sitemap.xml\n',
    },
  );
});

test('a build without the origin removes a stale sitemap and robots', () => {
  const site = build(undefined, ['sitemap.xml', 'robots.txt']);

  assert.deepEqual(
    {
      sitemap: existsSync(join(site, 'sitemap.xml')),
      robots: existsSync(join(site, 'robots.txt')),
    },
    { sitemap: false, robots: false },
  );
});

test('a build without the origin writes no canonical or alternates into the pages', () => {
  const site = build();

  assert.deepEqual(linkTags(readFileSync(join(site, 'es/maraton/index.html'), 'utf8')), []);
});

test('a build with an empty origin writes no sitemap or robots', () => {
  const site = build('');

  assert.deepEqual(
    {
      sitemap: existsSync(join(site, 'sitemap.xml')),
      robots: existsSync(join(site, 'robots.txt')),
    },
    { sitemap: false, robots: false },
  );
});

test('a build with an empty origin writes no canonical or alternates into the pages', () => {
  const site = build('');

  assert.deepEqual(linkTags(readFileSync(join(site, 'es/maraton/index.html'), 'utf8')), []);
});

test('without scripts the root page lists each language by its own name', () => {
  const html = rootPage();
  assert.ok(html.includes('<li><a href="en/" hreflang="en" lang="en">English</a></li>'));
  assert.ok(html.includes('<li><a href="es/" hreflang="es" lang="es">Español</a></li>'));
});

// The sitemap for https://example.com.
const EXAMPLE_SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/en/</loc></url>
  <url><loc>https://example.com/en/5k/</loc></url>
  <url><loc>https://example.com/en/10k/</loc></url>
  <url><loc>https://example.com/en/half-marathon/</loc></url>
  <url><loc>https://example.com/en/marathon/</loc></url>
  <url><loc>https://example.com/es/</loc></url>
  <url><loc>https://example.com/es/5k/</loc></url>
  <url><loc>https://example.com/es/10k/</loc></url>
  <url><loc>https://example.com/es/media-maraton/</loc></url>
  <url><loc>https://example.com/es/maraton/</loc></url>
</urlset>
`;

/** The distances checked and the two boxes' values, as the page opens. */
function formState(html: string): { checked: string[]; time: string; pace: string } {
  return {
    checked: [...html.matchAll(/<input type="radio" name="preset" value="([^"]*)" checked>/g)]
      .map(([, value]) => value),
    time: html.match(/<input id="time" name="time" value="([^"]*)"/)![1],
    pace: html.match(/<input id="pace" name="pace" value="([^"]*)"/)![1],
  };
}

/** The canonical and alternate link tags in the head. */
function linkTags(html: string): string[] {
  return html.match(/<link rel="(?:canonical|alternate)"[^>]*>/g) ?? [];
}

/** The footer's list of distance pages. */
function footerList(html: string): string {
  return html.match(/<footer>[\s\S]*?(<ul>[\s\S]*?<\/ul>)/)![1];
}

/**
 * Runs the build script in a fresh folder holding only the template, with `stale` files already in
 * its site/, and returns that site/.
 */
function build(siteUrl?: string, stale: string[] = []): string {
  const root = mkdtempSync(join(tmpdir(), 'pages-'));
  mkdirSync(join(root, 'src'));
  cpSync(new URL('../src/page.html', import.meta.url), join(root, 'src/page.html'));
  mkdirSync(join(root, 'site'));
  for (const file of stale) {
    writeFileSync(join(root, 'site', file), 'stale');
  }
  const env = { ...process.env, SITE_URL: siteUrl };
  if (siteUrl === undefined) {
    delete env.SITE_URL;
  }
  execFileSync(process.execPath, [new URL('../scripts/pages.ts', import.meta.url).pathname], {
    cwd: root,
    env,
  });
  return join(root, 'site');
}
