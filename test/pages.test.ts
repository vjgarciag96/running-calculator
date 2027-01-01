import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { page, robots, rootPage, sitemap, siteTools, toolTemplate } from '../scripts/pages.ts';
import { COURSE_ERRORS } from '../src/course.ts';

// The templates the build uses, so a test fails when the build pairs a tool with the wrong one.
const template = toolTemplate('pace');
const distanceTemplate = toolTemplate('distance');
const courseTemplate = toolTemplate('course');

test('page puts the locale, title and description in the head', () => {
  const html = page(template, 'es');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /<title>Calculadora de ritmo<\/title>/);
  assert.ok(
    html.includes(
      '<meta name="description" content="Ritmo, tiempo final y parciales de 1 km para 5K, 10K, media maratón o maratón.">',
    ),
  );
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

test('the English hub links to the English distance and course tools', () => {
  const html = page(template, 'en');

  assert.match(
    html,
    /<nav><a href="\.\/" aria-current="page">Pace<\/a><a href="distance\/">Distance<\/a><a href="course\/">Course<\/a><\/nav>/,
  );
});

test('the Spanish hub links to the Spanish distance and course tools', () => {
  const html = page(template, 'es');

  assert.match(
    html,
    /<nav><a href="\.\/" aria-current="page">Ritmo<\/a><a href="distancia\/">Distancia<\/a><a href="recorrido\/">Recorrido<\/a><\/nav>/,
  );
});

test('outside a preview the site has only the pace tool', () => {
  assert.deepEqual(siteTools(false), ['pace']);
});

test('a preview has the pace, distance and course tools', () => {
  assert.deepEqual(siteTools(true), ['pace', 'distance', 'course']);
});

test('outside a preview the English hub links to no other tool', () => {
  const html = page(template, 'en', { tools: siteTools(false) });

  assert.match(html, /<nav><a href="\.\/" aria-current="page">Pace<\/a><\/nav>/);
});

test('outside a preview a Spanish distance page links to no other tool', () => {
  const html = page(template, 'es', { preset: 'half', tools: siteTools(false) });

  assert.match(html, /<nav><a href="\.\.\/" aria-current="page">Ritmo<\/a><\/nav>/);
});

test('page still fails on a link to a tool it does not know outside a preview', () => {
  assert.throws(() => page('<a href="{nope}">x</a>', 'en', { tools: siteTools(false) }), /nope/);
});

test('page fails on a link to a tool it does not know', () => {
  assert.throws(() => page('<a href="{nope}">x</a>', 'en'), /nope/);
});

test('page fails on a link from a page to itself', () => {
  assert.throws(() => page('<a href="{pace}">x</a>', 'en'), /pace/);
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
      '../../boxes.js',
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

test('the English marathon page marks Pace current and links up to the hub and the other tools', () => {
  const html = page(template, 'en', { preset: 'marathon' });

  assert.match(
    html,
    /<nav><a href="\.\.\/" aria-current="page">Pace<\/a><a href="\.\.\/distance\/">Distance<\/a><a href="\.\.\/course\/">Course<\/a><\/nav>/,
  );
});

test('the Spanish half marathon page marks Ritmo current and links up to the hub and the other tools', () => {
  const html = page(template, 'es', { preset: 'half' });

  assert.match(
    html,
    /<nav><a href="\.\.\/" aria-current="page">Ritmo<\/a><a href="\.\.\/distancia\/">Distancia<\/a><a href="\.\.\/recorrido\/">Recorrido<\/a><\/nav>/,
  );
});

test('the brand on a hub stays on the hub', () => {
  const html = page(template, 'es');

  assert.match(html, /<a class="brand" href="\.\/"/);
});

test('a hub has no footer', () => {
  const html = page(template, 'en');

  assert.doesNotMatch(html, /<footer/);
});

test('a distance page has no footer', () => {
  const html = page(template, 'es', { preset: 'marathon' });

  assert.doesNotMatch(html, /<footer/);
});

test('the sitemap lists the fourteen hub, distance, distance tool and course tool pages under the origin', () => {
  const xml = sitemap('https://example.com');

  assert.equal(xml, EXAMPLE_SITEMAP);
});

test('outside a preview the sitemap lists only the ten hub and distance pages', () => {
  const xml = sitemap('https://example.com', siteTools(false));

  assert.equal(xml, PUBLIC_SITEMAP);
});

test('a build without PREVIEW writes no distance or course tool and removes an earlier one', () => {
  const site = build('https://example.com/', [], { staleDirs: ['en/distance', 'es/recorrido'] });

  assert.deepEqual(
    {
      sitemap: readFileSync(join(site, 'sitemap.xml'), 'utf8'),
      tools: ['en/distance', 'en/course', 'es/distancia', 'es/recorrido']
        .filter((dir) => existsSync(join(site, dir))),
      hub: existsSync(join(site, 'en/index.html')),
    },
    { sitemap: PUBLIC_SITEMAP, tools: [], hub: true },
  );
});

test('a build with PREVIEW=1 writes the distance and course tools', () => {
  const site = build('https://example.com/', [], { preview: true });

  assert.deepEqual(
    {
      sitemap: readFileSync(join(site, 'sitemap.xml'), 'utf8'),
      tools: ['en/distance', 'en/course', 'es/distancia', 'es/recorrido']
        .filter((dir) => existsSync(join(site, dir, 'index.html'))),
    },
    {
      sitemap: EXAMPLE_SITEMAP,
      tools: ['en/distance', 'en/course', 'es/distancia', 'es/recorrido'],
    },
  );
});

test('the sitemap lists the distance tool in both languages', () => {
  const xml = sitemap('https://example.com');

  assert.deepEqual(xml.match(/<loc>[^<]*distan[^<]*<\/loc>/g), [
    '<loc>https://example.com/en/distance/</loc>',
    '<loc>https://example.com/es/distancia/</loc>',
  ]);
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
      sitemap: PUBLIC_SITEMAP,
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

test('the Spanish distance tool puts the locale, title and description in the head', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.match(html, /<html lang="es">/);
  assert.match(html, /<title>Calculadora de distancia y sesiones<\/title>/);
  assert.ok(
    html.includes(
      '<meta name="description" content="Calcula cuánto recorres, cuánto tardas o a qué ritmo vas, a partir de los otros dos, y cuánto dura una sesión con tramos a distintos ritmos.">',
    ),
  );
});

test('the English distance tool puts its title and description in the head', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance' });

  assert.match(html, /<title>Distance and session calculator<\/title>/);
  assert.ok(
    html.includes(
      '<meta name="description" content="Work out how far you run, how long it takes or the pace you need, from the other two, and how long a session of segments at different paces takes.">',
    ),
  );
});

test('the distance tool fills every data-t with the locale text', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.doesNotMatch(html, /data-t=/);
});

test('the English distance tool says it works out any of distance, time or pace', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance' });

  assert.match(
    html,
    /<h1 class="sr">Distance calculator: work out distance, time or pace from the other two, and how long a session takes<\/h1>/,
  );
});

test('the Spanish distance tool says it works out any of distance, time or pace', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.match(
    html,
    /<h1 class="sr">Calculadora de distancia: calcula la distancia, el tiempo o el ritmo a partir de los otros dos, y cuánto dura una sesión<\/h1>/,
  );
});

