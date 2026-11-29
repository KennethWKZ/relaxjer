// Lists as one line a thing (audit batch 2; ADR-20261128-progressive-disclosure, amended): Optional's plans are a fold
// of one-line rows, each shop list is a fold of its own with its "before going in" ticks inside it, and the wishlist is
// Days' folds, a day's places one line each. A row opens its card in the place sheet over the page. Any trip: the tests
// read the trip's own lists and skip what it doesn't have.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { show } from '../support/page.mjs';
/* global OPTIONAL, SHOPLISTS, WISH, DAYS, TRIP */

const sheet = (page) => page.locator('#placeSheet');
const tall = (l) => l.evaluate((e) => e.getBoundingClientRect().height);

test("Optional's plans: a fold of one-line rows, each person's share on the row, the card in the sheet with its cost once", async ({ page }) => {
	await openTrip(page, '#optional');
	const plans = await page.evaluate(() => OPTIONAL.map((o) => ({ id: o.id, cost: o.cost ? o.cost[1] : '' })));
	test.skip(!plans.length, 'the trip has no optional plan');
	const fold = page.locator('#fold-opt-plans');
	await expect(fold, 'shut until asked for').not.toHaveAttribute('open', '');
	await expect(fold.locator('> summary .fold-n')).toHaveText(String(plans.length));
	await (await show(page, fold.locator('> summary'))).click();
	const rows = fold.locator('a.ln-row');
	await expect(rows).toHaveCount(plans.length);
	for (const r of await rows.all()) expect(await tall(r), 'one line').toBeLessThan(64);
	// a group figure ("NT$3,000 for 5") reads as each person's share on the row
	const pax = await page.evaluate(() => TRIP.pax);
	const grouped = plans.find((p) => new RegExp(` for ${pax}\\b`).test(p.cost));
	if (grouped) await expect(fold.locator(`a.ln-row[href="#${grouped.id}"] .ln-v`)).toContainText(/each/);
	// the card opens over the page, its cost said once
	const p = grouped || plans[0];
	await fold.locator(`a.ln-row[href="#${p.id}"]`).click();
	await expect(sheet(page)).toBeVisible();
	const text = await sheet(page).locator('article.hang').innerText();
	const amount = (p.cost.match(/[\d,]{3,}/) || [])[0];
	if (amount) expect(text.split(amount).length - 1, `${amount} once in the card`).toBe(1);
	await expect(page.locator('html'), 'the reader stays on Optional').toHaveAttribute('data-showing', 'optional');
});

test('each shop list is its own fold: its shops one line each, its ticks inside, a shop’s card in the sheet', async ({ page }) => {
	await openTrip(page, '#optional');
	const lists = await page.evaluate(() =>
		(typeof SHOPLISTS !== 'undefined' ? SHOPLISTS : [])
			.filter((l) => (l.shops || []).length)
			.map((l) => ({ id: l.id, n: l.shops.length, checks: (l.checks || []).length })),
	);
	test.skip(!lists.length, 'the trip has no shop list');
	for (const l of lists) {
		const fold = page.locator(`#optional details.fold[id="${l.id}"]`);
		await expect(fold, `${l.id} shut`).not.toHaveAttribute('open', '');
		await expect(fold.locator('> summary .fold-n')).toHaveText(String(l.n));
		await expect(fold.locator('a.ln-row')).toHaveCount(l.n);
		await expect(fold.locator('[data-check]'), `${l.id}'s ticks live in its fold`).toHaveCount(l.checks);
	}
	const fold = page.locator(`#optional details.fold[id="${lists[0].id}"]`);
	await (await show(page, fold.locator('> summary'))).click();
	const row = fold.locator('a.ln-row').first();
	expect(await tall(row), 'one line').toBeLessThan(64);
	const name = (await row.locator('.fr-name').textContent()).trim();
	await row.click();
	await expect(sheet(page).locator('.hang-name')).toHaveText(name);
	// the sheet leads back to the row, in its fold
	await sheet(page).locator('.psheet-go').click();
	await expect(row).toBeInViewport();
});

test('the wishlist: a day’s places under its Days row, one line each, a card in the sheet', async ({ page }) => {
	await openTrip(page, '#wish');
	const n = await page.evaluate(() => WISH.length);
	test.skip(!n, 'the trip has no wishlist');
	const groups = page.locator('#wish details.wl-g');
	expect(await groups.count()).toBeGreaterThan(0);
	await expect(page.locator('#wish details.wl-g[open]'), 'every day shut').toHaveCount(0);
	// a day's group reads as its row in Days: its mark, its date and number, its short name
	const day = await page.evaluate(() => {
		const g = document.querySelector('#wish details.wl-g[data-wl^="d"]');
		const d = g && DAYS.find((x) => x.id === g.dataset.wl);
		return d ? { id: d.id, n: d.n } : null;
	});
	if (day) {
		const head = page.locator(`#wish details.wl-g[data-wl="${day.id}"] > summary`);
		await expect(head.locator('b')).toContainText(`Day ${day.n}`);
		// the same short name the week on Today gives the day
		const short = await page.evaluate((id) => document.querySelector(`#top .wk[href="#${id}"] .wk-title`)?.textContent || '', day.id);
		if (short) await expect(head.locator('small')).toHaveText(short);
	}
	// every place a line, the counts adding up to the list
	let total = 0;
	for (const g of await groups.all()) {
		await g.locator('> summary').scrollIntoViewIfNeeded();
		await g.locator('> summary').click();
		const k = +(await g.locator('> summary .fold-n').textContent());
		await expect(g.locator('.wl-row')).toHaveCount(k);
		total += k;
	}
	expect(total, 'every place once').toBe(n);
	const row = page.locator('#wish .wl-row').first();
	expect(await tall(row), 'one line').toBeLessThan(64);
	await row.click();
	await expect(sheet(page).locator('.wishcard')).toBeVisible();
	await expect(page.locator('#app .wishcard'), 'cards only in the sheet').toHaveCount(0);
});
