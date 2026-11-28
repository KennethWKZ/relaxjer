// Search can be cleared (2026-11-28): a ✕ in the field while it holds words empties it, and the count, the results and
// every highlight go, the field keeping the focus; Done (and Escape) closes the row and leaves no highlight on the page,
// the words kept for the next search. Any trip: the word is the trip's own "Day".
import { test, expect, openTrip } from '../support/fixtures.mjs';

const hits = (page) => page.evaluate(() => (window.CSS && CSS.highlights ? CSS.highlights.has('tp-hit') : null));

test('the ✕ clears the words, the count and the highlights, and keeps the field; Done leaves the page plain', async ({ page }) => {
	await openTrip(page);
	await page.locator('#searchBtn').click();
	const q = page.locator('#q');
	const x = page.locator('#searchClear');
	await expect(x, 'nothing to clear yet').toBeHidden();
	await q.fill('Day');
	await expect(page.locator('#search-count')).not.toHaveText('');
	await expect(x).toBeVisible();
	await expect(x).toHaveAttribute('aria-label', 'Clear');
	const b = await x.boundingBox();
	expect(b.width, 'a 44 px target').toBeGreaterThanOrEqual(44);
	expect(b.height).toBeGreaterThanOrEqual(44);
	const can = (await hits(page)) !== null;
	if (can) await expect.poll(() => hits(page)).toBe(true);
	await x.click();
	await expect(q).toHaveValue('');
	await expect(q).toBeFocused();
	await expect(page.locator('#search-count')).toHaveText('');
	await expect(x).toBeHidden();
	if (can) expect(await hits(page), 'no highlight left').toBe(false);
	// a new search, then Done: the row closes and the page is plain again
	await q.fill('Day');
	if (can) await expect.poll(() => hits(page)).toBe(true);
	await page.locator('#searchClose').click();
	await expect(page.locator('#search-row')).toBeHidden();
	if (can) {
		expect(await hits(page), 'Done leaves no highlight').toBe(false);
		expect(await page.evaluate(() => CSS.highlights.has('tp-hit-now'))).toBe(false);
	}
	// the words are kept: opening search again finds them again
	await page.locator('#searchBtn').click();
	await expect(q).toHaveValue('Day');
	if (can) await expect.poll(() => hits(page)).toBe(true);
	// Escape is Done
	await page.keyboard.press('Escape');
	await expect(page.locator('#search-row')).toBeHidden();
	if (can) expect(await hits(page)).toBe(false);
});