test('the Spanish distance tool fills the session row template with the locale text', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  const row = html.match(/<template id="segment">[\s\S]*<\/template>/)![0];
  assert.match(row, /<span class="colon">,<\/span>[\s\S]*<span class="unit">\/km<\/span>/);
});

test('the Spanish distance tool names the session columns from the shared strings', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.ok(
    html.includes(
      '<span id="col-distance" class="sr"><span>Distancia</span> (<span>km</span>)</span>',
    ),
  );
});

test('the Spanish distance tool heads the session card and names its button', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.match(
    html,
    /<h2 id="session">Sesión<\/h2>[\s\S]*<button id="add" type="button">Añadir tramo<\/button>/,
  );
});

test('the English distance tool labels its three boxes and tags the distance Calculated', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance' });

  assert.deepEqual(boxRows(html), [
    { label: 'Time', tag: '', pin: 'Pin time', pressed: 'false' },
    { label: 'Pace per km', tag: '', pin: 'Pin pace', pressed: 'true' },
    { label: 'Distance', tag: 'Calculated', pin: 'Pin distance', pressed: 'false' },
  ]);
});

test('the Spanish distance tool labels its three boxes and names its pins in Spanish', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.deepEqual(boxRows(html), [
    { label: 'Tiempo', tag: '', pin: 'Fijar el tiempo', pressed: 'false' },
    { label: 'Ritmo por km', tag: '', pin: 'Fijar el ritmo', pressed: 'true' },
    { label: 'Distancia', tag: 'Calculado', pin: 'Fijar la distancia', pressed: 'false' },
  ]);
});

