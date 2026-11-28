// Search can be cleared (2026-11-28): a ✕ in the field while it holds words empties it, and the count, the results and
// every highlight go, the field keeping the focus; Done (and Escape) closes the row and leaves no highlight on the page,
// the words kept for the next search. Any trip: the word is the trip's own "Day".
import { test, expect, openTrip } from '../support/fixtures.mjs';
/* global DAYS -- the trip data, read inside the page */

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

/* One result a thing (Kenneth, step 4 batch 9): its name · where it is (a day's number and short name, else its view and
   sheet), then the sentence the words were found in, about 60 letters around them with the find marked; none when the
   words are its name. A thing found in several spots is one result. Two lines at most, the snippet one, a 44 px row */
const result = (page, name) =>
	page
		.locator('#results-inner .result[data-hit]')
		.filter({ has: page.locator('.result-name', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
// a stop's name as the page shows it, without its flags (Now, who added it)
const stopName = (page, sid) =>
	page
		.locator(`#${sid} .stop-name`)
		.first()
		.evaluate((e) => {
			const c = e.cloneNode(true);
			c.querySelectorAll('.flag-slot, .flag, .mine-tag, .sr-only').forEach((x) => x.remove());
			return c.textContent.replace(/\s+/g, ' ').trim();
		});
async function search(page, words) {
	if (await page.locator('#search-row').isHidden()) await page.locator('#searchBtn').click();
	await page.locator('#q').fill(words);
	await expect(page.locator('#results')).toHaveAttribute('data-state', 'open');
}

test('a stop’s note: one result, its day’s short name, and the sentence with the words in it', async ({ page }) => {
	await openTrip(page);
	// a stop with a note under its shut row, three words of it not in its name
	const f = await page.evaluate(() => {
		for (const d of DAYS)
			for (const li of document.querySelectorAll(`#${d.id} li.stop[id]`)) {
				const note = li.querySelector('.stop-open > p.stop-note:not(.stop-detail)');
				const name = li.querySelector('.stop-name');
				if (!note || !name) continue;
				const words = note.textContent.replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' ');
				if (words.length >= 8 && !name.textContent.toLowerCase().includes(words.toLowerCase())) return { day: d.id, n: d.n, sid: li.id, words };
			}
		return null;
	});
	expect(f, 'a stop with a note').not.toBeNull();
	await expect(page.locator(`#${f.sid} details.stop-x`), 'its row is shut').toHaveJSProperty('open', false);
	const short = (await page.locator(`#top ol.week a.wk[href="#${f.day}"] .wk-title`).textContent()).trim();
	const name = await stopName(page, f.sid);
	await search(page, f.words);
	const hit = result(page, name).filter({ hasText: `Day ${f.n} · ${short}` });
	await expect(hit, 'one result for the stop').toHaveCount(1);
	await expect(hit.locator('.result-where')).toHaveText(`· Day ${f.n} · ${short}`);
	const snip = hit.locator('.result-text');
	await expect(snip, 'the sentence it was found in').toContainText(f.words, { ignoreCase: true });
	await expect(snip.locator('mark')).toHaveText(f.words, { ignoreCase: true });
	// two lines at most, the sentence on one, the row a 44 px tap
	const box = await hit.evaluate((b) => {
		const t = b.querySelector('.result-text');
		return {
			h: b.getBoundingClientRect().height,
			th: t.getBoundingClientRect().height,
			lh: parseFloat(getComputedStyle(t).lineHeight),
			ws: getComputedStyle(t).whiteSpace,
		};
	});
	expect(Math.round(box.h), 'a 44 px row').toBeGreaterThanOrEqual(44);
	expect(box.ws, 'the sentence keeps to one line').toBe('nowrap');
	expect(box.th).toBeLessThanOrEqual(box.lh + 1);
	// the tap opens the stop and lands on the note
	await hit.click();
	await expect(page.locator(`#${f.sid} details.stop-x`)).toHaveJSProperty('open', true);
	await expect(page.locator(`#${f.sid} .stop-open > p.stop-note`).first()).toBeVisible();
});

test('a stop found by its name is one result, with no sentence under it', async ({ page }) => {
	await openTrip(page);
	const day = await page.evaluate(() => DAYS[0]);
	const sid = await page.locator(`#${day.id} li.stop[id]:has(.stop-name)`).first().getAttribute('id');
	const name = await stopName(page, sid);
	await search(page, name);
	// its row's name and its sheet's heading are one thing
	const hit = result(page, name).filter({ hasText: `Day ${day.n}` });
	await expect(hit).toHaveCount(1);
	await expect(hit.locator('.result-name mark')).toHaveText(name, { ignoreCase: true });
	await expect(hit.locator('.result-text'), 'its name needs no sentence').toHaveCount(0);
	expect(Math.round((await hit.boundingBox()).height), 'a 44 px row').toBeGreaterThanOrEqual(44);
});

test.describe('in Chinese', () => {
	test.use({ tripLang: 'zh' });

	// simplified and traditional are one search, and the other language's name finds the place too
	test('a stop is found by its name in simplified, in traditional and in English', async ({ page }) => {
		await openTrip(page);
		const S2T = { 车: '車', 机: '機', 场: '場', 门: '門', 时: '時', 间: '間', 点: '點', 馆: '館', 这: '這', 个: '個', 后: '後', 运: '運' };
		const f = await page.evaluate((keys) => {
			for (const d of DAYS)
				for (const li of document.querySelectorAll(`#${d.id} li.stop[id]`)) {
					const e = li.querySelector('.stop-name[data-alt]');
					if (!e) continue;
					const c = e.cloneNode(true);
					c.querySelectorAll('.flag-slot, .flag, .mine-tag, .sr-only').forEach((x) => x.remove());
					const name = c.textContent.replace(/\s+/g, ' ').trim();
					if ([...name].some((ch) => keys.includes(ch))) return { n: d.n, sid: li.id, name, alt: e.dataset.alt };
				}
			return null;
		}, Object.keys(S2T));
		expect(f, 'a stop whose name has a character traditional writes another way').not.toBeNull();
		const trad = [...f.name].map((ch) => S2T[ch] || ch).join('');
		expect(trad).not.toBe(f.name);
		for (const q of [f.name, trad]) {
			await search(page, q);
			const hit = result(page, f.name).filter({ hasText: `Day ${f.n}` });
			await expect(hit, q).toHaveCount(1);
			await expect(hit.locator('.result-text'), 'found by its name').toHaveCount(0);
		}
		// its English name: the result says why, with the English words marked
		const en = f.alt.split(' · ')[0];
		await search(page, en);
		const hit = result(page, f.name).filter({ hasText: `Day ${f.n}` });
		await expect(hit).toHaveCount(1);
		await expect(hit.locator('.result-text mark')).toHaveText(en, { ignoreCase: true });
	});
});
