// More (a phone's) and the Sections sheet (a desktop's) list everything the trip has, glance first
// (ADR-20261124-bottom-app-bar, amended 2026-11-28): near me as kind tiles that act, Today's bookings and info as the
// same tiles in the same order with tonight's hotel among them, the rest of the plan as rows, nothing twice; each entry
// only when the trip has it, each going where Today's goes. Any trip; the Taipei demo has every kind.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { hasBar } from '../support/page.mjs';
/* global TAX, INSURANCE, SHOPLISTS, FACTS, BACKUPS */

async function openMore(page) {
	await openTrip(page);
	if (await hasBar(page)) await page.locator('#moreBtn').click();
	else await page.locator('#tocBtn').click();
	const toc = page.locator('#toc');
	await expect(toc).toBeVisible();
	return toc;
}
const has = (page) =>
	page.evaluate(() => ({
		tax: typeof TAX !== 'undefined' && !!TAX,
		ins: typeof INSURANCE !== 'undefined' && !!INSURANCE && INSURANCE.policies.length > 0,
		refill: !!(window.REFILL && window.REFILL.spots && window.REFILL.spots.length),
		drink: (window.DRINKS || []).some((x) => x.cat !== 'rest'),
		rest: (window.DRINKS || []).some((x) => x.cat === 'rest'),
		shops: typeof SHOPLISTS !== 'undefined' ? SHOPLISTS.filter((l) => l.shops.length).length : 0,
		facts: typeof FACTS !== 'undefined' && FACTS.some((f) => !f.place),
		backups: typeof BACKUPS !== 'undefined' && BACKUPS.length > 0,
	}));

test('near me: a tile for each kind the trip has, each saying it uses the location; they fit the sheet', async ({ page }) => {
	const toc = await openMore(page);
	const h = await has(page);
	const want = ['', 'wc', ...(h.refill ? ['refill'] : []), ...(h.drink ? ['drink'] : []), ...(h.rest ? ['rest'] : [])];
	const tiles = toc.locator('.toc-near-row [data-near]');
	expect(await tiles.evaluateAll((ts) => ts.map((t) => t.dataset.near))).toEqual(want);
	for (const t of await tiles.all()) await expect(t).toHaveAttribute('aria-label', /uses my location/);
	// one row of tiles, none cut or wider than the sheet, 44 px or more each, in this language and the other
	for (const l of ['en', 'zh']) {
		if (l === 'zh') {
			await page.keyboard.press('Escape');
			await page.locator('#langBtn').click();
			await ((await hasBar(page)) ? page.locator('#moreBtn') : page.locator('#tocBtn')).click();
		}
		// the row and its tiles measured in one go once the sheet stops sliding in: read apart, a still-moving sheet put the
		// row a few pixels from the tiles (WebKit at 1280)
		const { row, boxes } = await toc.locator('.toc-near-row').evaluate(async (el) => {
			const sheet = el.closest('dialog') || document;
			await Promise.all(sheet.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {})));
			const rr = el.getBoundingClientRect();
			return {
				row: { x: rr.left, width: rr.width },
				boxes: [...el.querySelectorAll('[data-near]')].map((t) => {
					const r = t.getBoundingClientRect();
					const w = t.querySelector('.tile-l');
					return { l: r.left, r: r.right, h: r.height, w: r.width, words: w.scrollWidth <= w.clientWidth + 1 };
				}),
			};
		});
		for (const b of boxes) {
			expect(b.l, `${l}: inside the sheet`).toBeGreaterThanOrEqual(row.x - 1);
			expect(b.r, `${l}: inside the sheet`).toBeLessThanOrEqual(row.x + row.width + 1);
			expect(b.h, `${l}: tall enough to tap`).toBeGreaterThanOrEqual(44);
			expect(b.words, `${l}: its word whole`).toBe(true);
		}
	}
});

