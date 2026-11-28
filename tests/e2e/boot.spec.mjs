// The page renders every section from trip data alone, offline, without errors, and keeps closed lists unbuilt.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { fillAll, show } from '../support/page.mjs';

const TABS = ['map', 'airport', 'entry', 'optional', 'wish', 'eat', 'budget', 'weather', 'checklist', 'rules'];
// the wishlist is optional trip data: a trip without one has no section and no way to it
const tabsOf = (page) =>
	page.evaluate((tabs) => tabs.filter((t) => t !== 'wish' || (window.WISH || []).some((w) => w && w.branches && w.branches.length)), TABS);
// every day of the trip gets a section and a row in the week
const daySections = (page) =>
	page.evaluate(() => {
		/* global DAYS */
		return DAYS.map((d) => d.id);
	});

test('renders every section with no outside network', async ({ page, blocked }) => {
	await openTrip(page);
	const days = await daySections(page);
	expect(days.length, 'the trip has days').toBeGreaterThan(0);
	for (const id of [...days, ...(await tabsOf(page))]) await expect(page.locator(`#${id}[data-sec]`), `section #${id}`).toBeAttached();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	// the guard aborted every outside request and the page still rendered; list what it tried, for the report
	test.info().annotations.push({ type: 'blocked hosts', description: [...new Set(blocked)].sort().join(', ') || 'none' });
});

// the week rail lists every view (a desktop shows it; the bottom bar's Days and More reach the same views)
test('each view in the week points at a section that exists', async ({ page }) => {
	await openTrip(page);
	const targets = await page.locator('#rail .rl[href^="#"]').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)));
	expect(targets.length).toBeGreaterThanOrEqual((await tabsOf(page)).length + (await daySections(page)).length);
	for (const id of targets) await expect(page.locator(`[id="${id}"]`), `the week's #${id}`).toBeAttached();
});

test('closed lists are not built until opened', async ({ page }) => {
	await openTrip(page);
	const nodes = await page.evaluate(() => document.getElementsByTagName('*').length);
	expect(nodes, 'DOM size at first paint').toBeLessThan(9000);
	await expect(page.locator('.wishcard')).toHaveCount(0);
	test.skip((await page.locator('#wish details.wl-g').count()) === 0, 'this trip has no wishlist');
	// a day's places are one line each, built when the day's fold first opens; a card only in the sheet a row opens
	const group = page.locator('#wish details.wl-g').first();
	await expect(group.locator('.wl-row'), 'no rows before it opens').toHaveCount(0);
	await (await show(page, group.locator('summary'))).click();
	await expect(group, 'the list opened').toHaveAttribute('open', '');
	await expect(group.locator('.wl-row').first(), 'and was built on open').toBeAttached();
	await expect(page.locator('#app .wishcard'), 'rows, not cards').toHaveCount(0);
});

test('a closed wishlist place is flagged in the wishlist and left out of day suggestions @demo', async ({ page }) => {
	await openTrip(page);
	// it fits Day 2, next to an open place that also fits Day 2 (the day's suggestions sheet, built on first open)
	await fillAll(page);
	await expect(page.locator('#d2')).toContainText('Demo Soup Dumplings');
	await expect(page.locator('#d2')).not.toContainText('Demo Closed Shop');
	await show(page, '#wish details.wl-g summary');
	for (const g of await page.locator('#wish details.wl-g summary').all()) await g.click();
	// flagged on its row, and its card (in the sheet the row opens) says why
	const row = page.locator('#wish .wl-row', { hasText: 'Demo Closed Shop' });
	await expect(row.locator('.fr-x')).toHaveText('Closed?');
	await row.click();
	await expect(page.locator('#placeSheet .wishcard .warn')).toContainText('Reported closed');
});
