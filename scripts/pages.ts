// Writes each tool's page per language from its template in src/, a pace page per distance in each
// language, and a root page that sends visitors to theirs. Search engines only see the text that is
// in the HTML, so each language, tool and distance needs a page of its own. Run after tsc:
// `node scripts/pages.ts`. Tools still being polished are only built with PREVIEW=1.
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

// The distance the hub opens on, as the calculator did before each distance had its own page.
const HUB_PRESET: PresetId = '10k';

export type Tool = 'pace' | 'distance' | 'course';

// Each tool's template, and its page in each language, which templates link to as href="{tool}".
// The pace tool's page is its language's hub.
const TOOLS: Record<Tool, { file: string; paths: Record<Locale, string> }> = {
  pace: { file: 'page.html', paths: { en: 'en/', es: 'es/' } },
  distance: { file: 'distance.html', paths: { en: 'en/distance/', es: 'es/distancia/' } },
  course: { file: 'course.html', paths: { en: 'en/course/', es: 'es/recorrido/' } },
};

// Tools kept off the public site until they are ready: without PREVIEW=1 the build writes no page
// for them, links to them from nowhere and leaves them out of the sitemap.
const PREVIEW_TOOLS: Tool[] = ['distance', 'course'];

/** The tools a build puts on the site: every one in a preview, else only those ready. */
export function siteTools(preview: boolean): Tool[] {
  const tools = Object.keys(TOOLS) as Tool[];
  return preview ? tools : tools.filter((tool) => !PREVIEW_TOOLS.includes(tool));
}

/** A page the build writes in each language: a tool's, or the pace tool's for one distance. */
interface PageId {
  tool: Tool;
  preset?: PresetId;
}

/** Every page the build writes for a site with these tools. */
function pages(tools: Tool[]): PageId[] {
  return tools.flatMap((tool): PageId[] =>
    tool === 'pace'
      ? [{ tool }, ...PRESETS.map((preset): PageId => ({ tool, preset }))]
      : [{ tool }]
  );
}

/** The tool's template from src/. */
export function toolTemplate(tool: Tool): string {
  return readFileSync(new URL(`../src/${TOOLS[tool].file}`, import.meta.url), 'utf8');
}

/**
 * The template with every data-t and href="{tool}" filled in for the locale: the pace tool's hub
 * without a preset, else the distance's page, which opens on that distance. Links to a tool not in
 * `tools`, the ones the site has, are left out.
 */
export function page(
  template: string,
  locale: Locale,
  { tool = 'pace', preset, origin, tools = siteTools(true) }: {
    tool?: Tool;
    preset?: PresetId;
    origin?: string;
    tools?: Tool[];
  } = {},
): string {
  const id = { tool, preset };
  const here = path(locale, id);
  const text = localeText(locale, id);
  let html = rebase(template, upToHub(locale, preset));
  html = fillHead(html, locale, text.description, alternates(origin, here, id));
  if (tool === 'pace') {
    html = fillForm(html, preset ?? HUB_PRESET);
  }
  html = fillLinks(html, here, locale, tools);
  return fillText(html, text);
}

/**
 * The strings for every data-t: the locale's shared labels and script strings, with the tool's own
 * text, or a distance page's own title and heading.
 */
function localeText(locale: Locale, { tool, preset }: PageId): Record<string, string> {
  const copy = COPY[locale];
  const distance = preset && copy.distances[preset];
  return {
    ...copy.labels,
    ...STRINGS[locale],
    ...copy.tools[tool],
    ...(distance && {
      title: distance.title,
      heading: `${distance.title}: ${copy.headingSuffix}`,
      description: distance.description,
    }),
  };
}

/** Where a page lives under the site: 'es/' for the hub, 'es/maraton/', 'es/distancia/'. */
function path(locale: Locale, { tool, preset }: PageId): string {
  const base = TOOLS[tool].paths[locale];
  return preset ? `${base}${COPY[locale].distances[preset].slug}/` : base;
}

/** The way from a page up to its language's hub: '' from the hub, '../' from a distance page. */
function upToHub(locale: Locale, preset?: PresetId): string {
  const depth = path(locale, { tool: 'pace', preset }).split('/').length - 2;
  return '../'.repeat(depth);
}

// The pace template is written for a hub, so a page below it reaches the site root and the hub
// through `up` first.
function rebase(template: string, up: string): string {
  return template.replaceAll('="../', `="${up}../`).replaceAll('href="./"', `href="${up || './'}"`);
}

function fillHead(html: string, locale: Locale, description: string, links: string): string {
  return html
    .replace('<html lang="en">', `<html lang="${locale}">`)
    .replace(
      '<meta name="description" content="">',
      `<meta name="description" content="${escape(description)}">`,
    )
    .replace('</head>', `${links}</head>`);
}

