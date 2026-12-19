import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { type Browser, chromium, type Page, webkit } from 'playwright';
import { MAX_BYTES } from '../../src/course.ts';
import { gpx, type Profile } from '../gpx.ts';
import { boxHighlighted, boxText, openPage, serveSite, type Site } from './site.ts';

// Scenario 1's course: a flat km at 100 m, a km climbing to 150 m, a km back down to 100 m.
const HILL: Profile = [[0, 100], [1, 100], [2, 150], [3, 100]];
// A flat 2.5 km.
const FLAT: Profile = [[0, 100], [2.5, 100]];
// A course that climbs 50 m and comes down only 30 m.
const RISE: Profile = [[0, 100], [1, 150], [2, 120]];

// The hill's splits at 15:00: km, pace, total and net elevation.
const HILL_SPLITS = [
  ['1', '4:53', '4:53', '0'],
  ['2', '5:38', '10:31', '+50'],
  ['3', '4:29', '15:00', '\u221250'],
];

// Files the page can't plan from, each with the one message it shows.
const BAD_FILES = [
  { name: 'notes.txt', text: 'Run 3 km easy, then 5 strides.', message: 'unreadable' },
  { name: 'broken.gpx', text: gpx(HILL).slice(0, 200), message: 'unreadable' },
  {
    name: 'map.kml',
    text: '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark/></kml>',
    message: 'unreadable',
  },
  { name: 'point.gpx', text: gpx([[0, 100], [0, 100]]), message: 'noRoute' },
  { name: 'flat.gpx', text: gpx(HILL, { elevation: false }), message: 'noElevation' },
  { name: 'huge.gpx', text: Buffer.alloc(MAX_BYTES + 1, ' '), message: 'tooLarge' },
] as const;

/** Picks a file named `name` holding `text` in the course picker. */
async function choose(page: Page, text: string | Buffer, name = 'course.gpx'): Promise<void> {
  await page.locator('#file').setInputFiles({
    name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(text),
  });
}

/** Picks a GPX file of the course along `profile`, and waits for its splits to end at `lastKm`. */
async function load(
  page: Page,
  profile: Profile,
  lastKm: string,
  options?: Parameters<typeof gpx>[1],
): Promise<void> {
  await choose(page, gpx(profile, options));
  await page.locator('tbody tr:last-child td:first-child', { hasText: lastKm }).waitFor();
}

/** Taps the time box and types `digits` over what it holds. */
async function enterTime(page: Page, digits: string): Promise<void> {
  await page.locator('#time').tap();
  await boxHighlighted(page, true, 'time');
  await page.keyboard.type(digits);
}

/** The splits table's rows, each as its cells' text, or [] while it is hidden. */
async function splits(page: Page): Promise<string[][]> {
  if (await page.locator('#splits-card').isHidden()) {
    return [];
  }
  return page.locator('tbody tr').evaluateAll((rows) =>
    rows.map((row) => [...(row as HTMLTableRowElement).cells].map((cell) => cell.textContent!))
  );
}

/** The summary's values: distance, ascent, descent and average pace. */
async function summary(page: Page): Promise<string[]> {
  return page.locator('.summary b').allTextContents();
}

/** The file messages showing, by their text. */
async function fileMessages(page: Page): Promise<string[]> {
  return page.locator('#file-message p:visible').allTextContents();
}

/** Waits for the message with this id to show. */
async function messageShown(page: Page, id: string): Promise<void> {
  await page.locator(`#${id}`).waitFor();
}

