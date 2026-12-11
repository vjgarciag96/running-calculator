import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { type Browser, chromium, type Page, webkit } from 'playwright';
import {
  boxHighlighted,
  boxText,
  compose,
  description,
  openPage,
  serveSite,
  type Site,
} from './site.ts';

/** Taps each box and types its digits over what it holds, as a runner would. */
async function enter(page: Page, digits: { time?: string; pace?: string }): Promise<void> {
  for (const [kind, typed] of Object.entries(digits)) {
    await page.locator(`#${kind}`).tap();
    await boxHighlighted(page, true, kind as 'time' | 'pace');
    await page.keyboard.type(typed);
  }
}

/** The distance as it reads: '13.04 km', or '– km' when there is none. */
async function result(page: Page): Promise<string | null> {
  return page.locator('#result').textContent();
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

    test('the default page shows 12.00 km for 1:00:00 at 5:00', async () => {
      const shown = {
        time: await boxText(page, 'time'),
        pace: await boxText(page, 'pace'),
        result: await result(page),
      };

      assert.deepEqual(shown, { time: '01:00:00', pace: '05:00', result: '12.00 km' });
    });

    test('1:15:00 at 5:45 reaches 13.04 km', async () => {
      await enter(page, { time: '11500', pace: '545' });

      assert.equal(await result(page), '13.04 km');
    });

    test('the Spanish page shows 13,04 km for 1:15:00 at 5:45', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');

      await enter(spanish, { time: '11500', pace: '545' });

      const shown = await result(spanish);
      await spanish.context().close();
      assert.equal(shown, '13,04 km');
    });

    test('30:00 at 6:00 reaches 5.00 km', async () => {
      await enter(page, { time: '3000', pace: '600' });

      assert.equal(await result(page), '5.00 km');
    });

    test('42:00 at 4:13 reaches 9.96 km, rounded down', async () => {
      await enter(page, { time: '4200', pace: '413' });

      assert.equal(await result(page), '9.96 km');
    });

    test('99:59:59 at 0:01 reaches 359,999.00 km', async () => {
      await enter(page, { time: '995959', pace: '1' });

      assert.equal(await result(page), '359,999.00 km');
    });

    test('the longest Spanish distance fits a 360 px screen without scrolling sideways', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');
      await spanish.setViewportSize({ width: 360, height: 800 });

      await enter(spanish, { time: '995959', pace: '1' });

      const { scrollWidth, clientWidth } = await spanish.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      await spanish.context().close();
      assert.ok(scrollWidth <= clientWidth, `${scrollWidth} px of page in ${clientWidth} px`);
    });

    test('1:75:00 marks the time box invalid, explains why and shows no distance', async () => {
      await enter(page, { time: '17500' });

      const shown = {
        invalid: await page.locator('#time').getAttribute('aria-invalid'),
        message: await page.locator('#message').textContent(),
        result: await result(page),
      };
      assert.deepEqual(shown, {
        invalid: 'true',
        message: 'Minutes and seconds go up to 59, and the time must be above 0.',
        result: '– km',
      });
    });

    test('fixing 1:75:00 brings the distance back and clears the message', async () => {
      await enter(page, { time: '17500' });

      await enter(page, { time: '11500' });

      const shown = {
        invalid: await page.locator('#time').getAttribute('aria-invalid'),
        message: await page.locator('#message').textContent(),
        result: await result(page),
      };
      assert.deepEqual(shown, { invalid: 'false', message: '', result: '15.00 km' });
    });

    test('a pace of 5:75 marks the pace box invalid and not the time box', async () => {
      await enter(page, { pace: '575' });

      const invalid = {
        time: await page.locator('#time').getAttribute('aria-invalid'),
        pace: await page.locator('#pace').getAttribute('aria-invalid'),
      };
      assert.deepEqual(invalid, { time: 'false', pace: 'true' });
    });

    test('a time of all zeros shows no message and no distance', async () => {
      await enter(page, { time: '000' });

      const shown = {
        invalid: await page.locator('#time').getAttribute('aria-invalid'),
        message: await page.locator('#message').textContent(),
        result: await result(page),
      };
      assert.deepEqual(shown, { invalid: 'false', message: '', result: '– km' });
    });

    test('a pace of all zeros shows no message and no distance', async () => {
      await enter(page, { pace: '0000' });

      const shown = {
        invalid: await page.locator('#pace').getAttribute('aria-invalid'),
        message: await page.locator('#message').textContent(),
        result: await result(page),
      };
      assert.deepEqual(shown, { invalid: 'false', message: '', result: '– km' });
    });

    test('Backspace on a highlighted box shows no distance', async () => {
      await page.locator('#time').tap();
      await boxHighlighted(page, true, 'time');

      await page.keyboard.press('Backspace');

      assert.equal(await result(page), '– km');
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

    test('pasting 4:30 over the highlighted pace shows 04:30', async () => {
      await page.locator('#pace').tap();
      await boxHighlighted(page, true, 'pace');

      await page.keyboard.insertText('4:30');

      assert.equal(await boxText(page, 'pace'), '04:30');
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

      assert.equal(await result(page), '12.00 km');
    });

    test('digits composed over a highlighted box give the distance once committed', {
      skip: type !== chromium && 'Playwright cannot compose text in this browser',
    }, async () => {
      await page.locator('#time').tap();
      await boxHighlighted(page, true, 'time');

      await compose(page, ['4', '45'], '45');

      assert.equal(await result(page), '0.15 km');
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
