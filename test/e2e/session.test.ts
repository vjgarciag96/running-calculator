import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { type Browser, chromium, type Locator, type Page, webkit } from 'playwright';
import {
  boxHighlighted,
  boxText,
  compose,
  description,
  openPage,
  serveSite,
  type Site,
} from './site.ts';

const OUT_OF_RANGE = 'Minutes and seconds go up to 59, and the time must be above 0.';

/** Segment `n`'s distance field, found by its accessible name. */
function km(page: Page, n: number): Locator {
  return page.getByRole('textbox', { name: `Segment ${n} Distance (km)`, exact: true });
}

/** Segment `n`'s pace field, found by its accessible name. */
function pace(page: Page, n: number): Locator {
  return page.getByRole('textbox', { name: `Segment ${n} Pace per km`, exact: true });
}

function removeButton(page: Page, n: number): Locator {
  return page.getByRole('button', { name: `Remove segment ${n}`, exact: true });
}

function addButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Add segment', exact: true });
}

/** Clears a distance field and types `text` into it, key by key. */
async function typeKm(field: Locator, text: string): Promise<void> {
  await field.fill('');
  await field.pressSequentially(text);
}

/** Taps a pace box and types its digits over what it holds, as a runner would. */
async function typePace(page: Page, field: Locator, digits: string): Promise<void> {
  await field.tap();
  await boxHighlighted(page, true, (await field.getAttribute('id'))!);
  await page.keyboard.type(digits);
}

/** Turns the default session into `segments`, typing each distance and pace. */
async function enterSession(
  page: Page,
  segments: { km: string; pace: string }[],
): Promise<void> {
  for (let n = 3; n > segments.length; n--) {
    await removeButton(page, n).click();
  }
  for (const [i, segment] of segments.entries()) {
    if (i >= 3) {
      await addButton(page).click();
    }
    await typeKm(km(page, i + 1), segment.km);
    await typePace(page, pace(page, i + 1), segment.pace);
  }
}

/** Adds rows to the default session's 3 with the button named `add` until there are 20. */
async function addUpTo20(page: Page, add: string): Promise<void> {
  for (let n = 4; n <= 20; n++) {
    await page.getByRole('button', { name: add }).click();
  }
}

/** Sets every row of the Spanish page to the longest segment, 999,99 km at 99:59. */
async function fillLongest(page: Page): Promise<void> {
  const rows = await page.locator('#segments li').count();
  for (let n = 1; n <= rows; n++) {
    await page.getByRole('textbox', { name: `Tramo ${n} Distancia (km)` }).fill('999,99');
    await page.getByRole('textbox', { name: `Tramo ${n} Ritmo por km` }).fill('9959');
  }
}

/** Each row's time as shown, '' when it has none. */
async function rowTimes(page: Page): Promise<string[]> {
  return page.locator('#segments output').allTextContents();
}

/** The session's total time and distance as they read: '1:23:45' and '16.00 km', or '–' and '– km'. */
async function totals(page: Page): Promise<{ time: string | null; km: string | null }> {
  return {
    time: await page.locator('#session-time').textContent(),
    km: await page.locator('#session-km').textContent(),
  };
}

