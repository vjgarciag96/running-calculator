import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { type Browser, chromium, type Page, webkit } from 'playwright';
import type { BoxKind } from '../../src/format.ts';
import {
  boxHighlighted,
  boxText,
  compose,
  description,
  openPage,
  serveSite,
  type Site,
  tagText,
} from './site.ts';

/** Taps each box and types its digits over what it holds, in order, as a runner would. */
async function enter(page: Page, digits: Partial<Record<BoxKind, string>>): Promise<void> {
  for (const [kind, typed] of Object.entries(digits)) {
    await page.locator(`#${kind}`).tap();
    await boxHighlighted(page, true, kind as BoxKind);
    await page.keyboard.type(typed);
  }
}

/** Taps the pin over the box. */
async function pinBox(page: Page, kind: BoxKind): Promise<void> {
  await page.locator(`#${kind}-pin`).tap();
}

/** What each box shows, which box is pinned and which one is tagged Calculated. */
async function shown(page: Page): Promise<{
  time: string;
  pace: string;
  distance: string;
  pinned: string;
  calculated: string;
}> {
  const kindOf = async (selector: string) =>
    (await page.locator(selector).getAttribute('id'))!.split('-')[0];
  return {
    time: await boxText(page, 'time'),
    pace: await boxText(page, 'pace'),
    distance: await boxText(page, 'distance'),
    pinned: await kindOf('.pin[aria-pressed=true]'),
    calculated: await kindOf('.tag:not(:empty)'),
  };
}

/** The message under the boxes, and whether the box is marked invalid. */
async function problem(
  page: Page,
  kind: BoxKind,
): Promise<{ message: string | null; invalid: string | null }> {
  return {
    message: await page.locator('#message').textContent(),
    invalid: await page.locator(`#${kind}`).getAttribute('aria-invalid'),
  };
}

