// The group's own wishlist (ADR-20261128-group-wishlist): "大家加的 / Added by the group" at the top of the wishlist.
// A place goes on it from the same ＋ as a stop (the add sheet's Add to wishlist, keeping where it is and its hours) or
// by typing its name (its name alone: Map searches for it). A row opens its card in the place sheet; Add to plan turns
// it into a stop through the add sheet; Remove has an Undo. Without group sync it stays on this phone. Any trip with a
// wishlist view; the two-phone side is in sync.spec.mjs.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { fillAll, goToView, setStored, show } from '../support/page.mjs';
import { stubGoogle } from '../support/google-stub.mjs';
/* global EXTRA, DAYS */

const sheet = (page) => page.locator('#placeSheet');
const ours = (page) => page.locator('#wish details.wl-ours');
// the group's fold opened (a reload reopens a fold that was open, so it may be already)
const openOurs = async (page) => {
	const f = ours(page);
	await show(page, f.locator('> summary'));
	if (!(await f.evaluate((d) => d.open))) await f.locator('> summary').click();
	await expect(f).toHaveJSProperty('open', true);
};

test('a place typed by name joins Added by the group: one line, its card searches the map by name, Remove has an Undo', async ({ page }) => {
	await openTrip(page, '#wish');
	test.skip(!(await page.locator('#wish [data-gwish-new]').count()), 'this trip has no wishlist view');
	await expect(ours(page), 'nothing added yet').toHaveCount(0);
	await page.locator('#wish [data-gwish-new]').click();
	await sheet(page).locator('[data-gwish-name]').fill('Demo Typed Place');
	// the keyboard's Done adds it, as the Add button does (step 2 re-audit M2)
	await sheet(page).locator('[data-gwish-name]').press('Enter');
	await expect(page.locator('#toast')).toContainText('Added Demo Typed Place to the wishlist');
	// first in the wishlist's card, its count, shut until asked for, the place one line inside
	await expect(page.locator('#wish .wl-groups > details').first()).toHaveClass(/wl-ours/);
	await expect(ours(page).locator('> summary .fold-n')).toHaveText('1');
	await openOurs(page);
	const row = ours(page).locator('.wl-row', { hasText: 'Demo Typed Place' });
	await expect(row).toBeVisible();
	expect((await row.boundingBox()).height, 'one line').toBeLessThan(64);
	// its card: a map search by its name, and Add to plan through the add sheet's search
	await row.click();
	const card = sheet(page).locator('article.gwish');
	await expect(card.locator('.hang-name')).toHaveText('Demo Typed Place');
	// no name without group sync: what happened and when, with no empty "by whom" (Kenneth, 2026-11-28)
	await expect(card.locator('.hang-meta')).toHaveText('Added to the wishlist · just now');
	await expect(card.locator('a[href*="google.com/maps/search"]')).toHaveAttribute('href', /query=Demo%20Typed%20Place/);
	await card.locator('[data-gwish-find]').click();
	await expect(sheet(page).locator('[data-addq]')).toHaveValue('Demo Typed Place');
	await sheet(page).locator('[data-close]').first().click();
	// kept on this phone across a reload
	await page.reload();
	await expect(ours(page).locator('> summary .fold-n')).toHaveText('1');
	// Remove, then Undo puts it back
	await openOurs(page);
	await ours(page).locator('.wl-row').first().click();
	await sheet(page).locator('[data-gwish-del]').click();
	await expect(ours(page), 'gone from the wishlist').toHaveCount(0);
	await page.locator('#toast [data-toast-act]').click();
	await expect(ours(page).locator('> summary .fold-n'), 'back with Undo').toHaveText('1');
});

