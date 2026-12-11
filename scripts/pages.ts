// Writes each tool's page per language from its template in src/, plus a root page that sends
// visitors to theirs. Search engines only see the text that is in the HTML, so each language needs
// a page of its own. Run after tsc: `node scripts/pages.ts`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { type Locale, type Messages, STRINGS } from '../src/strings.ts';

const LOCALES = Object.keys(STRINGS) as Locale[];

export interface PageSpec {
  /** The template's contents. */
  template: string;
  /** Where the page goes in each language, under the site root: 'en/', 'en/distance/'. */
  paths: Record<Locale, string>;
  /** The string for the description meta. */
  description: keyof Messages;
}

// Each tool's page in each language, for the links between tools that templates leave as
// href="{tool}".
const TOOLS: Record<string, Record<Locale, string>> = {
  pace: { en: 'en/', es: 'es/' },
  distance: { en: 'en/distance/', es: 'es/distancia/' },
};

/** Each tool's page, from its template in src/. */
export function toolPages(): Record<'pace' | 'distance', PageSpec> {
  const template = (file: string) =>
    readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
  return {
    pace: { template: template('page.html'), paths: TOOLS.pace, description: 'description' },
    distance: {
      template: template('distance.html'),
      paths: TOOLS.distance,
      description: 'distanceDescription',
    },
  };
}

/** The template with every data-t filled in from the locale's strings, and every href="{tool}". */
export function page(spec: PageSpec, locale: Locale, origin?: string): string {
  const t: Messages = STRINGS[locale];
  const path = spec.paths[locale];
  return spec.template
    .replace('<html lang="en">', `<html lang="${locale}">`)
    .replace(
      '<meta name="description" content="">',
      `<meta name="description" content="${escape(t[spec.description])}">`,
    )
    .replace('</head>', `${alternates(origin, path, spec.paths)}</head>`)
    .replace(/href="\{([^"]*)\}"/g, (_, tool) => `href="${toolHref(path, tool, locale)}"`)
    .replace(
      /<(\w+)([^>]*?) data-t="([^"]*)"([^>]*)>[^<]*<\/\1>/g,
      (_, tag, before, key, after) => {
        if (!Object.hasOwn(t, key)) {
          throw new Error(`template: no string for data-t="${key}"`);
        }
        return `<${tag}${before}${after}>${escape(t[key as keyof Messages])}</${tag}>`;
      },
    );
}

// Another tool's page in the same language, relative to the page at `from`. A tool the build
// doesn't know, or the page itself, means the placeholder is in the wrong template.
function toolHref(from: string, tool: string, locale: Locale): string {
  const to = Object.hasOwn(TOOLS, tool) ? TOOLS[tool][locale] : undefined;
  if (to === undefined || to === from) {
    throw new Error(`template: no other tool for href="{${tool}}" on ${from}`);
  }
  if (to.startsWith(from)) {
    return to.slice(from.length);
  }
  if (from.startsWith(to)) {
    return '../'.repeat(from.slice(to.length).split('/').length - 1);
  }
  throw new Error(`template: no relative link from ${from} to ${to}`);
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
${alternates(origin, '', TOOLS.pace)}</head>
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

// Tells search engines which page is which language. They want absolute URLs, so the links are
// only written when the build knows the site's origin, from SITE_URL. Visitors whose language has
// no page are sent from / to the calculator, so only the calculator and / name it as the default.
function alternates(
  origin: string | undefined,
  path: string,
  paths: Record<Locale, string>,
): string {
  if (origin === undefined) {
    return '';
  }
  const isDefault = LOCALES.every((locale) => paths[locale] === TOOLS.pace[locale]);
  const links = [
    `<link rel="canonical" href="${origin}/${path}">`,
    ...LOCALES.map((locale) =>
      `<link rel="alternate" hreflang="${locale}" href="${origin}/${paths[locale]}">`
    ),
    ...(isDefault ? [`<link rel="alternate" hreflang="x-default" href="${origin}/">`] : []),
  ];
  return links.map((link) => `  ${link}\n`).join('');
}

function escape(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

if (import.meta.filename === process.argv[1]) {
  const origin = process.env.SITE_URL?.replace(/\/$/, '');
  for (const spec of Object.values(toolPages())) {
    for (const locale of LOCALES) {
      mkdirSync(`site/${spec.paths[locale]}`, { recursive: true });
      writeFileSync(`site/${spec.paths[locale]}index.html`, page(spec, locale, origin));
    }
  }
  writeFileSync('site/index.html', rootPage(origin));
}