// The script starts from what the form holds, so it holds what the script would show.
function fillForm(html: string, preset: PresetId): string {
  const { digits } = solve({ preset, goal: 'time', digits: GOALS[preset] });
  return html
    .replace(
      /(<input type="radio" name="preset" value="([^"]*)")(?: checked)?>/g,
      (_, start, value) => `${start}${value === preset ? ' checked' : ''}>`,
    )
    .replace(
      /(<input id="(time|pace)" name="\2" value=")[^"]*/g,
      (_, start, kind: 'time' | 'pace') => `${start}${digits[kind]}`,
    );
}

// Each href="{tool}" goes to that tool's page in the same language, and a link to a tool the site
// doesn't have is dropped. A tool the build doesn't know, or the page itself, means the placeholder
// is in the wrong template.
function fillLinks(html: string, here: string, locale: Locale, tools: Tool[]): string {
  return html
    .replace(
      /<a [^>]*href="\{([^"]*)\}"[^>]*>[^<]*<\/a>/g,
      (link, tool: string) =>
        Object.hasOwn(TOOLS, tool) && !tools.includes(tool as Tool) ? '' : link,
    )
    .replace(/href="\{([^"]*)\}"/g, (_, tool: string) => {
      const to = Object.hasOwn(TOOLS, tool) ? TOOLS[tool as Tool].paths[locale] : undefined;
      if (to === undefined || to === here) {
        throw new Error(`template: no other tool for href="{${tool}}" on ${here}`);
      }
      return `href="${relative(here, to)}"`;
    });
}

/** The link from the page at `from` to the page at `to`: 'en/marathon/' to 'en/distance/' is '../distance/'. */
function relative(from: string, to: string): string {
  const source = from.split('/').slice(0, -1);
  const target = to.split('/').slice(0, -1);
  let shared = 0;
  while (shared < source.length && source[shared] === target[shared]) {
    shared++;
  }
  const down = target.slice(shared).map((folder) => `${folder}/`).join('');
  return '../'.repeat(source.length - shared) + down;
}

function fillText(html: string, text: Record<string, string>): string {
  return html.replace(
    /<(\w+)([^>]*?) data-t="([^"]*)"([^>]*)>[^<]*<\/\1>/g,
    (_, tag, before, key, after) => {
      if (!Object.hasOwn(text, key)) {
        throw new Error(`template: no string for data-t="${key}"`);
      }
      return `<${tag}${before}${after}>${escape(text[key])}</${tag}>`;
    },
  );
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
  <title>${COPY.en.tools.pace.title}</title>
  <link rel="icon" href="icon.svg" type="image/svg+xml">
  <script type="module" src="redirect.js"></script>
${alternates(origin, '', { tool: 'pace' })}</head>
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

/**
 * Every page the build writes for a site with these tools, for search engines. The root only
 * redirects, so it isn't listed.
 */
export function sitemap(origin: string, tools = siteTools(true)): string {
  const urls = LOCALES.flatMap((locale) =>
    pages(tools).map((id) => `  <url><loc>${origin}/${path(locale, id)}</loc></url>\n`)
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
// only written when the build knows the site's origin, from SITE_URL. A page's alternates are the
// same page in each language. A distance page's default is the English one, and the hubs' default
// is the root, which picks the language. Visitors whose language has no page are sent from / to
// the hub, so the other tools name no default.
function alternates(origin: string | undefined, canonical: string, id: PageId): string {
  if (origin === undefined) {
    return '';
  }
  const fallback = id.tool !== 'pace' ? undefined : id.preset ? path('en', id) : '';
  const links = [
    `<link rel="canonical" href="${origin}/${canonical}">`,
    ...LOCALES.map((locale) =>
      `<link rel="alternate" hreflang="${locale}" href="${origin}/${path(locale, id)}">`
    ),
    ...(fallback === undefined
      ? []
      : [`<link rel="alternate" hreflang="x-default" href="${origin}/${fallback}">`]),
  ];
  return links.map((link) => `  ${link}\n`).join('');
}

function escape(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

if (import.meta.filename === process.argv[1]) {
  // An empty SITE_URL, as the Dockerfile passes without the build arg, is no origin.
  const origin = process.env.SITE_URL?.replace(/\/$/, '') || undefined;
  const tools = siteTools(process.env.PREVIEW === '1');
  for (const { tool, preset } of pages(tools)) {
    const template = toolTemplate(tool);
    for (const locale of LOCALES) {
      const dir = `site/${path(locale, { tool, preset })}`;
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}index.html`, page(template, locale, { tool, preset, origin, tools }));
    }
  }
  // A tool left out must not keep an earlier preview build's pages.
  for (const tool of PREVIEW_TOOLS.filter((tool) => !tools.includes(tool))) {
    for (const locale of LOCALES) {
      rmSync(`site/${TOOLS[tool].paths[locale]}`, { recursive: true, force: true });
    }
  }
  writeFileSync('site/index.html', rootPage(origin));
  // Both need absolute URLs too. A build without them must not leave an earlier build's behind.
  if (origin === undefined) {
    rmSync('site/sitemap.xml', { force: true });
    rmSync('site/robots.txt', { force: true });
  } else {
    writeFileSync('site/sitemap.xml', sitemap(origin, tools));
    writeFileSync('site/robots.txt', robots(origin));
  }
}
