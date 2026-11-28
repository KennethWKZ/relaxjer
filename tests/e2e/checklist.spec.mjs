// The checklist, glance first (ADR-20261128-progressive-disclosure, amended 2026-11-28): each item one line (its tick,
// its words, the date it's due by); its note and link only on a tap on its words. Ticking is its own 44 px target and
// never opens the note; opening never ticks. Ticks keep their `<group>-<item>` keys, so every phone's ticks still match.
// Any trip: the tests read the trip's own lists and skip what they don't have.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { STORE_KEY } from '../support/store-key.mjs';
/* global CHECKLIST, ENTRY_CHECKS */

/** the trip's checklist items as the page keys them, and whether each has more than its words */
const items = (page) =>
	page.evaluate(() =>
		[ENTRY_CHECKS, ...CHECKLIST].flatMap((g) =>
			g.items.map((it) => ({ key: `${g.id}-${it.id}`, more: !!(it.sub || it.site || it.link), due: !!it.due })),
		),
	);
const box = (l) => l.evaluate((e) => ({ w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height }));

test('each item is one line: its tick, its words, its due date; the note waits behind a tap on the words', async ({ page }) => {
	await openTrip(page, '#checklist');
	const all = await items(page);
	const withMore = all.find((x) => x.more);
	test.skip(!withMore, 'no checklist item of this trip has a note or a link');
	// no note or link in sight until asked for
	const sec = page.locator('#checklist');
	await expect(sec.locator('details.ck-x[open]')).toHaveCount(0);
	await expect(sec.locator('.ck-more').first()).toBeHidden();
	for (const x of all.filter((y) => y.more)) {
		const row = sec.locator(`#ckx-${x.key}`);
		await expect(row, `${x.key} folds its note`).toHaveJSProperty('open', false);
		// one line: the summary no taller than a wrapped title needs (two lines at most)
		expect((await box(row.locator('summary'))).h, `${x.key} is a line`).toBeLessThan(90);
	}
	// a due date is a chip on the line, never a line of its own
	const due = all.find((x) => x.due);
	if (due) await expect(sec.locator(`[data-check="${due.key}"]`).locator('xpath=ancestor::li[1]').locator('.ck-due')).toBeVisible();
});

test('ticking never opens the note, opening never ticks, and the tick keeps its key', async ({ page }) => {
	await openTrip(page, '#checklist');
	const x = (await items(page)).find((y) => y.more);
	test.skip(!x, 'no checklist item of this trip has a note or a link');
	const input = page.locator(`[data-check="${x.key}"]`);
	const tick = page.locator(`label.ck-tick[for="ck-${x.key}"]`);
	const row = page.locator(`#ckx-${x.key}`);
	await tick.scrollIntoViewIfNeeded();
	// both targets at least 44 px
	const t = await box(tick);
	expect(t.w, 'the tick is 44 px wide').toBeGreaterThanOrEqual(44);
	expect(t.h, 'and 44 px tall').toBeGreaterThanOrEqual(44);
	expect((await box(row.locator('summary'))).h).toBeGreaterThanOrEqual(44);
	// the tick: checked, the note still shut
	await expect(input).not.toBeChecked();
	await tick.click();
	await expect(input).toBeChecked();
	await expect(row).toHaveJSProperty('open', false);
	// kept under the item's own key, as before
	const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(`${k}checks`) || '{}'), STORE_KEY);
	expect(stored[x.key], `ticks keyed ${x.key}`).toBe(true);
	// the words: the note opens, the tick stays as it was
	await row.locator('summary').click();
	await expect(row).toHaveJSProperty('open', true);
	await expect(row.locator('.ck-more')).toBeVisible();
	await expect(input).toBeChecked();
	// opened, the box stays on the item's own line, not halfway down its note
	const mid = (l) => l.evaluate((e) => ((r) => r.top + r.height / 2)(e.getBoundingClientRect()));
	const words = await row.locator('summary .check-text').evaluate((e) => ((r) => [r.top, r.bottom])(e.getBoundingClientRect()));
	const boxMid = await mid(tick.locator('.box'));
	expect(boxMid, 'the box sits beside the words').toBeGreaterThanOrEqual(words[0] - 4);
	expect(boxMid, 'the box sits beside the words').toBeLessThanOrEqual(words[1] + 4);
	await row.locator('summary').click();
	await expect(row).toHaveJSProperty('open', false);
	await expect(input).toBeChecked();
	// the progress line counts it
	await expect(page.locator('#prog-text')).toContainText('1 /');
	// a reload keeps the tick
	await page.reload();
	await expect(page.locator(`[data-check="${x.key}"]`)).toBeChecked();
});

test('an item with nothing more is one label: a tap on its words ticks it', async ({ page }) => {
	await openTrip(page, '#checklist');
	const x = (await items(page)).find((y) => !y.more);
	test.skip(!x, 'every checklist item of this trip has a note');
	const label = page.locator(`label.check[for="ck-${x.key}"]`);
	await label.scrollIntoViewIfNeeded();
	expect((await box(label)).h).toBeGreaterThanOrEqual(44);
	await label.locator('.check-text').click();
	await expect(page.locator(`[data-check="${x.key}"]`)).toBeChecked();
});