test('the English distance box separates kilometres with a point', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance' });

  assert.match(html, /<span class="colon">\.<\/span>/);
});

test('the Spanish distance box separates kilometres with a comma', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.match(html, /<span class="colon">,<\/span>/);
});

test('the English distance tool notes an even pace and rounding down, keeping "10 m" on one line', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance' });

  assert.match(
    html,
    /<p class="note"><span>Even pace<\/span>\. <span id="rounded">Rounded down to the nearest 10 m\.<\/span><\/p>/,
  );
});

test('the Spanish distance tool notes an even pace and rounding down', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.match(
    html,
    /<p class="note"><span>Ritmo constante<\/span>\. <span id="rounded">Redondeado a la baja a los 10 m más cercanos\.<\/span><\/p>/,
  );
});

test('the distance tool has no results block in its calculator card', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance' });

  const card =
    html.match(/<section class="card" aria-labelledby="calculator">[\s\S]*?<\/section>/)![0];
  assert.doesNotMatch(card, /<output/);
});

test('the distance tool opens on its own 1:00:00, 5:00 and 12.00 km', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance' });

  assert.deepEqual(
    {
      ...formState(html),
      distance: html.match(/<input id="distance" name="distance" value="([^"]*)"/)![1],
    },
    { checked: [], time: '10000', pace: '500', distance: '1200' },
  );
});

test('the distance tool loads its files from the site root, two levels up', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance' });

  assert.match(html, /<link rel="stylesheet" href="\.\.\/\.\.\/styles\.css">/);
  assert.match(html, /<script type="module" src="\.\.\/\.\.\/distance-app\.js"><\/script>/);
});

test('the English distance tool links to the English hub and course tool', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance' });

  assert.match(
    html,
    /<nav><a href="\.\.\/">Pace<\/a><a href="\.\/" aria-current="page">Distance<\/a><a href="\.\.\/course\/">Course<\/a><\/nav>/,
  );
});

test('the Spanish distance tool links to the Spanish hub and course tool', () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.match(
    html,
    /<nav><a href="\.\.\/">Ritmo<\/a><a href="\.\/" aria-current="page">Distancia<\/a><a href="\.\.\/recorrido\/">Recorrido<\/a><\/nav>/,
  );
});

test("the distance tool's brand goes to its language's hub", () => {
  const html = page(distanceTemplate, 'es', { tool: 'distance' });

  assert.match(html, /<a class="brand" href="\.\.\/" lang="en">/);
});

test('the distance tool links to itself in each language when the origin is known', () => {
  const html = page(distanceTemplate, 'en', { tool: 'distance', origin: 'https://example.com' });

  assert.deepEqual(linkTags(html), [
    '<link rel="canonical" href="https://example.com/en/distance/">',
    '<link rel="alternate" hreflang="en" href="https://example.com/en/distance/">',
    '<link rel="alternate" hreflang="es" href="https://example.com/es/distancia/">',
  ]);
});

