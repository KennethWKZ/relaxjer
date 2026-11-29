// The live demo (pages.yml → /relaxjer/demo/): the demo trip built with its clock set, so a visitor lands on a day under
// way rather than on a countdown. Global setup builds trip-demo.html the way the workflow does, with the workflow's
// clock, and in each visitor's own year. And a page with no Google key, like the demo, never offers a Google search it could only fail.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { fillAll, show } from '../support/page.mjs';
/* global EXTRA */

test.describe('the live demo', { tag: '@demo' }, () => {
	test.skip(!!(process.env.TRIP_DIR || process.env.LEGACY_ENGINE_DIR), 'the live demo is the demo trip, on this engine');
	test.use({ tripNow: null }); // no test clock: the page runs on its own demo clock

	test('opens on Day 3 with a stop under way, not on a countdown', async ({ page }) => {
		await page.goto('/trip-demo.html');
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
		await expect(page.locator('#d3 .stop.now')).toContainText('Xinbeitou');
		await expect(page.locator('.now-day')).toHaveText('Day 3');
		await expect(page.locator('.now-num'), 'no "days to go" countdown on a day under way').toHaveCount(0);
	});

	// the demo's data is one March; a visitor sees it in their own year, moved by whole weeks so each weekday holds
	for (const [today, year, day3] of [
		['2028-06-01T09:00:00+08:00', '2028', 'Mon 13 Mar'],
		['2031-01-15T09:00:00+08:00', '2031', 'Mon 17 Mar'],
	]) {
		test(`a visitor in ${year} sees the trip in ${year}, every weekday where it was`, async ({ page }) => {
			await page.clock.setFixedTime(new Date(today));
			await page.goto('/trip-demo.html');
			await expect(page.locator('#app [data-sec]').first()).toBeAttached();
			await expect(page).toHaveTitle(new RegExp(` ${year}$`));
			await expect(page.locator('.now-day')).toHaveText('Day 3');
			await expect(page.locator('#now')).toContainText(day3);
			await expect(page.locator('#d3 .stop.now')).toContainText('Xinbeitou');
			expect(await page.locator('body').innerText(), 'no date left behind in the data’s own year').not.toContain('2027');
		});
	}

	// a forecast written for the data's own days moves with them: kept under its dates, it was left behind, and every
	// day said "No forecast yet" (step 4)
	test('a forecast written for the demo’s own dates moves with the trip into the visitor’s year', async ({ page }) => {
		await page.clock.setFixedTime(new Date('2028-06-01T09:00:00+08:00'));
		await page.addInitScript(() => {
			const day = new Proxy({}, { get: () => ({ tmin: 14, tmax: 21, rain: 30, mm: 1, code: 3 }) }); // any spot
			let fc = { checked: '2027-03-12', days: { '2027-03-13': day, '2027-03-14': day } }; // the data's own first days
			Object.defineProperty(window, 'FORECAST', {
				configurable: true,
				get: () => fc,
				set: (v) => {
					if (v && v.days && Object.keys(v.days).length) fc = v;
				},
			});
		});
		await page.goto('/trip-demo.html#weather');
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
		await expect(page.locator('#weather .fc-row:not(.is-none)'), 'its first two days, moved with them').toHaveCount(2);
		expect(await page.evaluate(() => Object.keys(window.FORECAST.days).every((k) => k.startsWith('2028')))).toBe(true);
	});

	test.describe('on a first visit', () => {
		test.use({ tripLang: null }); // nothing stored: the page picks its own language

		test('greets the visitor in English, says it is a demo, and never asks where they are', async ({ page }) => {
			await page.goto('/trip-demo.html');
			await expect(page.locator('#app [data-sec]').first()).toBeAttached();
			await expect(page.locator('html'), 'a visitor from the English landing page reads English').toHaveAttribute('lang', 'en');
			await expect(page.locator('#demoStrip')).toContainText('Demo trip');
			await expect(page.locator('#demoStrip').getByRole('link', { name: 'Back to RelaxJer' })).toHaveAttribute('href', '../');
			// the visitor isn't on the trip: where they are can't tell the group's progress
			await expect(page.locator('#now .geo-ask')).toHaveCount(0);
			await expect(page.locator('[data-late-loc]')).toHaveCount(0);
		});
	});
});

