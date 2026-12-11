import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { page, type PageSpec, rootPage } from '../scripts/pages.ts';
import { STRINGS } from '../src/strings.ts';

const calculator: PageSpec = {
  template: readFileSync(new URL('../src/page.html', import.meta.url), 'utf8'),
  paths: { en: 'en/', es: 'es/' },
  description: 'description',
};

const distance: PageSpec = {
  template: readFileSync(new URL('../src/distance.html', import.meta.url), 'utf8'),
  paths: { en: 'en/distance/', es: 'es/distancia/' },
  description: 'distanceDescription',
};

/** A page at the calculator's paths made from `template`. */
function bare(template: string): PageSpec {
  return { ...calculator, template };
}

test('page puts the locale, title and description in the head', () => {
  const html = page(calculator, 'es');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /<title>Calculadora de ritmo<\/title>/);
  assert.ok(html.includes(`<meta name="description" content="${STRINGS.es.description}">`));
});

test('page fills every data-t with the locale text', () => {
  const html = page(calculator, 'es');
  assert.doesNotMatch(html, /data-t=/);
  assert.match(html, /<legend>Distancia<\/legend>/);
  assert.match(html, /<span>Media maratón<\/span>/);
});

test('page has no mode toggle, Goal legend or results block', () => {
  const html = page(calculator, 'es');

  assert.doesNotMatch(html, /name="mode"/, 'mode toggle');
  assert.doesNotMatch(html, /<legend>Objetivo<\/legend>/, 'Goal legend');
  assert.doesNotMatch(html, /<output/, 'results block');
});

test('the Spanish page labels and tags both boxes', () => {
  const html = page(calculator, 'es');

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
  const html = page(calculator, 'en');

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
  const html = page(calculator, 'en');

  assert.match(
    html,
    /<h1 class="sr">Running calculator: pace, finish time and 1 km splits<\/h1>/,
  );
});

test('the Spanish page has a hidden heading that names the calculator', () => {
  const html = page(calculator, 'es');

  assert.match(html, /<h1 class="sr">Calculadora de ritmo: tiempo final y parciales de 1 km<\/h1>/);
});

test('page has no help line', () => {
  const html = page(calculator, 'en');

  assert.doesNotMatch(html, /id="help"/);
});

test('page fails on a data-t with no string', () => {
  assert.throws(() => page(bare('<p data-t="nope">x</p>'), 'en'), /nope/);
});

test('the English calculator links to the English distance page', () => {
  const html = page(calculator, 'en');

  assert.match(
    html,
    /<nav><a href="\.\/" aria-current="page">Pace<\/a><a href="distance\/">Distance<\/a><\/nav>/,
  );
});

test('the Spanish calculator links to the Spanish distance page', () => {
  const html = page(calculator, 'es');

  assert.match(
    html,
    /<nav><a href="\.\/" aria-current="page">Ritmo<\/a><a href="distancia\/">Distancia<\/a><\/nav>/,
  );
});

test('page fails on a link to a tool it does not know', () => {
  assert.throws(() => page(bare('<a href="{nope}">x</a>'), 'en'), /nope/);
});

test('page fails on a link from a page to itself', () => {
  assert.throws(() => page(bare('<a href="{pace}">x</a>'), 'en'), /pace/);
});

test('pages link to each other when the origin is known', () => {
  const html = page(calculator, 'es', 'https://example.com');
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
  assert.ok(!page(calculator, 'en').includes('hreflang'));
});

test('without scripts the root page lists each language by its own name', () => {
  const html = rootPage();
  assert.ok(html.includes('<li><a href="en/" hreflang="en" lang="en">English</a></li>'));
  assert.ok(html.includes('<li><a href="es/" hreflang="es" lang="es">Español</a></li>'));
});

test('the Spanish distance page puts the locale, title and description in the head', () => {
  const html = page(distance, 'es');

  assert.match(html, /<html lang="es">/);
  assert.match(html, /<title>Calculadora de distancia<\/title>/);
  assert.ok(
    html.includes(
      '<meta name="description" content="Cuántos kilómetros recorres en el tiempo que tienes a tu ritmo.">',
    ),
  );
});

test('the English distance page puts its title and description in the head', () => {
  const html = page(distance, 'en');

  assert.match(html, /<title>Distance calculator<\/title>/);
  assert.ok(
    html.includes(
      '<meta name="description" content="How many kilometres you cover in the time you have at your pace.">',
    ),
  );
});

test('the distance page fills every data-t with the locale text', () => {
  const html = page(distance, 'es');

  assert.doesNotMatch(html, /data-t=/);
  assert.match(html, /<label for="time">Tiempo disponible<\/label>/);
  assert.match(html, /<label for="pace">Ritmo por km<\/label>/);
  assert.match(
    html,
    /<h1 class="sr">Calculadora de distancia: cuánto recorres en un tiempo a un ritmo<\/h1>/,
  );
  assert.match(html, /<p>Ritmo constante\. Redondeado a la baja a los 10 m más cercanos\.<\/p>/);
});

test('the distance page loads its files from the site root, two levels up', () => {
  const html = page(distance, 'en');

  assert.match(html, /<link rel="stylesheet" href="\.\.\/\.\.\/styles\.css">/);
  assert.match(html, /<script type="module" src="\.\.\/\.\.\/distance-app\.js"><\/script>/);
});

test('the English distance page links to the English calculator', () => {
  const html = page(distance, 'en');

  assert.match(
    html,
    /<nav><a href="\.\.\/">Pace<\/a><a href="\.\/" aria-current="page">Distance<\/a><\/nav>/,
  );
});

test('the Spanish distance page links to the Spanish calculator', () => {
  const html = page(distance, 'es');

  assert.match(
    html,
    /<nav><a href="\.\.\/">Ritmo<\/a><a href="\.\/" aria-current="page">Distancia<\/a><\/nav>/,
  );
});

test("the distance page's Running tools link goes to the calculator of its language", () => {
  const html = page(distance, 'es');

  assert.match(html, /<a class="brand" href="\.\.\/" lang="en">/);
});

test('distance pages link to each other in both languages when the origin is known', () => {
  const html = page(distance, 'en', 'https://example.com');

  assert.ok(html.includes('<link rel="canonical" href="https://example.com/en/distance/">'));
  assert.ok(
    html.includes(
      '<link rel="alternate" hreflang="en" href="https://example.com/en/distance/">',
    ),
  );
  assert.ok(
    html.includes(
      '<link rel="alternate" hreflang="es" href="https://example.com/es/distancia/">',
    ),
  );
});

test('distance pages do not name a default language page', () => {
  const html = page(distance, 'es', 'https://example.com');

  assert.doesNotMatch(html, /x-default/);
});