/** The focused element as a reader names it: its id, else its aria-label, else its text. */
async function focused(page: Page): Promise<string | null | undefined> {
  return page.evaluate(() => {
    const element = document.activeElement;
    return element?.id || element?.getAttribute('aria-label') || element?.textContent;
  });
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

    test('the default session times its rows at 12:45, 13:30 and 57:30', async () => {
      assert.deepEqual(await rowTimes(page), ['12:45', '13:30', '57:30']);
    });

    test('the default session totals 16.00 km and 1:23:45', async () => {
      assert.deepEqual(await totals(page), { time: '1:23:45', km: '16.00 km' });
    });

    test('the default session on the Spanish page totals 16,00 km and 1:23:45', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');

      const shown = await totals(spanish);

      await spanish.context().close();
      assert.deepEqual(shown, { time: '1:23:45', km: '16,00 km' });
    });

    test("each session field's name includes its segment number", async () => {
      const found = {
        km: await km(page, 2).count(),
        pace: await pace(page, 2).count(),
        remove: await removeButton(page, 2).count(),
      };

      assert.deepEqual(found, { km: 1, pace: 1, remove: 1 });
    });

    test("each session field's name on the Spanish page includes its segment number", async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');

      const found = {
        km: await spanish.getByRole('textbox', { name: 'Tramo 2 Distancia (km)', exact: true })
          .count(),
        pace: await spanish.getByRole('textbox', { name: 'Tramo 2 Ritmo por km', exact: true })
          .count(),
        remove: await spanish.getByRole('button', { name: 'Quitar tramo 2', exact: true }).count(),
      };

      await spanish.context().close();
      assert.deepEqual(found, { km: 1, pace: 1, remove: 1 });
    });

    test('0.41 km at 4:13 takes 1:44', async () => {
      await enterSession(page, [{ km: '0.41', pace: '413' }]);

      assert.deepEqual(await rowTimes(page), ['1:44']);
    });

    test('two of 0.41 km at 4:13 show 1:44 each and total 0.82 km in 3:27', async () => {
      await enterSession(page, [{ km: '0.41', pace: '413' }, { km: '0.41', pace: '413' }]);

      const shown = { rows: await rowTimes(page), totals: await totals(page) };
      assert.deepEqual(shown, {
        rows: ['1:44', '1:44'],
        totals: { time: '3:27', km: '0.82 km' },
      });
    });

    test('0.50 km at 4:13 takes 2:07, rounded half up', async () => {
      await enterSession(page, [{ km: '0.50', pace: '413' }]);

      assert.deepEqual(await rowTimes(page), ['2:07']);
    });

    test('21.1 km at 5:00 takes 1:45:30', async () => {
      await enterSession(page, [{ km: '21.1', pace: '500' }]);

      assert.deepEqual(await rowTimes(page), ['1:45:30']);
    });

    test('21,1 typed on the English page shows as 21.1 and takes 1:45:30 at 5:00', async () => {
      await enterSession(page, [{ km: '21,1', pace: '500' }]);

      const shown = { field: await km(page, 1).inputValue(), rows: await rowTimes(page) };
      assert.deepEqual(shown, { field: '21.1', rows: ['1:45:30'] });
    });

    test('21.1 typed on the Spanish page shows as 21,1 and takes 1:45:30 at 5:00', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');
      const field = spanish.getByRole('textbox', { name: 'Tramo 1 Distancia (km)', exact: true });

      await typeKm(field, '21.1');
      await typePace(
        spanish,
        spanish.getByRole('textbox', { name: 'Tramo 1 Ritmo por km' }),
        '500',
      );

      const shown = {
        field: await field.inputValue(),
        time: await spanish.locator('#segments output').first().textContent(),
      };
      await spanish.context().close();
      assert.deepEqual(shown, { field: '21,1', time: '1:45:30' });
    });

    test('21,1 typed on the Spanish page takes 1:45:30 at 5:00', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');

      await typeKm(spanish.getByRole('textbox', { name: 'Tramo 1 Distancia (km)' }), '21,1');
      await typePace(
        spanish,
        spanish.getByRole('textbox', { name: 'Tramo 1 Ritmo por km' }),
        '500',
      );

      const time = await spanish.locator('#segments output').first().textContent();
      await spanish.context().close();
      assert.equal(time, '1:45:30');
    });

    test('pasting 21,1 into a distance on the English page gives 21.1', async () => {
      await km(page, 1).fill('');

      await page.keyboard.insertText('21,1');

      assert.equal(await km(page, 1).inputValue(), '21.1');
    });

    test('three of 0.01 km at 4:13 show 0:03 each and total 0.03 km in 0:08', async () => {
      const tiny = { km: '0.01', pace: '413' };

      await enterSession(page, [tiny, tiny, tiny]);

      const shown = { rows: await rowTimes(page), totals: await totals(page) };
      assert.deepEqual(shown, {
        rows: ['0:03', '0:03', '0:03'],
        totals: { time: '0:08', km: '0.03 km' },
      });
    });

    test('typing 3.456 leaves 3.45', async () => {
      await typeKm(km(page, 1), '3.456');

      assert.equal(await km(page, 1).inputValue(), '3.45');
    });

    test('typing 1234 leaves 123', async () => {
      await typeKm(km(page, 1), '1234');

      assert.equal(await km(page, 1).inputValue(), '123');
    });

    test('letters and a second separator do not get into a distance', async () => {
      await typeKm(km(page, 1), 'a2b1.1.,');

      assert.equal(await km(page, 1).inputValue(), '21.1');
    });

    test('a digit typed in the middle of 123.45 is refused, and the caret stays where it was', async () => {
      await typeKm(km(page, 1), '123.45');
      await km(page, 1).evaluate((field: HTMLInputElement) => field.setSelectionRange(1, 1));

      await page.keyboard.type('9');

      const shown = {
        field: await km(page, 1).inputValue(),
        caret: await km(page, 1).evaluate((field: HTMLInputElement) => field.selectionStart),
      };
      assert.deepEqual(shown, { field: '123.45', caret: 1 });
    });

    test('a point typed in the middle of 215 on the Spanish page shows as 21,5 with the caret after it', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');
      const field = spanish.getByRole('textbox', { name: 'Tramo 1 Distancia (km)', exact: true });
      await typeKm(field, '215');
      await field.press('ArrowLeft');

      await spanish.keyboard.type('.');

      const shown = {
        field: await field.inputValue(),
        caret: await field.evaluate((field: HTMLInputElement) => field.selectionStart),
      };
      await spanish.context().close();
      assert.deepEqual(shown, { field: '21,5', caret: 3 });
    });

    test('clearing a distance blanks its time and both totals, with no message', async () => {
      await km(page, 2).fill('');

      const shown = {
        rows: await rowTimes(page),
        totals: await totals(page),
        message: await page.locator('#session-message').textContent(),
      };
      assert.deepEqual(shown, {
        rows: ['12:45', '', '57:30'],
        totals: { time: '–', km: '– km' },
        message: '',
      });
    });

    test('a row on a 360 px screen keeps its height when its time goes blank', async () => {
      await page.setViewportSize({ width: 360, height: 800 });
      const row = page.locator('#segments li').nth(1);
      const timed = (await row.boundingBox())!.height;

      await km(page, 2).fill('');

      assert.equal((await row.boundingBox())!.height, timed);
    });

    test('typing a cleared distance back restores the totals', async () => {
      await km(page, 2).fill('');

      await km(page, 2).pressSequentially('3');

      assert.deepEqual(await totals(page), { time: '1:23:45', km: '16.00 km' });
    });

    test('a pace of 5:75 marks its box invalid and explains why in the session card', async () => {
      await typePace(page, pace(page, 2), '575');

      const shown = {
        invalid: await pace(page, 2).getAttribute('aria-invalid'),
        message: await page.locator('#session-message').textContent(),
        distanceMessage: await page.locator('#message').textContent(),
      };
      assert.deepEqual(shown, { invalid: 'true', message: OUT_OF_RANGE, distanceMessage: '' });
    });

    test('a pace of 5:75 blanks its time and both totals', async () => {
      await typePace(page, pace(page, 2), '575');

      const shown = { rows: await rowTimes(page), totals: await totals(page) };
      assert.deepEqual(shown, {
        rows: ['12:45', '', '57:30'],
        totals: { time: '–', km: '– km' },
      });
    });

    test('a screen reader hears the message with an invalid session pace box', async () => {
      await typePace(page, pace(page, 2), '575');

      const described = await description(page, (await pace(page, 2).getAttribute('id'))!);

      assert.equal(described, OUT_OF_RANGE);
    });

    test('fixing a pace of 5:75 clears the mark and the message and brings the times back', async () => {
      await typePace(page, pace(page, 2), '575');

      await typePace(page, pace(page, 2), '430');

      const shown = {
        invalid: await pace(page, 2).getAttribute('aria-invalid'),
        message: await page.locator('#session-message').textContent(),
        rows: await rowTimes(page),
        totals: await totals(page),
      };
      assert.deepEqual(shown, {
        invalid: 'false',
        message: '',
        rows: ['12:45', '13:30', '57:30'],
        totals: { time: '1:23:45', km: '16.00 km' },
      });
    });

    test('Add segment adds 1 km at the last pace, 5:45', async () => {
      await addButton(page).click();

      const shown = {
        km: await km(page, 4).inputValue(),
        pace: await boxText(page, (await pace(page, 4).getAttribute('id'))!),
        rows: await rowTimes(page),
      };
      assert.deepEqual(shown, {
        km: '1',
        pace: '05:45',
        rows: ['12:45', '13:30', '57:30', '5:45'],
      });
    });

    test('Add segment makes the totals 17.00 km and 1:29:30', async () => {
      await addButton(page).click();

      assert.deepEqual(await totals(page), { time: '1:29:30', km: '17.00 km' });
    });

    test("Add segment focuses the new row's distance", async () => {
      await addButton(page).click();

      assert.equal(await focused(page), await km(page, 4).getAttribute('id'));
    });

    test("the first key typed after Add segment replaces the new row's 1 km", async () => {
      await addButton(page).click();

      await page.keyboard.type('5');

      assert.equal(await km(page, 4).inputValue(), '5');
    });

    test('Add segment copies a last pace of 5:75 as it is', async () => {
      await typePace(page, pace(page, 3), '575');

      await addButton(page).click();

      assert.equal(await boxText(page, (await pace(page, 4).getAttribute('id'))!), '05:75');
    });

    test('Remove segment 2 leaves 3 km at 4:15 and 10 km at 5:45, 13.00 km in 1:10:15', async () => {
      await removeButton(page, 2).click();

      const shown = { rows: await rowTimes(page), totals: await totals(page) };
      assert.deepEqual(shown, {
        rows: ['12:45', '57:30'],
        totals: { time: '1:10:15', km: '13.00 km' },
      });
    });

    test('Remove segment 2 renumbers the rows', async () => {
      await removeButton(page, 2).click();

      const names = await page.locator('#segments .name').allTextContents();
      assert.deepEqual(names, ['Segment 1', 'Segment 2']);
    });

    test('Remove segment 2 focuses the remove button of the row that took its place', async () => {
      await removeButton(page, 2).click();

      assert.equal(await focused(page), 'Remove segment 2');
    });

    test("removing the last row focuses the new last row's remove button", async () => {
      await removeButton(page, 3).click();

      assert.equal(await focused(page), 'Remove segment 2');
    });

    test('with one row left, its remove button is disabled and Add segment is focused', async () => {
      await removeButton(page, 3).click();

      await removeButton(page, 2).click();

      const shown = {
        disabled: await removeButton(page, 1).isDisabled(),
        focused: await focused(page),
      };
      assert.deepEqual(shown, { disabled: true, focused: 'add' });
    });

    test('with 20 rows, Add segment is disabled', async () => {
      await addUpTo20(page, 'Add segment');

      assert.equal(await addButton(page).isDisabled(), true);
    });

    test('with 20 rows, removing one enables Add segment again', async () => {
      await addUpTo20(page, 'Add segment');

      await removeButton(page, 20).click();

      assert.equal(await addButton(page).isDisabled(), false);
    });

    test('20 of 999.99 km at 99:59 show 1666:22:20 each and total 19.999,80 km in 33327:26:40', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');
      await addUpTo20(spanish, 'Añadir tramo');

      await fillLongest(spanish);

      const shown = { rows: new Set(await rowTimes(spanish)), totals: await totals(spanish) };
      await spanish.context().close();
      assert.deepEqual(shown, {
        rows: new Set(['1666:22:20']),
        totals: { time: '33327:26:40', km: '19.999,80 km' },
      });
    });

    test('the longest Spanish session fits a 360 px screen without scrolling sideways', async () => {
      const spanish = await openPage(browser!, site, 'es/distancia/');
      await spanish.setViewportSize({ width: 360, height: 800 });
      await addUpTo20(spanish, 'Añadir tramo');

      await fillLongest(spanish);

      const { scrollWidth, clientWidth } = await spanish.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      await spanish.context().close();
      assert.ok(scrollWidth <= clientWidth, `${scrollWidth} px of page in ${clientWidth} px`);
    });

    // WebKit, like Safari by default, tabs only to text fields unless Option is held.
    const tab = type === webkit ? 'Alt+Tab' : 'Tab';

    test("Tab goes from a row's distance to its pace", async () => {
      await km(page, 1).focus();

      await page.keyboard.press(tab);

      assert.equal(await focused(page), await pace(page, 1).getAttribute('id'));
    });

    test("Tab goes from a row's pace to its remove button", async () => {
      await pace(page, 1).focus();

      await page.keyboard.press(tab);

      assert.equal(await focused(page), 'Remove segment 1');
    });

    test("Tab goes from a row's remove button to the next row's distance", async () => {
      await removeButton(page, 1).focus();

      await page.keyboard.press(tab);

      assert.equal(await focused(page), await km(page, 2).getAttribute('id'));
    });

    test("Tab goes from the last row's remove button to Add segment", async () => {
      await removeButton(page, 3).focus();

      await page.keyboard.press(tab);

      assert.equal(await focused(page), 'add');
    });

    test('Enter on Add segment adds a row', async () => {
      await addButton(page).focus();

      await page.keyboard.press('Enter');

      assert.equal(await page.locator('#segments li').count(), 4);
    });

    test('Space on a remove button removes its row', async () => {
      await removeButton(page, 2).focus();

      await page.keyboard.press(' ');

      assert.deepEqual(await rowTimes(page), ['12:45', '57:30']);
    });

    test('a tap on a session pace box highlights it', async () => {
      await pace(page, 1).tap();

      await boxHighlighted(page, true, (await pace(page, 1).getAttribute('id'))!);
    });

    test('typing over a highlighted session pace box replaces it', async () => {
      await typePace(page, pace(page, 1), '5');

      assert.equal(await boxText(page, (await pace(page, 1).getAttribute('id'))!), '00:05');
    });

    test('Backspace after typing 430 in a session pace box shows 00:43', async () => {
      await typePace(page, pace(page, 1), '430');

      await page.keyboard.press('Backspace');

      assert.equal(await boxText(page, (await pace(page, 1).getAttribute('id'))!), '00:43');
    });

    test('pasting 4:30 over a highlighted session pace box shows 04:30', async () => {
      const id = (await pace(page, 2).getAttribute('id'))!;
      await pace(page, 2).tap();
      await boxHighlighted(page, true, id);

      await page.keyboard.insertText('4:30');

      assert.equal(await boxText(page, id), '04:30');
    });

    test('a letter on a highlighted session pace box keeps the value', async () => {
      const id = (await pace(page, 1).getAttribute('id'))!;
      await pace(page, 1).tap();
      await boxHighlighted(page, true, id);

      await page.keyboard.press('a');

      assert.equal(await boxText(page, id), '04:15');
    });

    test('a word being composed over a highlighted session pace box keeps the times', {
      skip: type !== chromium && 'Playwright cannot compose text in this browser',
    }, async () => {
      await pace(page, 1).tap();
      await boxHighlighted(page, true, (await pace(page, 1).getAttribute('id'))!);

      await compose(page, ['k', 'か']);

      assert.deepEqual(await totals(page), { time: '1:23:45', km: '16.00 km' });
    });

    test('digits composed over a highlighted session pace box give its time once committed', {
      skip: type !== chromium && 'Playwright cannot compose text in this browser',
    }, async () => {
      await pace(page, 1).tap();
      await boxHighlighted(page, true, (await pace(page, 1).getAttribute('id'))!);

      await compose(page, ['5', '50'], '500');

      assert.deepEqual(await rowTimes(page), ['15:00', '13:30', '57:30']);
    });

    test('a distance being composed is checked only once committed', {
      skip: type !== chromium && 'Playwright cannot compose text in this browser',
    }, async () => {
      await km(page, 1).fill('');

      await compose(page, ['1', '1k'], '12');

      assert.equal(await km(page, 1).inputValue(), '12');
    });

    test('a distance refuses a committed composition with a letter, keeping its caret', {
      skip: type !== chromium && 'Playwright cannot compose text in this browser',
    }, async () => {
      await km(page, 1).fill('35');
      await km(page, 1).evaluate((field: HTMLInputElement) => field.setSelectionRange(1, 1));

      await compose(page, ['1', '1k'], '1k');

      const shown = {
        field: await km(page, 1).inputValue(),
        selection: await km(page, 1).evaluate((field: HTMLInputElement) => [
          field.selectionStart,
          field.selectionEnd,
        ]),
      };
      assert.deepEqual(shown, { field: '35', selection: [1, 1] });
    });

    test('removing a row while composing in its pace box leaves the other boxes working', {
      skip: type !== chromium && 'Playwright cannot compose text in this browser',
    }, async () => {
      await pace(page, 3).tap();
      await boxHighlighted(page, true, (await pace(page, 3).getAttribute('id'))!);
      await compose(page, ['k']);
      await removeButton(page, 3).click();

      await pace(page, 1).tap();

      await boxHighlighted(page, true, (await pace(page, 1).getAttribute('id'))!);
    });

    test("a tap on a second row's pace box unhighlights the first", async () => {
      await pace(page, 1).tap();
      await boxHighlighted(page, true, (await pace(page, 1).getAttribute('id'))!);

      await pace(page, 2).tap();

      await boxHighlighted(page, false, (await pace(page, 1).getAttribute('id'))!);
    });

    test("a tap on a session pace box unhighlights the distance card's pace box", async () => {
      await page.locator('#pace').tap();
      await boxHighlighted(page, true, 'pace');

      await pace(page, 1).tap();

      await boxHighlighted(page, false, 'pace');
    });
  });
}
