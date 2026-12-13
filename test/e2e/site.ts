// Serves the built site/ to the browser tests, and opens it in a browser that can reach nothing
// else. Run `npm run build` first.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser, Page } from 'playwright';
import type { BoxKind } from '../../src/format.ts';

export interface Site {
  origin: string;
  close(): Promise<void>;
}

const ROOT = fileURLToPath(new URL('../../site/', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};

/** site/ on 127.0.0.1 at a free port, so nothing outside this machine can reach it. */
export async function serveSite(): Promise<Site> {
  const server = createServer(async (request, response) => {
    try {
      const path = normalize(decodeURIComponent(new URL(request.url!, 'http://x').pathname));
      const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

/**
 * The page at `path` ('es/', 'es/maraton/') on a phone-sized touch screen. Every request to another
 * origin fails.
 */
export async function openPage(browser: Browser, site: Site, path = 'en/'): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await context.route(
    '**/*',
    (route) =>
      new URL(route.request().url()).origin === site.origin ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  await page.goto(`${site.origin}/${path}`);
  return page;
}

/**
 * Resolves once the box shows as highlighted, or with `false` once it shows as not, and throws if
 * it never does. Browsers report selection changes a moment late. `box` is the field's id: 'time',
 * 'pace', or a session row's, such as 's2-pace'.
 */
export async function boxHighlighted(
  page: Page,
  highlighted: boolean,
  box: string,
): Promise<void> {
  await page.waitForFunction(
    ([highlighted, box]) => {
      const digits = [
        ...document.querySelectorAll(`.clock:has(#${box}) .pair > :first-child > :last-child`),
      ];
      return (getComputedStyle(digits.at(-1)!).backgroundColor !== 'rgba(0, 0, 0, 0)')
        === highlighted;
    },
    [highlighted, box] as const,
    { timeout: 2000 },
  ).catch(() => {
    throw new Error(`${box} box ${highlighted ? 'never highlighted' : 'still highlighted'}`);
  });
}

/**
 * Types into the focused field through an input method, as a Japanese keyboard does: each of
 * `updates` replaces the text being composed, then `commit` ends the composition with that text,
 * or cancels it when empty. Without `commit` the composition stays open. Chromium only.
 */
export async function compose(page: Page, updates: string[], commit?: string): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  for (const text of updates) {
    await cdp.send('Input.imeSetComposition', {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    });
  }
  if (commit === undefined) {
    return;
  }
  await (commit
    ? cdp.send('Input.insertText', { text: commit })
    : cdp.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 }));
}

/**
 * The digits a box shows, as the user reads them, with the separators the page draws between
 * them: '00:45:00', '04:30' for a pace, or '012.00' for a distance ('012,00' in Spanish). `box` is
 * the field's id, as for boxHighlighted.
 */
export async function boxText(page: Page, box: string = 'time'): Promise<string> {
  const parts = page.locator(`.clock:has(#${box}) :is(.pair > :first-child, .colon)`);
  return (await parts.allTextContents()).join('');
}

/** The tag over a box: "Your goal" or "Calculated". */
export async function tagText(page: Page, kind: BoxKind): Promise<string | null> {
  return page.locator(`#${kind}-tag`).textContent();
}

/** The computed text colour of the last element matching `selector`. */
export async function colour(page: Page, selector: string): Promise<string> {
  return page.locator(selector).last().evaluate((element) => getComputedStyle(element).color);
}

/**
 * What a screen reader reads as the box's description: each described element's text in order.
 * `box` is the field's id, as for boxHighlighted.
 */
export async function description(page: Page, box: string): Promise<string> {
  return page.locator(`#${box}`).evaluate((field) =>
    field.getAttribute('aria-describedby')!.split(' ')
      .map((id) => document.getElementById(id)!.textContent)
      .filter(Boolean)
      .join(' ')
  );
}

/** The cells of the splits table's last row. */
export async function lastSplit(page: Page): Promise<string[]> {
  return page.locator('tbody tr').last().locator('td').allTextContents();
}

/** The world records block as read: its heading, then each entry's label and values in order. */
export async function records(page: Page): Promise<string[][]> {
  const section = page.locator('section[aria-labelledby=records]');
  return [
    [(await section.locator('h2').textContent())!],
    await section.locator('.men > *').allTextContents(),
    await section.locator('.women > *').allTextContents(),
  ];
}

/** The splits scroll box's content height and visible height. */
export async function scrollBox(
  page: Page,
): Promise<{ scrollHeight: number; clientHeight: number }> {
  return page.locator('.scroll').evaluate((box) => ({
    scrollHeight: box.scrollHeight,
    clientHeight: box.clientHeight,
  }));
}

/** Where the first element matching `selector` ends, in px from the window's top. */
export async function bottom(page: Page, selector: string): Promise<number> {
  return page.locator(selector).first().evaluate((element) =>
    element.getBoundingClientRect().bottom
  );
}

/** A computed style of the Total cell in the splits' row for kilometre `row`, counting from 1. */
export async function totalCellStyle(page: Page, row: number, property: string): Promise<string> {
  return page.locator(`tbody tr:nth-child(${row}) td:last-child`).evaluate(
    (cell, property) => getComputedStyle(cell).getPropertyValue(property),
    property,
  );
}
