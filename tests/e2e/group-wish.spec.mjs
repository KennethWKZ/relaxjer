// The group's own wishlist (ADR-20261128-group-wishlist): "大家加的 / Added by the group" at the top of the wishlist.
// A place goes on it from the same ＋ as a stop (the add sheet's Add to wishlist, keeping where it is and its hours) or
// by typing its name (its name alone: Map searches for it). A row opens its card in the place sheet; Add to plan turns
// it into a stop through the add sheet; Remove has an Undo. Without group sync it stays on this phone. Any trip with a
// wishlist view; the two-phone side is in sync.spec.mjs.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { fillAll, show } from '../support/page.mjs';
/* global EXTRA */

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
	await sheet(page).locator('[data-gwish-save]').click();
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