test('a preview build writes the distance tool in each language', () => {
  const site = build(undefined, [], { preview: true });

  assert.deepEqual(
    {
      en: existsSync(join(site, 'en/distance/index.html')),
      es: existsSync(join(site, 'es/distancia/index.html')),
    },
    { en: true, es: true },
  );
});

test('the sitemap lists the course tool in both languages', () => {
  const xml = sitemap('https://example.com');

  assert.deepEqual(xml.match(/<loc>[^<]*(?:course|recorrido)[^<]*<\/loc>/g), [
    '<loc>https://example.com/en/course/</loc>',
    '<loc>https://example.com/es/recorrido/</loc>',
  ]);
});

test('the Spanish course tool puts the locale, title and description in the head', () => {
  const html = page(courseTemplate, 'es', { tool: 'course' });

  assert.deepEqual(
    {
      lang: html.match(/<html lang="(\w+)">/)![1],
      title: html.match(/<title>([^<]*)<\/title>/)![1],
      description: html.match(/<meta name="description" content="([^"]*)">/)![1],
    },
    {
      lang: 'es',
      title: 'Calculadora de ritmo por recorrido',
      description:
        'Ritmo objetivo para cada km del recorrido de una carrera a partir de su archivo GPX, ajustado a sus subidas y bajadas.',
    },
  );
});

test('the course tool fills every data-t with the locale text', () => {
  const html = page(courseTemplate, 'es', { tool: 'course' });

  assert.doesNotMatch(html, /data-t=/);
});

test('the Spanish course tool writes in its file messages, hidden until the script shows one', () => {
  const html = page(courseTemplate, 'es', { tool: 'course' });

  assert.deepEqual([...html.matchAll(/<p id="\w+" hidden>([^<]*)<\/p>/g)].map(([, text]) => text), [
    'Este archivo es demasiado grande.',
    'Este archivo no es un archivo GPX que podamos leer.',
    'Este archivo GPX no tiene un recorrido que seguir.',
    'Este archivo GPX no tiene altitud, así que no se puede ajustar el ritmo.',
  ]);
});

test('the course tool has a message for each reason a file gives no course, with its id', () => {
  const ids = [...courseTemplate.matchAll(/<p id="(\w+)" hidden data-t="\1">/g)].map(([, id]) =>
    id
  );

  assert.deepEqual(ids, [...COURSE_ERRORS]);
});

test('the Spanish course tool writes in the time message, hidden until the time is out of range', () => {
  const html = page(courseTemplate, 'es', { tool: 'course' });

  assert.ok(
    html.includes(
      '<p id="message"><span hidden>Los minutos y los segundos llegan hasta 59, y el tiempo tiene que ser mayor que 0.</span></p>',
    ),
  );
});

test('the English course tool says the file stays on the device', () => {
  const html = page(courseTemplate, 'en', { tool: 'course' });

  assert.ok(
    html.includes(
      '<p class="help">The file stays on your device: it is read in your browser and never uploaded.</p>',
    ),
  );
});

test('the English course tool marks Course current and links to the hub and distance tool', () => {
  const html = page(courseTemplate, 'en', { tool: 'course' });

  assert.match(
    html,
    /<nav><a href="\.\.\/">Pace<\/a><a href="\.\.\/distance\/">Distance<\/a><a href="\.\/" aria-current="page">Course<\/a><\/nav>/,
  );
});

test('the Spanish course tool marks Recorrido current and links to the hub and distance tool', () => {
  const html = page(courseTemplate, 'es', { tool: 'course' });

  assert.match(
    html,
    /<nav><a href="\.\.\/">Ritmo<\/a><a href="\.\.\/distancia\/">Distancia<\/a><a href="\.\/" aria-current="page">Recorrido<\/a><\/nav>/,
  );
});