test.describe('a trip page that is not the live demo', () => {
	test.use({ tripLang: null });

	test('opens in Chinese, with no demo strip', async ({ page }) => {
		await openTrip(page);
		await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
		await expect(page.locator('#demoStrip')).toHaveCount(0);
	});
});

test('a page without a Google key offers no Google search when adding a stop', async ({ page }) => {
	await openTrip(page);
	await (await show(page, '[data-add-gap]')).click();
	const sheet = page.locator('#placeSheet');
	await sheet.locator('[data-addq]').fill('zzqx nowhere');
	await expect(sheet.locator('[data-add-res]')).toContainText("The page doesn't have this place.");
	await expect(sheet.locator('[data-add-g]')).toHaveCount(0);
});

test("a page without a Google key offers no Google search in the map's place search", async ({ page }) => {
	await openTrip(page);
	const q = await show(page, '#mapq'); // the map's view
	await q.fill('zzqx nowhere');
	await expect(page.locator('#mapres')).toBeVisible();
	await expect(page.locator('#mappane')).toContainText('Nothing found');
	await expect(page.locator('#mapres [data-gsearch]')).toHaveCount(0);
});

test.describe('the Sapporo live demo', { tag: '@demo' }, () => {
	test.skip(!!(process.env.TRIP_DIR || process.env.LEGACY_ENGINE_DIR), 'the live demo is the demo trip, on this engine');
	test.use({ tripNow: null }); // its own demo clock, from pages.yml

	test('opens on Day 3 in Snow Light Path, a booked lesson under way, every name also in Japanese', async ({ page }) => {
		await page.goto('/trip-demo-sapporo.html');
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
		await expect(page.locator('html')).toHaveAttribute('data-world', 'snowlight');
		await expect(page.locator('.now-day')).toHaveText('Day 3');
		await expect(page.locator('#d3 .stop.now')).toContainText('Ski lesson');
		await expect(page.locator('.now-num'), 'no countdown on a day under way').toHaveCount(0);
		await expect(page.locator('#d3 [data-native] .nat-t').first()).toHaveAttribute('lang', 'ja');
		await expect(await show(page, '#d3 .l-motif'), "the day's mark, in its view").toBeVisible();
	});

	// names read with their Japanese beside them, in either language, so a row matches the shop's sign
	test('a meal row shows its name with the Japanese after it', async ({ page }) => {
		await page.goto('/trip-demo-sapporo.html');
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
		const f = await page.evaluate(() => (EXTRA.food || []).find((x) => x.name_en && x.name_trad && !x.name_en.includes(x.name_trad)));
		test.skip(!f, 'no meal whose English name lacks its Japanese one');
		await fillAll(page); // the day's food list waits in its sheet until opened
		const row = page.locator('.food-row .fr-name', { hasText: f.name_en }).first();
		await expect(row).toHaveText(`${f.name_en} (${f.name_trad})`);
	});

	test("a flying day's plane climbs into its picture once, then rests where it's drawn and rides the air", async ({ page }) => {
		await page.goto('/trip-demo-sapporo.html#d1');
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
		const jet = page.locator('#d1 .day-art > .art-actor[data-actor="plane-jet"]');
		await expect(page.locator('#d1 .day-art')).toHaveClass(/\bis-live\b/);
		await expect(jet, 'arrived').toHaveAttribute('data-arrived', '', { timeout: 6000 });
		expect(await jet.evaluate((el) => [getComputedStyle(el).opacity, getComputedStyle(el).animationIterationCount])).toEqual(['1', 'infinite']);
	});
});
