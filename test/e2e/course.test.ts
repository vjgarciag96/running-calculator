import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { type Browser, chromium, type Page, webkit } from 'playwright';
import { openPage, serveSite, type Site } from './site.ts';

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