// step 2 re-audit H1: the id and the time were read from the clock twice, so a tick between the reads gave the record an
// id it didn't carry; it didn't fit, a null went into the list and the page threw. A clock that moves on at every read
test('with a clock that ticks between reads, a typed place and one from a ＋ each go in once, newest first', async ({ page }) => {
	await page.addInitScript(() => {
		const real = Date.now.bind(Date);
		let k = 0;
		Date.now = () => real() + ++k;
	});
	await openTrip(page, '#eat');
	const row = page.locator('#eat a.food-row').first();
	test.skip(!(await row.count()), 'no food rows in the food view');
	await (await show(page, row)).click();
	await sheet(page).locator('[data-add]').first().click();
	await sheet(page).locator('[data-gwish-add]').click();
	await expect(page.locator('#toast')).toContainText('to the wishlist');
	await page.evaluate(() => (location.hash = '#wish'));
	await page.locator('#wish [data-gwish-new]').click();
	await sheet(page).locator('[data-gwish-name]').fill('Demo Ticking Place');
	await sheet(page).locator('[data-gwish-save]').click();
	await expect(page.locator('#toast')).toContainText('Added Demo Ticking Place to the wishlist');
	const kept = await page.evaluate(() => {
		const k = Object.keys(localStorage).find((x) => x.endsWith('gwish'));
		return JSON.parse(localStorage.getItem(k));
	});
	expect(kept, 'two places, no hole').toHaveLength(2);
	expect(kept.every((w) => w && w.id && w.name)).toBe(true);
	await openOurs(page);
	await expect(ours(page).locator('.wl-row').first(), 'the newest first').toContainText('Demo Ticking Place');
});

test('from a ＋: Add to wishlist keeps where the place is and its hours, gives it a pin, and is offered once', async ({ page }) => {
	await openTrip(page, '#eat');
	const food = await page.evaluate(() => (EXTRA.food || []).find((f) => f.lat != null && (f.hours_en || f.hours_zh)) || null);
	test.skip(!food, 'no food place with a location and hours on this trip');
	const row = page.locator('#eat a.food-row').first();
	test.skip(!(await row.count()), 'no food rows in the food view');
	// the map's list of places, before: how many pins carry this name
	const name = (await row.locator('.fr-name').textContent()).trim();
	const pins = async () => {
		await fillAll(page);
		return page.locator('#maplist .pinbtn', { hasText: name }).count();
	};
	const before = await pins();
	await (await show(page, row)).click();
	await sheet(page).locator('[data-add]').first().click();
	const add = sheet(page).locator('[data-gwish-add]');
	await expect(add).toHaveText('Add to wishlist');
	await add.click();
	await expect(page.locator('#toast')).toContainText('to the wishlist');
	// on the group's list, with what the page knew of it
	await openOurs(page);
	await ours(page).locator('.wl-row').first().click();
	const card = sheet(page).locator('article.gwish');
	await expect(card.locator('a[href*="/dir/"], a[href*="directions"]').first(), 'directions: it has a place').toBeAttached();
	await expect(card.locator('[data-add]'), 'Add to plan takes it straight to the add sheet').toHaveCount(1);
	const kept = await page.evaluate(() => {
		const k = Object.keys(localStorage).find((x) => x.endsWith('gwish'));
		return JSON.parse(localStorage.getItem(k))[0];
	});
	expect(kept.lat, 'where it is').toEqual(expect.any(Number));
	expect(kept.hours, 'its hours').toBeTruthy();
	// a pin of its own: one more on the map's list of places
	await sheet(page).locator('[data-close]').first().click();
	expect(await pins(), 'a pin on the map').toBe(before + 1);
	// the same place again: the add sheet says it's on the wishlist instead of offering it twice
	await (await show(page, page.locator('#eat a.food-row').first())).click();
	await sheet(page).locator('[data-add]').first().click();
	await expect(sheet(page).locator('[data-gwish-add]')).toHaveCount(0);
	await expect(sheet(page).locator('.gwish-on')).toHaveText('On the wishlist');
});