test('the course tool opens with an empty time box', () => {
  const html = page(courseTemplate, 'en', { tool: 'course' });

  assert.match(html, /<input id="time" name="time" value=""/);
});

test('the course tool links to itself in each language, with no default, when the origin is known', () => {
  const html = page(courseTemplate, 'es', { tool: 'course', origin: 'https://example.com' });

  assert.deepEqual(linkTags(html), [
    '<link rel="canonical" href="https://example.com/es/recorrido/">',
    '<link rel="alternate" hreflang="en" href="https://example.com/en/course/">',
    '<link rel="alternate" hreflang="es" href="https://example.com/es/recorrido/">',
  ]);
});

test('a preview build writes the course tool in each language', () => {
  const site = build(undefined, [], { preview: true });

  assert.deepEqual(
    {
      en: existsSync(join(site, 'en/course/index.html')),
      es: existsSync(join(site, 'es/recorrido/index.html')),
    },
    { en: true, es: true },
  );
});

// The sitemap for https://example.com.
const EXAMPLE_SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/en/</loc></url>
  <url><loc>https://example.com/en/5k/</loc></url>
  <url><loc>https://example.com/en/10k/</loc></url>
  <url><loc>https://example.com/en/half-marathon/</loc></url>
  <url><loc>https://example.com/en/marathon/</loc></url>
  <url><loc>https://example.com/en/distance/</loc></url>
  <url><loc>https://example.com/en/course/</loc></url>
  <url><loc>https://example.com/es/</loc></url>
  <url><loc>https://example.com/es/5k/</loc></url>
  <url><loc>https://example.com/es/10k/</loc></url>
  <url><loc>https://example.com/es/media-maraton/</loc></url>
  <url><loc>https://example.com/es/maraton/</loc></url>
  <url><loc>https://example.com/es/distancia/</loc></url>
  <url><loc>https://example.com/es/recorrido/</loc></url>
</urlset>
`;

const PUBLIC_SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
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

/** Each box's label, tag, pin name and whether its pin is pressed, in order. */
function boxRows(
  html: string,
): { label: string; tag: string; pin: string; pressed: string }[] {
  return [
    ...html.matchAll(
      /<label for="\w+">([^<]*)<\/label><span id="\w+-tag" class="tag">([^<]*)<\/span><button [^>]*aria-pressed="(\w+)">.*?<span class="sr">([^<]*)<\/span><\/button>/g,
    ),
  ].map(([, label, tag, pressed, pin]) => ({ label, tag, pin, pressed }));
}

/** The canonical and alternate link tags in the head. */
function linkTags(html: string): string[] {
  return html.match(/<link rel="(?:canonical|alternate)"[^>]*>/g) ?? [];
}

/**
 * Runs the build script in a fresh folder, with `stale` files and `staleDirs` pages already in
 * its site/, and returns that site/. With `preview` it builds with PREVIEW=1.
 */
function build(
  siteUrl?: string,
  stale: string[] = [],
  { preview = false, staleDirs = [] }: { preview?: boolean; staleDirs?: string[] } = {},
): string {
  const root = mkdtempSync(join(tmpdir(), 'pages-'));
  mkdirSync(join(root, 'site'));
  for (const file of stale) {
    writeFileSync(join(root, 'site', file), 'stale');
  }
  for (const dir of staleDirs) {
    mkdirSync(join(root, 'site', dir), { recursive: true });
    writeFileSync(join(root, 'site', dir, 'index.html'), 'stale');
  }
  const env = { ...process.env, SITE_URL: siteUrl, PREVIEW: preview ? '1' : undefined };
  if (siteUrl === undefined) {
    delete env.SITE_URL;
  }
  if (!preview) {
    delete env.PREVIEW;
  }
  execFileSync(process.execPath, [new URL('../scripts/pages.ts', import.meta.url).pathname], {
    cwd: root,
    env,
  });
  return join(root, 'site');
}