/** The note under the boxes as it reads, without the parts that are hidden. */
async function note(page: Page): Promise<string> {
  return page.locator('.note').innerText();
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
      page = await openPage(browser!, site, 'en/distance/');
    });
    afterEach(async () => {
      await page.context().close();
    });

    test('the default page shows 12.00 km Calculated for 1:00:00 at a pinned 5:00', async () => {
      const opened = await shown(page);

      assert.deepEqual(opened, {
        time: '01:00:00',
        pace: '05:00',
        distance: '012.00',
        pinned: 'pace',
        calculated: 'distance',
      });
    });

    test('545 in the pinned pace gives a Calculated distance of 10.43', async () => {
      await enter(page, { pace: '545' });

      assert.deepEqual(await shown(page), {
        time: '01:00:00',
        pace: '05:45',
        distance: '010.43',
        pinned: 'pace',
        calculated: 'distance',
      });
    });

    test('1304 in the Calculated distance then makes the time Calculated, at 01:14:59', async () => {
      await enter(page, { pace: '545' });

      await enter(page, { distance: '1304' });

      assert.deepEqual(await shown(page), {
        time: '01:14:59',
        pace: '05:45',
        distance: '013.04',
        pinned: 'pace',
        calculated: 'time',
      });
    });

    test('11500 in the Calculated time then makes the distance Calculated again, at 13.04', async () => {
      await enter(page, { pace: '545', distance: '1304' });

      await enter(page, { time: '11500' });

      assert.deepEqual(await shown(page), {
        time: '01:15:00',
        pace: '05:45',
        distance: '013.04',
        pinned: 'pace',
        calculated: 'distance',
      });
    });

    test('typing in time and distance in turn never makes the pinned pace Calculated', async () => {
      const paceTags = [];

      for (
        const digits of [{ time: '11500' }, { distance: '1304' }, { time: '4500' }, {
          distance: '1000',
        }]
      ) {
        await enter(page, digits);
        paceTags.push(await tagText(page, 'pace'));
      }

      assert.deepEqual(paceTags, ['', '', '', '']);
    });

    test('with time pinned, 42:00 and 10.00 km make the pace Calculated, at 04:12', async () => {
      await pinBox(page, 'time');

      await enter(page, { time: '4200', distance: '1000' });

      assert.deepEqual(await shown(page), {
        time: '00:42:00',
        pace: '04:12',
        distance: '010.00',
        pinned: 'time',
        calculated: 'pace',
      });
    });

    test('pinning the Calculated distance makes the pace Calculated, still at 05:00', async () => {
      await pinBox(page, 'distance');

      assert.deepEqual(await shown(page), {
        time: '01:00:00',
        pace: '05:00',
        distance: '012.00',
        pinned: 'distance',
        calculated: 'pace',
      });
    });

    test('pressing the pin on the pinned box changes nothing', async () => {
      await pinBox(page, 'pace');

      assert.deepEqual(await shown(page), {
        time: '01:00:00',
        pace: '05:00',
        distance: '012.00',
        pinned: 'pace',
        calculated: 'distance',
      });
    });

    test('tapping the Calculated box and leaving it changes no roles or values', async () => {
      await page.locator('#distance').tap();
      await boxHighlighted(page, true, 'distance');

      await page.keyboard.press('Tab');

      assert.deepEqual(await shown(page), {
        time: '01:00:00',
        pace: '05:00',
        distance: '012.00',
        pinned: 'pace',
        calculated: 'distance',
      });
    });

    test('a letter on the highlighted Calculated box changes no roles or values', async () => {
      await page.locator('#distance').tap();
      await boxHighlighted(page, true, 'distance');

      await page.keyboard.press('a');

      assert.deepEqual(await shown(page), {
        time: '01:00:00',
        pace: '05:00',
        distance: '012.00',
        pinned: 'pace',
        calculated: 'distance',
      });
    });

    test('a word composed over the Calculated box changes no roles or values', {
      skip: type !== chromium && 'Playwright cannot compose text in this browser',
    }, async () => {
      await page.locator('#distance').tap();
      await boxHighlighted(page, true, 'distance');

      await compose(page, ['k', 'か'], 'か');

      assert.deepEqual(await shown(page), {
        time: '01:00:00',
        pace: '05:00',
        distance: '012.00',
        pinned: 'pace',
        calculated: 'distance',
      });
    });

    test('the Spanish page shows 13,04 km for 1:15:00 at 5:45', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');

      await enter(spanish, { time: '11500', pace: '545' });

      const distance = await boxText(spanish, 'distance');
      await spanish.context().close();
      assert.equal(distance, '013,04');
    });

    test('the Spanish page labels and tags its boxes and notes in Spanish', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');

      const text = {
        labels: await spanish.locator('label').allTextContents(),
        tag: await tagText(spanish, 'distance'),
        note: await note(spanish),
      };

      await spanish.context().close();
      assert.deepEqual(text, {
        labels: ['Tiempo', 'Ritmo por km', 'Distancia'],
        tag: 'Calculado',
        note: 'Ritmo constante. Redondeado a la baja a los 10 m más cercanos.',
      });
    });

    for (
      const { name, path } of [
        { name: 'English', path: 'en/distance/' },
        { name: 'Spanish', path: 'es/distancia/' },
      ]
    ) {
      test(`a screen reader hears the ${name} time and pace as 1:00:00 and 5:00 /km`, async () => {
        const opened = await openPage(browser!, site, path);

        const heard = {
          time: await opened.locator('#time-value').textContent(),
          pace: await opened.locator('#pace-value').textContent(),
        };

        await opened.context().close();
        assert.deepEqual(heard, { time: '1:00:00', pace: '5:00 /km' });
      });
    }

    test('a screen reader hears the Spanish distance and its tag', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');

      await enter(spanish, { time: '11500', pace: '545' });

      const described = await description(spanish, 'distance');
      await spanish.context().close();
      assert.equal(described, '13,04 km Calculado');
    });

    for (
      const { name, language, path, names } of [
        {
          name: 'English',
          language: 'en',
          path: 'en/distance/',
          names: { time: 'Pin time', pace: 'Pin pace', distance: 'Pin distance' },
        },
        {
          name: 'Spanish',
          language: 'es',
          path: 'es/distancia/',
          names: {
            time: 'Fijar el tiempo',
            pace: 'Fijar el ritmo',
            distance: 'Fijar la distancia',
          },
        },
      ]
    ) {
      test(`the ${name} pins are buttons named for their box, with pace pressed`, async () => {
        const start = await openPage(browser!, site, path);

        const pressed = {
          time: await start.getByRole('button', { name: names.time }).getAttribute('aria-pressed'),
          pace: await start.getByRole('button', { name: names.pace }).getAttribute('aria-pressed'),
          distance: await start.getByRole('button', { name: names.distance }).getAttribute(
            'aria-pressed',
          ),
        };

        await start.context().close();
        assert.deepEqual(pressed, { time: 'false', pace: 'true', distance: 'false' }, language);
      });
    }

    for (const key of ['Enter', 'Space']) {
      test(`Tab to the distance pin, then ${key}, pins the distance`, async () => {
        await page.locator('#pace').focus();
        // WebKit, like Safari by default, tabs only to text fields unless Option is held.
        await page.keyboard.press(type === webkit ? 'Alt+Tab' : 'Tab');

        await page.keyboard.press(key);

        const pressed = {
          time: await page.locator('#time-pin').getAttribute('aria-pressed'),
          pace: await page.locator('#pace-pin').getAttribute('aria-pressed'),
          distance: await page.locator('#distance-pin').getAttribute('aria-pressed'),
        };
        assert.deepEqual(pressed, { time: 'false', pace: 'false', distance: 'true' });
      });
    }

    for (
      const { name, pins, digits, empty, shows } of [
        {
          name: 'a pace from 0.01 km in 1:00:00',
          pins: 'distance',
          digits: { distance: '1' },
          empty: 'pace',
          shows: '00:00',
        },
        {
          name: 'a time from 999.99 km at 99:59',
          pins: 'pace',
          digits: { pace: '9959', distance: '99999' },
          empty: 'time',
          shows: '00:00:00',
        },
        {
          name: 'a distance from 99:59:59 at 0:01',
          pins: 'pace',
          digits: { time: '995959', pace: '1' },
          empty: 'distance',
          shows: '000.00',
        },
        {
          name: 'a pace from 999.99 km in 0:00:01, which rounds to 0',
          pins: 'distance',
          digits: { distance: '99999', time: '1' },
          empty: 'pace',
          shows: '00:00',
        },
      ] as const
    ) {
      test(`${name} leaves the box empty and says it doesn't fit`, async () => {
        await pinBox(page, pins);

        await enter(page, digits);

        const result = {
          box: await boxText(page, empty),
          message: await page.locator('#message').textContent(),
        };
        assert.deepEqual(result, { box: shows, message: "The result doesn't fit in its box." });
      });
    }

    test("a screen reader hears that the Calculated distance doesn't fit", async () => {
      await enter(page, { time: '995959', pace: '1' });

      const described = await description(page, 'distance');

      assert.equal(described, "Calculated The result doesn't fit in its box.");
    });

    test('10:00 at 7:00 gives a Calculated distance of 1.42, rounded down', async () => {
      await enter(page, { time: '1000', pace: '700' });

      assert.equal(await boxText(page, 'distance'), '001.42');
    });

    test('the note says the distance is rounded down while it is Calculated', async () => {
      assert.equal(await note(page), 'Even pace. Rounded down to the nearest 10 m.');
    });

    test('the note says only "Even pace." once the distance is pinned', async () => {
      await pinBox(page, 'distance');

      assert.equal(await note(page), 'Even pace.');
    });

    test('the longest Spanish distance fits a 360 px screen without scrolling sideways', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');
      await spanish.setViewportSize({ width: 360, height: 800 });

      await enter(spanish, { distance: '99999' });

      const { scrollWidth, clientWidth } = await spanish.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      await spanish.context().close();
      assert.ok(scrollWidth <= clientWidth, `${scrollWidth} px of page in ${clientWidth} px`);
    });

    test('1:75:00 marks the time box invalid, explains why and shows no distance', async () => {
      await enter(page, { time: '17500' });

      const result = {
        ...await problem(page, 'time'),
        distance: await boxText(page, 'distance'),
      };
      assert.deepEqual(result, {
        invalid: 'true',
        message: 'Minutes and seconds go up to 59, and the time must be above 0.',
        distance: '000.00',
      });
    });

    test('fixing 1:75:00 brings the distance back and clears the message', async () => {
      await enter(page, { time: '17500' });

      await enter(page, { time: '11500' });

      const result = {
        ...await problem(page, 'time'),
        distance: await boxText(page, 'distance'),
      };
      assert.deepEqual(result, { invalid: 'false', message: '', distance: '015.00' });
    });

    test('a pace of 5:75 marks the pace box invalid and not the time box', async () => {
      await enter(page, { pace: '575' });

      const invalid = {
        time: await page.locator('#time').getAttribute('aria-invalid'),
        pace: await page.locator('#pace').getAttribute('aria-invalid'),
      };
      assert.deepEqual(invalid, { time: 'false', pace: 'true' });
    });

    test('a pace of 5:75 explains why', async () => {
      await enter(page, { pace: '575' });

      assert.deepEqual(await problem(page, 'pace'), {
        invalid: 'true',
        message: 'Minutes and seconds go up to 59, and the time must be above 0.',
      });
    });

    test('a time of all zeros shows no message and no distance', async () => {
      await enter(page, { time: '000' });

      const result = {
        ...await problem(page, 'time'),
        distance: await boxText(page, 'distance'),
      };
      assert.deepEqual(result, { invalid: 'false', message: '', distance: '000.00' });
    });

    test('a pace of all zeros shows no message and no distance', async () => {
      await enter(page, { pace: '0000' });

      const result = {
        ...await problem(page, 'pace'),
        distance: await boxText(page, 'distance'),
      };
      assert.deepEqual(result, { invalid: 'false', message: '', distance: '000.00' });
    });

    test('Backspace on a highlighted box shows no distance', async () => {
      await page.locator('#time').tap();
      await boxHighlighted(page, true, 'time');

      await page.keyboard.press('Backspace');

      assert.equal(await boxText(page, 'distance'), '000.00');
    });

    test('Backspace on a highlighted box leaves it empty with a caret', async () => {
      await page.locator('#time').tap();
      await boxHighlighted(page, true, 'time');

      await page.keyboard.press('Backspace');

      assert.equal(
        await page.locator('.clock:has(#time) .caret:visible').count(),
        1,
        'caret not shown',
      );
    });

    test('Backspace after 11500 shows 00:11:50', async () => {
      await enter(page, { time: '11500' });

      await page.keyboard.press('Backspace');

      assert.equal(await boxText(page, 'time'), '00:11:50');
    });

    test('Backspace after 1304 in the distance shows 001.30', async () => {
      await enter(page, { distance: '1304' });

      await page.keyboard.press('Backspace');

      assert.equal(await boxText(page, 'distance'), '001.30');
    });

    test('pasting 4:30 over the highlighted pace shows 04:30', async () => {
      await page.locator('#pace').tap();
      await boxHighlighted(page, true, 'pace');

      await page.keyboard.insertText('4:30');

      assert.equal(await boxText(page, 'pace'), '04:30');
    });

    test('pasting 13.04 over the highlighted distance shows 013.04', async () => {
      await page.locator('#distance').tap();
      await boxHighlighted(page, true, 'distance');

      await page.keyboard.insertText('13.04');

      assert.equal(await boxText(page, 'distance'), '013.04');
    });

    test('pasting 42.195 over the highlighted distance reads it as km and shows 042.19', async () => {
      await page.locator('#distance').tap();
      await boxHighlighted(page, true, 'distance');

      await page.keyboard.insertText('42.195');

      assert.equal(await boxText(page, 'distance'), '042.19');
    });

    test('a letter on a highlighted box keeps the value', async () => {
      await page.locator('#time').tap();
      await boxHighlighted(page, true, 'time');

      await page.keyboard.press('a');

      assert.equal(await boxText(page, 'time'), '01:00:00');
    });

    test('a word being composed over a highlighted box leaves the distance showing', {
      skip: type !== chromium && 'Playwright cannot compose text in this browser',
    }, async () => {
      await page.locator('#time').tap();
      await boxHighlighted(page, true, 'time');

      await compose(page, ['k', 'か']);

      assert.equal(await boxText(page, 'distance'), '012.00');
    });

    test('digits composed over a highlighted box give the distance once committed', {
      skip: type !== chromium && 'Playwright cannot compose text in this browser',
    }, async () => {
      await page.locator('#time').tap();
      await boxHighlighted(page, true, 'time');

      await compose(page, ['4', '45'], '45');

      assert.equal(await boxText(page, 'distance'), '000.15');
    });

    test('a screen reader hears the message with an invalid time box', async () => {
      await enter(page, { time: '17500' });

      const described = await description(page, 'time');

      assert.equal(described, 'Minutes and seconds go up to 59, and the time must be above 0.');
    });

    for (
      const { from, link, to } of [
        { from: 'en/distance/', link: 'Pace', to: '/en/' },
        { from: 'en/distance/', link: 'Running tools', to: '/en/' },
        { from: 'en/', link: 'Distance', to: '/en/distance/' },
        { from: 'es/distancia/', link: 'Ritmo', to: '/es/' },
        { from: 'es/distancia/', link: 'Running tools', to: '/es/' },
        { from: 'es/', link: 'Distancia', to: '/es/distancia/' },
        { from: 'en/marathon/', link: 'Pace', to: '/en/' },
        { from: 'en/marathon/', link: 'Distance', to: '/en/distance/' },
        { from: 'es/media-maraton/', link: 'Ritmo', to: '/es/' },
        { from: 'es/media-maraton/', link: 'Distancia', to: '/es/distancia/' },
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

    test('the nav marks the distance page as the current one', async () => {
      const current = page.locator('nav [aria-current=page]');

      assert.equal(await current.textContent(), 'Distance');
    });
  });
}
