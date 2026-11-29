// A day as one row, the same in the week on Today, Days, the rail and the map's list (ADR-20261128-progressive-disclosure):
// its short name (days[].short, else the first place of its route and how many), the seal beside its date when it holds
// a fixed time, and its forecast on the right only while the day is inside the forecast. Any trip; one @demo test.
// On a phone and a tablet the rows are read in Today's list; on a desktop the rail lists the days and Today's list steps
// aside (audit batch 8), so the same rules are read in the rail.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { show } from '../support/page.mjs';
import { shortFromTitle } from '../../engine/src/core/plan.mjs';
/* global DAYS */

const week = '#top .week .wk';

/** where a day's rows are on this screen: Today's list, or the rail on a desktop. row: every day's row, in order;
 *  title: its short name; date: its date (with the seal) */
async function dayRows(page) {
	if (await page.locator('#rail').isVisible()) {
		const ids = await page.evaluate(() => DAYS.map((d) => d.id));
		return { desk: true, row: ids.map((id) => `#rail a.rl[data-rail="${id}"]`).join(', '), title: '.rl-t > small', date: '.rl-t > b' };
	}
	await show(page, week);
	return { desk: false, row: week, title: '.wk-title', date: '.wk-date' };
}

test("each day's row says its short name, or the first place of its route and how many, on one line", async ({ page }) => {
	await openTrip(page);
	const { days, en } = await page.evaluate(() => ({
		days: DAYS.map((d) => ({ short: d.short, title: d.title })),
		en: document.documentElement.lang.startsWith('en'),
	}));
	const L = (t) => (en ? t[1] : t[0]);
	const want = days.map((d) => (d.short ? L(d.short) : shortFromTitle(L(d.title), en ? 'en' : 'zh')));
	const R = await dayRows(page);
	const titles = page.locator(R.row).locator(R.title);
	await expect(titles).toHaveText(want);
	// one line each, the name giving way to an ellipsis rather than a second line
	const lines = await titles.evaluateAll((ts) => ts.map((t) => getComputedStyle(t).whiteSpace));
	expect(lines.every((w) => w === 'nowrap')).toBe(true);
});

test('the demo writes short names, and a day without one reads its first place and how many', { tag: '@demo' }, async ({ page }) => {
	await openTrip(page);
	const R = await dayRows(page);
	const titles = page.locator(R.row).locator(R.title);
	await expect(titles.nth(1)).toHaveText('Old town walk');
	await expect(titles.nth(4), 'Day 5 has no short name').toHaveText('Maokong Gondola +1 more');
});

test('a day with a fixed time, and only such a day, has the seal beside its date', async ({ page }) => {
	await openTrip(page);
	const fixed = await page.evaluate(() => DAYS.map((d) => d.schedule.some((it) => it.fixed)));
	const R = await dayRows(page);
	const seals = await page.locator(R.row).evaluateAll((rows, date) => rows.map((r) => r.querySelectorAll(`${date} .day-seal`).length), R.date);
	expect(seals).toEqual(fixed.map((f) => (f ? 1 : 0)));
	if (fixed.some(Boolean)) await expect(page.locator(R.row).locator('.day-seal').first()).toHaveAttribute('aria-label', /fixed time/);
});

test("a day's forecast shows on its row only inside the forecast", async ({ page }) => {
	await openTrip(page);
	const first = await page.evaluate(() => DAYS[0].date);
	// a forecast that covers the first day only, as the refresh writes once a trip comes inside the 16 days
	await page.addInitScript((d) => {
		// any spot the trip or the day names reads the same forecast
		const day = new Proxy({}, { get: () => ({ tmin: -6, tmax: -3, rain: 60, mm: 2, code: 73 }) });
		let fc = { checked: d, days: { [d]: day } };
		Object.defineProperty(window, 'FORECAST', {
			configurable: true,
			get: () => fc,
			set: (v) => {
				if (v && v.days && Object.keys(v.days).length) fc = v;
			},
		});
	}, first);
	await page.reload();
	const R = await dayRows(page);
	const wx = await page.locator(R.row).evaluateAll((rows) => rows.map((r) => r.querySelectorAll('.day-wx').length));
	expect(wx[0], 'the first day, inside the forecast').toBe(1);
	expect(
		wx.slice(1).every((n) => n === 0),
		'the others show nothing',
	).toBe(true);
	const first0 = page.locator(R.row).locator('.day-wx').first();
	await expect(first0).toHaveText('−3°', 'a real minus sign, not a hyphen');
	await expect(first0).toHaveAttribute('aria-label', /forecast: .+, high −3°/);
});

// audit batch 8: the list is "Each day" (a trip can run past a week); today is named where its weekday goes and ringed,
// the days gone by quieter; on a desktop the rail lists the days, so the list steps aside, and the rail names today
test('Today’s list of days: Each day, today named and ringed, the days gone by quieter; on a desktop the rail', async ({ page }) => {
	await openTrip(page);
	const t = await page.evaluate(() => ({ dates: DAYS.map((d) => d.date) }));
	// which day is today, as the page drew it (Today's list is in the page at every width)
	const todayId = await page.locator('#top .week > li.is-today a.wk').evaluateAll((as) => (as[0] ? as[0].getAttribute('href').slice(1) : null));
	const R = await dayRows(page);
	if (R.desk) {
		await expect(page.locator('#top ol.week'), 'Today’s list steps aside').toBeHidden();
		await expect(page.locator('#top .week-h')).toBeHidden();
		// the rail names today, on today's row only
		const flagged = await page.locator(R.row).evaluateAll((rows) => rows.filter((r) => r.querySelector('.flag')).map((r) => r.dataset.rail));
		expect(flagged, 'today, and only today, is named').toEqual(todayId ? [todayId] : []);
		if (todayId) await expect(page.locator(`#rail a.rl[data-rail="${todayId}"] .flag`)).toHaveText(/Today|今天/);
		return;
	}
	await expect(page.locator('#top .week-h')).toHaveText(/Each day|每天/);
	const today = page.locator('#top .week > li.is-today');
	const n = await today.count();
	expect(n, 'at most one today').toBeLessThanOrEqual(1);
	if (n) {
		await expect(today.locator('.wk-date small')).toHaveText(/Today|今天/);
		const ring = await today.locator('.wk').evaluate((e) => getComputedStyle(e).boxShadow);
		expect(ring, 'ringed').not.toBe('none');
		const i = await page.locator('#top .week > li').evaluateAll((ls) => ls.findIndex((l) => l.classList.contains('is-today')));
		const past = await page.locator('#top .week > li').evaluateAll((ls) => ls.map((l) => l.classList.contains('is-past')));
		expect(past, 'every day before today, and only those, is quieter').toEqual(t.dates.map((_, k) => k < i));
	}
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(page.locator('#top ol.week')).toBeHidden();
	await expect(page.locator('#rail')).toBeVisible();
});