for (const type of [chromium, webkit]) {
  describe(type.name(), () => {
    let site: Site;
    let browser: Browser | undefined;
    let page: Page;

    before(async () => {
      site = await serveSite();
      // GitHub's Ubuntu runner can't start Chromium's sandbox. The pages only reach our own
      // server, so the sandbox has nothing untrusted to contain.
      browser = await type.launch({ chromiumSandbox: false });
    });
    // A browser that failed to launch must not keep the server open, or the run never exits.
    after(async () => {
      await browser?.close();
      await site.close();
    });
    beforeEach(async () => {
      page = await openPage(browser!, site, 'en/course/');
    });
    afterEach(async () => {
      await page.context().close();
    });

    for (
      const { from, link, to } of [
        { from: 'en/', link: 'Course', to: '/en/course/' },
        { from: 'en/marathon/', link: 'Course', to: '/en/course/' },
        { from: 'en/distance/', link: 'Course', to: '/en/course/' },
        { from: 'es/', link: 'Recorrido', to: '/es/recorrido/' },
        { from: 'es/media-maraton/', link: 'Recorrido', to: '/es/recorrido/' },
        { from: 'es/distancia/', link: 'Recorrido', to: '/es/recorrido/' },
        { from: 'en/course/', link: 'Pace', to: '/en/' },
        { from: 'en/course/', link: 'Distance', to: '/en/distance/' },
        { from: 'en/course/', link: 'Running tools', to: '/en/' },
        { from: 'es/recorrido/', link: 'Ritmo', to: '/es/' },
        { from: 'es/recorrido/', link: 'Distancia', to: '/es/distancia/' },
      ]
    ) {
      test(`${link} on /${from} goes to ${to}`, async () => {
        const start = await openPage(browser!, site, from);

        await start.getByRole('link', { name: link, exact: true }).click();

        await start.waitForURL((url) => url.pathname !== `/${from}`);
        const path = new URL(start.url()).pathname;
        await start.context().close();
        assert.equal(path, to);
      });
    }

    test('the hill at 15:00 runs the climb slower and the descent faster', async () => {
      await load(page, HILL, '3');

      await enterTime(page, '1500');

      assert.deepEqual(await splits(page), HILL_SPLITS);
    });

    test('the hill sums up as 3.00 km with 50 m up and down at 5:00 /km on average', async () => {
      await load(page, HILL, '3');

      await enterTime(page, '1500');

      assert.deepEqual(await summary(page), ['3.00 km', '50 m', '50 m', '5:00 /km']);
    });

    test('a course that ends higher sums up its 50 m of ascent and 30 m of descent apart', async () => {
      await load(page, RISE, '2');

      assert.deepEqual(await summary(page), ['2.00 km', '50 m', '30 m', '5:00 /km']);
    });

    test('a course measuring 2.503 km ends its splits on 2.5, to the nearest 10 m', async () => {
      await load(page, [[0, 100], [2.503, 100]], '2.5');

      assert.deepEqual((await splits(page)).at(-1), ['2.5', '5:12', '13:00', '0']);
    });

    test('a course too long for the time box at 5:00/km fills it with 99:59:59', async () => {
      await load(page, [[0, 100], [1300, 100]], '1,300', { spacing: 100000 });

      assert.deepEqual(
        { time: await boxText(page), summary: await summary(page) },
        { time: '99:59:59', summary: ['1,300.00 km', '0 m', '0 m', '4:37 /km'] },
      );
    });

    test('a flat 2.5 km at 12:30 ends on a partial km at 5:00', async () => {
      await load(page, FLAT, '2.5');

      await enterTime(page, '1230');

      assert.deepEqual(await splits(page), [
        ['1', '5:00', '5:00', '0'],
        ['2', '5:00', '10:00', '0'],
        ['2.5', '5:00', '12:30', '0'],
      ]);
    });

    test('a course loaded before any time is typed sets the time to 5:00/km', async () => {
      await load(page, HILL, '3');

      assert.equal(await boxText(page), '00:15:00');
    });

    test('a typed time stays when another course is loaded', async () => {
      await load(page, HILL, '3');
      await enterTime(page, '1800');

      await load(page, FLAT, '2.5');

      assert.equal(await boxText(page), '00:18:00');
    });

    test('changing the time updates the splits without a reload', async () => {
      await load(page, HILL, '3');
      await page.evaluate(() => Object.assign(window, { unloaded: true }));

      await enterTime(page, '1800');

      assert.deepEqual(
        {
          last: (await splits(page)).at(-1),
          unloaded: await page.evaluate(() => 'unloaded' in window),
        },
        { last: ['3', '5:29', '18:00', '\u221250'], unloaded: true },
      );
    });

    test('a file of route points plans the same as its track', async () => {
      await load(page, HILL, '3', { tag: 'rtept' });

      assert.deepEqual(await splits(page), HILL_SPLITS);
    });

    test('a track with a point every metre plans the same as the sparse one', async () => {
      await load(page, HILL, '3', { spacing: 1 });

      assert.deepEqual(await splits(page), HILL_SPLITS);
    });

    test('a file whose elements carry a namespace prefix plans the same', async () => {
      await load(page, HILL, '3', { prefix: 'gpx' });

      assert.deepEqual(await splits(page), HILL_SPLITS);
    });

    for (const { name, text, message } of BAD_FILES) {
      test(`${name} shows only the ${message} message and no splits`, async () => {
        await choose(page, text, name);
        await messageShown(page, message);

        assert.deepEqual(
          { messages: await fileMessages(page), splits: await splits(page) },
          { messages: [MESSAGES[message]], splits: [] },
        );
      });

      test(`a course loaded after ${name} clears the message and shows its splits`, async () => {
        await choose(page, text, name);
        await messageShown(page, message);

        await load(page, HILL, '3');

        assert.deepEqual(
          { messages: await fileMessages(page), splits: await splits(page) },
          { messages: [], splits: HILL_SPLITS },
        );
      });
    }

    test('a bad file after a course hides its splits', async () => {
      await load(page, HILL, '3');

      await choose(page, 'not a course', 'notes.txt');
      await messageShown(page, 'unreadable');

      assert.deepEqual(await splits(page), []);
    });

    test('a time out of range shows its message and hides the splits', async () => {
      await load(page, HILL, '3');

      await enterTime(page, '17500');

      assert.deepEqual(
        {
          message: await page.locator('#message').innerText(),
          invalid: await page.locator('#time').getAttribute('aria-invalid'),
          summary: await page.locator('#summary').isVisible(),
          splits: await splits(page),
        },
        {
          message: 'Minutes and seconds go up to 59, and the time must be above 0.',
          invalid: 'true',
          summary: false,
          splits: [],
        },
      );
    });

    test('loading a course makes no network request', async () => {
      const requests: string[] = [];
      page.on('request', (request) => requests.push(request.url()));

      await load(page, HILL, '3');

      assert.deepEqual(requests, []);
    });

    test('the page says the file stays on the device', async () => {
      const line = page.getByText(
        'The file stays on your device: it is read in your browser and never uploaded.',
      );

      assert.ok(await line.isVisible(), 'privacy line visible');
    });

    test('the page opens with no splits, no summary and no messages', async () => {
      assert.deepEqual(
        {
          summary: await page.locator('#summary').isVisible(),
          splits: await splits(page),
          messages: await fileMessages(page),
          time: await page.locator('#message').innerText(),
        },
        { summary: false, splits: [], messages: [], time: '' },
      );
    });

    test('the Spanish page shows the hill in Spanish with decimal commas', async () => {
      const spanish = await openPage(browser!, site, 'es/recorrido/');
      await load(spanish, HILL, '3');

      const shown = {
        labels: await spanish.locator('.summary li > span').allTextContents(),
        values: await summary(spanish),
        heading: await spanish.locator('#splits').textContent(),
        columns: await spanish.locator('th').allTextContents(),
      };
      await spanish.context().close();
      assert.deepEqual(shown, {
        labels: ['Distancia', 'Desnivel positivo', 'Desnivel negativo', 'Ritmo medio'],
        values: ['3,00 km', '50 m', '50 m', '5:00 /km'],
        heading: 'Parciales',
        columns: ['km', 'Ritmo', 'Total', 'Desnivel (m)'],
      });
    });

    test('the Spanish page ends a flat 2.5 km on 2,5', async () => {
      const spanish = await openPage(browser!, site, 'es/recorrido/');

      await load(spanish, FLAT, '2,5');

      const last = (await splits(spanish)).at(-1);
      await spanish.context().close();
      assert.deepEqual(last, ['2,5', '5:12', '13:00', '0']);
    });

    test('the Spanish page labels the picker and says the file stays on the device', async () => {
      const spanish = await openPage(browser!, site, 'es/recorrido/');

      const shown = {
        label: await spanish.locator('label[for=file]').textContent(),
        help: await spanish.locator('.help').allTextContents(),
      };
      await spanish.context().close();
      assert.deepEqual(shown, {
        label: 'Recorrido (archivo GPX)',
        help: [
          'Elige el archivo GPX del recorrido de tu carrera y pon tu tiempo final objetivo.',
          'El archivo no sale de tu dispositivo: se lee en tu navegador y nunca se sube.',
        ],
      });
    });

    for (const { name, text, message } of BAD_FILES) {
      test(`the Spanish page explains ${name} in Spanish`, async () => {
        const spanish = await openPage(browser!, site, 'es/recorrido/');

        await choose(spanish, text, name);
        await messageShown(spanish, message);

        const shown = await fileMessages(spanish);
        await spanish.context().close();
        assert.deepEqual(shown, [SPANISH_MESSAGES[message]]);
      });
    }

    test('the Spanish page shows the time message in Spanish', async () => {
      const spanish = await openPage(browser!, site, 'es/recorrido/');
      await load(spanish, HILL, '3');

      await enterTime(spanish, '17500');

      const shown = await spanish.locator('#message').innerText();
      await spanish.context().close();
      assert.equal(
        shown,
        'Los minutos y los segundos llegan hasta 59, y el tiempo tiene que ser mayor que 0.',
      );
    });

    test('a screen reader hears the file message with the picker', async () => {
      await choose(page, 'not a course', 'notes.txt');
      await messageShown(page, 'unreadable');

      const described = await page.locator('#file').evaluate((field) =>
        field.getAttribute('aria-describedby')!.split(' ')
          .map((id) => (document.getElementById(id) as HTMLElement).innerText.trim())
          .filter(Boolean)
      );

      assert.deepEqual(described, [
        "This file isn't a GPX file we can read.",
        'Choose the GPX file of your race course, then set your goal finish time.',
      ]);
    });

    test('the nav marks the course page as the current one', async () => {
      const current = page.locator('nav [aria-current=page]');

      assert.equal(await current.textContent(), 'Course');
    });

    for (const path of ['en/course/', 'es/recorrido/', 'es/distancia/']) {
      test(`/${path} does not scroll sideways at 320 px`, async () => {
        const narrow = await openPage(browser!, site, path);

        await narrow.setViewportSize({ width: 320, height: 640 });

        const { scrollWidth, clientWidth } = await narrow.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        await narrow.context().close();
        assert.ok(scrollWidth <= clientWidth, `${scrollWidth} px of page in ${clientWidth} px`);
      });
    }
  });
}

const MESSAGES = {
  tooLarge: 'This file is too large.',
  unreadable: "This file isn't a GPX file we can read.",
  noRoute: 'This GPX file has no route to follow.',
  noElevation: "This GPX file has no elevation, so it can't adjust the pace.",
};

const SPANISH_MESSAGES = {
  tooLarge: 'Este archivo es demasiado grande.',
  unreadable: 'Este archivo no es un archivo GPX que podamos leer.',
  noRoute: 'Este archivo GPX no tiene un recorrido que seguir.',
  noElevation: 'Este archivo GPX no tiene altitud, así que no se puede ajustar el ritmo.',
};
