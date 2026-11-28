// Dates and names on the page come from the trip file, not the engine. The legacy engine hard-coded the first trip's
// (these started as test.fail() debt markers and pass since roadmap step 3). New engine debt goes here the same way:
// a test.fail(true, reason) that states the behaviour we want.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { fillAll, setStored, show } from '../support/page.mjs';

/* global DAYS, FLIGHTS, PLACES, TRIP, SHOPLISTS, SNOW -- the trip data, read inside the page */

// tagged @demo: the expected dates are the demo trip's
test.describe('trip settings', { tag: '@demo' }, () => {
	test('the header dates come from the trip', async ({ page }) => {
		await openTrip(page);
		await expect(page.locator('#brand-dates')).toHaveText('13–19 Mar');
	});

	test("the after-midnight flight shows the trip's own date", async ({ page }) => {
		await openTrip(page);
		await expect(page.locator('#d6 .stop', { hasText: 'Flight departs' }).locator('.stop-t')).toContainText('19 Mar');
	});

	test("the going-home heading uses the trip's own date", async ({ page }) => {
		await openTrip(page);
		// the airport view's summary button for going home (and its sheet's head) carry the heading
		await expect(page.locator('#airport .part', { hasText: 'Going home' })).toContainText('18 Mar');
	});
});

// any trip, any length: the day roles come from the data (Plan.dayRoles), not from ids d1…d7
test('the airport evening sits on the day the group leaves, with the take-off date', async ({ page }) => {
	await openTrip(page);
	const r = await page.evaluate(() => {
		const early = +FLIGHTS.ret.dep.slice(0, 2) < 12;
		const eve = early ? new Date(Date.parse(FLIGHTS.ret.date) - 864e5).toISOString().slice(0, 10) : FLIGHTS.ret.date;
		const leave = (DAYS.find((d) => d.date === eve) || DAYS.at(-1)).id;
		const flight = early ? (DAYS.find((d) => d.date === FLIGHTS.ret.date && d.id !== leave) || {}).id : null;
		return { leave, flight, day: +FLIGHTS.ret.date.slice(8), early };
	});
	// a tile on that day (audit batch 12): its sheet holds the times worked back from the flight
	const tile = page.locator(`#${r.leave} .part.tile[data-part="${r.leave}-p-leave"]`);
	await expect(tile, `the airport evening is on ${r.leave}`).toHaveCount(1);
	await expect(page.locator('.part.tile[data-part$="-p-leave"]'), 'and only there').toHaveCount(1);
	await (await show(page, tile)).click();
	const budget = page.locator(`#${r.leave}-p-leave #leave-budget`);
	await expect(budget).toBeVisible();
	if (r.early) await expect(budget.locator('.leave-line li').last()).toContainText(`(${r.day}`); // "Take-off (19th)"
	if (r.flight) await expect(page.locator(`#${r.flight} .add-stop`), 'no stops to add on the flight-only day').toHaveCount(0);
	await expect(page.locator(`#${r.leave} .add-stop`), 'the airport evening can take added stops').toHaveCount(1);
});

test("the shop list shows the free-time day's own opening hours", async ({ page }) => {
	await openTrip(page);
	const dow = await page.evaluate(() => {
		const early = +FLIGHTS.ret.dep.slice(0, 2) < 12;
		const eve = early ? new Date(Date.parse(FLIGHTS.ret.date) - 864e5).toISOString().slice(0, 10) : FLIGHTS.ret.date;
		return (DAYS.find((d) => d.freeFrom) || DAYS.find((d) => d.date === eve) || DAYS.at(-1)).dow[1];
	});
	const rows = page.locator('#free-shops .idea-m');
	test.skip((await rows.count()) === 0, 'this trip lists no shops');
	for (const t of await rows.allTextContents())
		if (/\d{1,2}:\d{2}|24 h|closed/.test(t)) expect(t, 'hours are for the free-time day').toContain(` ${dow} `);
});

test("before the trip, Today's hotel card is the first night's", async ({ page }) => {
	await openTrip(page);
	// the day before this trip starts, whatever trip it is
	const start = await page.evaluate(() => TRIP.start);
	await setStored(page, { now: `${new Date(Date.parse(start) - 864e5).toISOString().slice(0, 10)} 09:00` });
	const name = await page.evaluate(() => {
		return PLACES[DAYS[0].hotel || TRIP.hotel || 'hotel'].name[1];
	});
	// the countdown is one line now (ADR-20261128-progressive-disclosure); the hotel has its own card under it
	await expect(page.locator('#top #hotel-card .hc-name')).toHaveText(name);
});

test('every shop list gets its own section and free-time ideas group', async ({ page }) => {
	await openTrip(page);
	const lists = await page.evaluate(() => {
		const all = typeof SHOPLISTS !== 'undefined' ? SHOPLISTS : typeof SNOW !== 'undefined' ? [{ id: 'snow', ...SNOW }] : [];
		return all.map((l) => ({ id: l.id, h: (l.h || ['', 'Shops'])[1], group: (l.group || ['', 'Shops'])[1], n: (l.shops || []).length }));
	});
	await fillAll(page); // a free day's ideas sit in a sheet, built on first open
	for (const l of lists) {
		// a list with shops is its own fold in Optional, headed by its name (audit batch 2)
		if (l.n) await expect(page.locator(`#optional details[id="${l.id}"] > summary h3`), `list ${l.id} heading`).toHaveText(l.h);
		if (l.n) await expect(page.locator('#free-ideas summary', { hasText: l.group }), `list ${l.id} in the ideas`).toHaveCount(1);
	}
});