test('a near-me tile opens near me on its kind (refill here)', async ({ page }) => {
	const toc = await openMore(page);
	test.skip(!(await has(page)).refill, 'no water refill on this trip');
	await toc.locator('[data-near="refill"]').click();
	await expect(toc).toBeHidden();
	await expect(page.locator('#near')).toBeVisible();
	// its kind's tile lit, in sight among the kinds (audit batch 7: no sideways row of tabs)
	const tile = page.locator('#near [data-near-kind="refill"]');
	await expect(tile).toHaveAttribute('aria-pressed', 'true');
	await expect(tile).toBeInViewport();
});

test("bookings and info: Today's tiles in Today's order, the hotel among them; none twice as a row", async ({ page }) => {
	const toc = await openMore(page);
	// Today's own tiles, each by where it goes (a view, or the sheet Today opens)
	const today = await page.locator('#top .parts.tiles > .tile').evaluateAll((ts) => ts.map((t) => t.getAttribute('href') || `#${t.dataset.part}`));
	const here = await toc.locator('.toc-tiles > .tile').evaluateAll((ts) => ts.map((t) => t.getAttribute('href')));
	expect(
		here.filter((h) => h !== '#hotel-card'),
		'the same tiles, in the same order',
	).toEqual(today);
	expect(here, 'tonight’s hotel').toContain('#hotel-card');
	const h = await has(page);
	expect(here.includes('#top-p-tax')).toBe(h.tax);
	expect(here.includes('#top-p-ins')).toBe(h.ins);
	// a part that's a tile isn't a row too
	const rows = await toc.locator('a.rl[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
	for (const t of here) expect(rows, `${t} once`).not.toContain(t);
});

test('the Tax refund and Insurance tiles open the very sheets Today opens; Back returns', async ({ page }) => {
	const h = await (async () => {
		await openTrip(page);
		return has(page);
	})();
	test.skip(!h.tax && !h.ins, 'no tax refund or insurance on this trip');
	for (const [k, on] of [
		['tax', h.tax],
		['ins', h.ins],
	]) {
		if (!on) continue;
		const toc = await openMore(page);
		await toc.locator(`.toc-tiles a[href="#top-p-${k}"]`).click();
		await expect(page.locator(`#top-p-${k}`)).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute('data-showing', 'top');
		await page.goBack();
		await expect(page.locator(`#top-p-${k}`)).toBeHidden();
	}
});

test('the rest of the plan: cash and cards, the trip facts, the backups and the shop lists each go where they live', async ({ page }) => {
	const toc = await openMore(page);
	const h = await has(page);
	await toc.locator('a.rl[href="#budget-p-cash"]').click();
	await expect(page.locator('#budget-p-cash')).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('data-showing', 'budget');
	if (h.facts) {
		await page.goBack();
		const t2 = await openMore(page);
		await t2.locator('a.rl[href="#fold-facts"]').click();
		await expect(page.locator('#fold-facts')).toHaveJSProperty('open', true);
		await expect(page.locator('html')).toHaveAttribute('data-showing', 'top');
	}
	// Today's backup ideas too (re-audit M8)
	if (h.backups) {
		await page.goBack();
		const t4 = await openMore(page);
		await t4.locator('a.rl[href="#fold-backups"]').click();
		await expect(page.locator('#fold-backups')).toHaveJSProperty('open', true);
		await expect(page.locator('html')).toHaveAttribute('data-showing', 'top');
	}
	if (h.shops > 1) {
		const t3 = await openMore(page);
		await t3.locator('[data-toc-shops]').click();
		const sheet = page.locator('#placeSheet');
		await expect(sheet).toBeVisible();
		await expect(sheet.locator('a.rl')).toHaveCount(h.shops);
		const first = await sheet.locator('a.rl').first().getAttribute('href');
		await sheet.locator('a.rl').first().click();
		await expect(page.locator('html')).toHaveAttribute('data-showing', 'optional');
		await expect(page.locator(first)).toBeInViewport();
	}
});