test('a Google result added from a ＋ keeps its hours: the day’s hours or closed that day, and the week on its card', async ({ page }) => {
	await page.addInitScript(stubGoogle);
	// the add sheet offers Google's search only with the planner's key; the stand-in library is already in the page, so a
	// made-up key loads nothing (the network guard refuses Google's hosts anyway)
	await page.addInitScript(() => Object.defineProperty(window, 'GMAPS', { get: () => ({ key: 'stand-in' }), set: () => {} }));
	await openTrip(page);
	const day = await page.evaluate(() => {
		const d = DAYS.find((x) => document.querySelector(`[data-add-open="${x.id}"]`));
		return d && { id: d.id, sunday: new Date(`${d.date}T12:00:00Z`).getUTCDay() === 0 };
	});
	test.skip(!day, 'no day takes an added stop');
	await goToView(page, day.id);
	await (await show(page, `[data-add-open="${day.id}"]`)).click();
	await sheet(page).locator('[data-addq]').fill('Stand-in noodles');
	await sheet(page).locator('[data-add-g]').click();
	await sheet(page).locator('[data-add-res] li', { hasText: 'Stand-in Noodle Bar' }).locator('[data-add]').click();
	// the search asked Google for the hours, and the add sheet says the day's
	const calls = await page.evaluate(() => window.__gCalls);
	expect(calls.search.at(-1).fields).toContain('regularOpeningHours');
	// the add sheet's look at Google's details: its rating, which the wishlist keeps too
	await expect(sheet(page).locator('.gstars')).toContainText('4.6');
	const hours = sheet(page).locator('[data-add-hours]');
	if (day.sunday) await expect(hours).toContainText(/closed|休息/);
	else await expect(hours).toContainText('10:00–18:00');
	// kept on the wishlist with Google's seven lines and the week they say (Monday first: Sunday closed)
	await sheet(page).locator('[data-gwish-add]').click();
	await expect(page.locator('#toast')).toContainText('to the wishlist');
	const kept = await page.evaluate(() => {
		const k = Object.keys(localStorage).find((x) => x.endsWith('gwish'));
		return JSON.parse(localStorage.getItem(k))[0];
	});
	expect(kept.hours.split('\n')).toHaveLength(7);
	expect(kept.week).toEqual(['10:00–18:00', '10:00–18:00', '10:00–18:00', '10:00–18:00', '10:00–18:00', '10:00–18:00', 'closed']);
	expect([kept.rating, kept.reviews, kept.rsrc], 'the rating the add sheet showed').toEqual([4.6, 1234, 'Google Maps']);
	// its card: the whole week behind a fold
	await goToView(page, 'wish');
	await openOurs(page);
	await ours(page).locator('.wl-row', { hasText: 'Stand-in Noodle Bar' }).click();
	const card = sheet(page).locator('article.gwish');
	await expect(card.locator('.ghours li')).toHaveCount(7);
	await expect(card.locator('.ghours li').last()).toHaveText('Sun: Closed');
	await expect(card.locator('.rating')).toContainText('4.6');
	await expect(card.locator('.rating')).toContainText('1,234 reviews');
});

// outside the trip's dates a place that keeps the same hours every day says so in one line, its week still behind a fold
// (Kenneth, 2026-11-28: a lone fold read as no hours)
test('outside the trip, a group place open the same hours every day says Daily in one line, the week in its fold', async ({ page }) => {
	await openTrip(page, '#wish');
	const before = await page.evaluate(() => new Date(Date.parse(`${DAYS[0].date}T12:00:00Z`) - 30 * 864e5).toISOString().slice(0, 10));
	const lines = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d) => `${d}: 8:45 AM – 5:10 PM`);
	const place = {
		id: 'gw-daily',
		name: 'Demo Daily Place',
		q: 'Demo Daily Place',
		lat: 25.04,
		lng: 121.5,
		hours: lines.join('\n'),
		week: Array(7).fill('8:45–17:10'),
		at: 1,
	};
	await setStored(page, { now: `${before} 10:00`, gwish: [place] });
	await openOurs(page);
	await ours(page).locator('.wl-row', { hasText: 'Demo Daily Place' }).click();
	const card = sheet(page).locator('article.gwish');
	await expect(card).toContainText('Daily 8:45–17:10');
	await expect(card.locator('.ghours li')).toHaveCount(7);
});
