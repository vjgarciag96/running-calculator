// Writes a hub page per language from src/page.html, a page per distance in each language, and a
// root page that sends visitors to theirs. Search engines only see the text that is in the HTML,
// so each language and distance needs a page of its own. Run after tsc: `node scripts/pages.ts`.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { solve } from '../src/inputs.ts';
import { DISTANCES, type PresetId } from '../src/pace.ts';
import { type Locale, STRINGS } from '../src/strings.ts';
import { COPY } from './copy.ts';

const LOCALES = Object.keys(STRINGS) as Locale[];
const PRESETS = Object.keys(DISTANCES) as PresetId[];
// The finish time each distance opens on, a round one near 5:00/km.
const GOALS: Record<PresetId, string> = {
  '5k': '2500',
  '10k': '5000',
  half: '14500',
  marathon: '33000',
};

/**
 * The template with every data-t filled in from the locale's strings: the hub without a preset,
 * else the distance's page, which opens on that distance.
 */
export function page(template: string, locale: Locale, preset?: PresetId, origin?: string): string {
  const copy = COPY[locale];
  const distance = preset && copy.distances[preset];
  const t: Record<string, string> = {
    ...STRINGS[locale],
    nav: copy.nav,
    ...(distance && {
      title: distance.title,
      heading: `${distance.title}: ${copy.headingSuffix}`,
      description: distance.description,
    }),
  };
  const shown = preset ?? '10k';
  // The script starts from what the form holds, so it holds what the script would show.
  const { digits } = solve({ preset: shown, goal: 'time', digits: GOALS[shown] });
  // A distance page sits a folder below its hub.
  const html = preset
    ? template.replaceAll('="../', '="../../').replace('href="./"', 'href="../"')
    : template;
  return html
    .replace('<html lang="en">', `<html lang="${locale}">`)
    .replace(
      '<meta name="description" content="">',
      `<meta name="description" content="${escape(t.description)}">`,
    )
    .replace('</head>', `${alternates(origin, path(locale, preset), preset)}</head>`)
    .replace(
      /(<input type="radio" name="preset" value="([^"]*)")(?: checked)?>/g,
      (_, start, value) => `${start}${value === shown ? ' checked' : ''}>`,
    )
    .replace(
      /(<input id="(time|pace)" name="\2" value=")[^"]*/g,
      (_, start, kind: 'time' | 'pace') => `${start}${digits[kind]}`,
    )
    .replace('<ul></ul>', `<ul>${distanceLinks(locale, preset)}</ul>`)
    .replace(
      /<(\w+)([^>]*?) data-t="([^"]*)"([^>]*)>[^<]*<\/\1>/g,
      (_, tag, before, key, after) => {
        if (!Object.hasOwn(t, key)) {
          throw new Error(`page.html: no string for data-t="${key}"`);
        }
        return `<${tag}${before}${after}>${escape(t[key])}</${tag}>`;
      },
    );
}

/** Where a page lives under the site: 'es/' for the hub, 'es/maraton/' for a distance. */
export function path(locale: Locale, preset?: PresetId): string {
  return preset ? `${locale}/${COPY[locale].distances[preset].slug}/` : `${locale}/`;
}

// The footer's links to the language's distance pages, so search engines find them from any page.
function distanceLinks(locale: Locale, current?: PresetId): string {
  const prefix = current ? '../' : '';
  return PRESETS.map((preset) => {
    const { slug, name } = COPY[locale].distances[preset];
    const here = preset === current ? ' aria-current="page"' : '';
    return `<li><a href="${prefix}${slug}/"${here}>${escape(name)}</a></li>`;
  }).join('');
}

/** The page at /: it redirects by browser language, and offers links when scripts are off. */
export function rootPage(origin?: string): string {
  const items = LOCALES.map((locale) =>
    `<li><a href="${locale}/" hreflang="${locale}" lang="${locale}">${
      languageName(locale)
    }</a></li>`
  );
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${STRINGS.en.title}</title>
  <link rel="icon" href="icon.svg" type="image/svg+xml">
  <script type="module" src="redirect.js"></script>
${alternates(origin, '')}</head>
<body>
  <noscript><ul>${items.join('')}</ul></noscript>
</body>
</html>
`;
}

/** The language's name in itself, capitalised for a link: 'English', 'Español'. */
function languageName(locale: Locale): string {
  const name = new Intl.DisplayNames([locale], { type: 'language' }).of(locale)!;
  return name[0].toLocaleUpperCase(locale) + name.slice(1);
}

/** Every hub and distance page, for search engines. The root only redirects, so it isn't listed. */
export function sitemap(origin: string): string {
  const urls = LOCALES.flatMap((locale) =>
    [undefined, ...PRESETS].map((preset) =>
      `  <url><loc>${origin}/${path(locale, preset)}</loc></url>\n`
    )
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('')}</urlset>
`;
}

export function robots(origin: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
}

// Tells search engines which page is which language. They want absolute URLs, so the links are
// only written when the build knows the site's origin, from SITE_URL. A distance page's
// alternates are that distance in each language, and its default is the English one; the hubs'
// default is the root, which picks the language.
function alternates(origin: string | undefined, canonical: string, preset?: PresetId): string {
  if (origin === undefined) {
    return '';
  }
  const fallback = preset ? path('en', preset) : '';
  const links = [
    `<link rel="canonical" href="${origin}/${canonical}">`,
    ...LOCALES.map((locale) =>
      `<link rel="alternate" hreflang="${locale}" href="${origin}/${path(locale, preset)}">`
    ),
    `<link rel="alternate" hreflang="x-default" href="${origin}/${fallback}">`,
  ];
  return links.map((link) => `  ${link}\n`).join('');
}

function escape(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

if (import.meta.filename === process.argv[1]) {
  const origin = process.env.SITE_URL?.replace(/\/$/, '');
  const template = readFileSync('src/page.html', 'utf8');
  for (const locale of LOCALES) {
    for (const preset of [undefined, ...PRESETS]) {
      const dir = `site/${path(locale, preset)}`;
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}index.html`, page(template, locale, preset, origin));
    }
  }
  writeFileSync('site/index.html', rootPage(origin));
  // Both need absolute URLs too. A build without them must not leave an earlier build's behind.
  if (origin === undefined) {
    rmSync('site/sitemap.xml', { force: true });
    rmSync('site/robots.txt', { force: true });
  } else {
    writeFileSync('site/sitemap.xml', sitemap(origin));
    writeFileSync('site/robots.txt', robots(origin));
  }
}
