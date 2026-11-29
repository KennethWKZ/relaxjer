// Search can be cleared (2026-11-28): a ✕ in the field while it holds words empties it, and the count, the results and
// every highlight go, the field keeping the focus; Done (and Escape) closes the row and leaves no highlight on the page,
// the words kept for the next search. Any trip: the word is the trip's own "Day".
import { test, expect, openTrip } from '../support/fixtures.mjs';
/* global DAYS, PLACES, TRIP -- the trip data, read inside the page */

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

// With the keyboard up an iPhone pans the screen however the page is held, so while results show a swipe outside them
// is stopped (Kenneth, 2026-11-29); once Done closes them, a swipe moves the page again. Where the browser can build a
// touch (Touch), the test sends one; Playwright's WebKit can't build one, and the held page is checked in the next test
test('a swipe outside the results is stopped while they show, and not after Done', async ({ page }) => {
	await openTrip(page);
	await page.locator('#searchBtn').click();
	await page.locator('#q').fill('Day');
	await expect(page.locator('#results')).toHaveAttribute('data-state', 'open');
	const swipe = () =>
		page.evaluate(() => {
			const el = document.querySelector('#app');
			const t = (y) => new Touch({ identifier: 1, target: el, clientX: 100, clientY: y });
			try {
				t(0);
			} catch {
				return null; // no Touch, or WebKit's "Illegal constructor"
			}
			el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(500)], bubbles: true, cancelable: true }));
			const mv = new TouchEvent('touchmove', { touches: [t(400)], bubbles: true, cancelable: true });
			el.dispatchEvent(mv);
			return mv.defaultPrevented;
		});
	const held = await swipe();
	test.skip(held === null, 'this browser can’t build a touch');
	expect(held, 'a swipe on the page under the results is stopped').toBe(true);
	await page.locator('#searchClose').click();
	await expect(page.locator('#search-row')).toBeHidden();
	expect(await swipe(), 'after Done a swipe moves the page').toBe(false);
});

// While results show, the page under them holds still (Kenneth, 2026-11-29): a wheel or a swipe over the results or the
// page below them never scrolls the page; once Done closes them, the page scrolls again
test('the page under the results holds still while they show, and scrolls again after Done', async ({ page, browserName, isMobile }) => {
	await openTrip(page);
	await page.locator('#searchBtn').click();
	await page.locator('#q').fill('Day');
	await expect(page.locator('#results')).toHaveAttribute('data-state', 'open');
	const locked = () => page.evaluate(() => getComputedStyle(document.documentElement).overflowY);
	expect(await locked(), 'the page is held while the results show').toBe('hidden');
	// Playwright can't wheel in mobile WebKit: there the held page is checked above; elsewhere a real wheel proves it
	const wheel = !(browserName === 'webkit' && isMobile);
	const y0 = await page.evaluate(() => window.scrollY);
	const vp = page.viewportSize();
	if (wheel) {
		const box = await page.locator('#results').boundingBox();
		for (const y of [box.y + box.height / 2, Math.min(vp.height - 100, box.y + box.height + 40)]) {
			await page.mouse.move(vp.width / 2, y);
			await page.mouse.wheel(0, 600);
		}
		await page.waitForTimeout(300);
		expect(await page.evaluate(() => window.scrollY), 'the page did not move').toBe(y0);
	}
	await page.locator('#searchClose').click();
	await expect(page.locator('#search-row')).toBeHidden();
	expect(await locked(), 'the page scrolls again after Done').not.toBe('hidden');
	if (wheel) {
		await page.mouse.move(vp.width / 2, vp.height / 2);
		await page.mouse.wheel(0, 600);
		await expect.poll(() => page.evaluate(() => window.scrollY), { message: 'the page scrolls again' }).toBeGreaterThan(y0);
	}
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

// step 4 re-audit H1: a word only on a stop's buttons (Show driver, Directions) is an action, not what the stop says: no
// result names a thing without the word in its name or a sentence under it ("driver" listed every stop)
for (const word of ['driver', 'directions']) {
	test(`"${word}", only on buttons, lists no stop by its bare name`, async ({ page }) => {
		await openTrip(page);
		await search(page, word);
		const bare = await page
			.locator('#results-inner .result[data-hit]')
			.evaluateAll(
				(rs, w) =>
					rs
						.filter((r) => !r.querySelector('.result-text') && !r.querySelector('.result-name').textContent.toLowerCase().includes(w))
						.map((r) => r.textContent),
				word,
			);
		expect(bare).toEqual([]);
	});
}

// step 4 re-audit M2: a place a day visits is one result; the map's list of places doesn't give it again
test('a place the day visits is one result, not again from the map’s list', async ({ page }) => {
	await openTrip(page);
	await page.evaluate(() => window.RJ_FILL && window.RJ_FILL()); // the map's list is built on first open
	// a place one stop visits, named in that stop's own words (Beitou's hot spring museum), and the map's list has it too
	const f = await page.evaluate(() => {
		const clean = (e) => {
			const c = e.cloneNode(true);
			c.querySelectorAll('.flag-slot, .flag, .mine-tag, .sr-only').forEach((x) => x.remove());
			return c.textContent.replace(/\s+/g, ' ').trim();
		};
		for (const li of document.querySelectorAll('#app li.stop[data-place]')) {
			const pl = li.dataset.place;
			if (document.querySelectorAll(`#app li.stop[data-place="${pl}"], #app [data-place="${pl}"]:not(li)`).length !== 1) continue;
			const pin = document.querySelector(`#maplist .pinbtn[data-pick="${pl}"]`);
			const stop = li.querySelector('.stop-name') && clean(li.querySelector('.stop-name'));
			if (pin && stop && stop.toLowerCase().includes(pin.textContent.trim().toLowerCase())) return { pin: pin.textContent.trim(), stop };
		}
		return null;
	});
	expect(f, 'a stop named as the place the map lists').not.toBeNull();
	await search(page, f.pin);
	const rows = page.locator('#results-inner .result[data-hit]');
	await expect(rows.first()).toBeVisible();
	const names = (await rows.locator('.result-name').allInnerTexts()).map((t) => t.trim());
	expect(names.filter((n) => n === f.pin || n === f.stop).length, `${f.pin}: ${names.join(' | ')}`).toBe(1);
});

// step 4 re-audit L2: a day found as itself says its short name, as a find inside it does. Tagged @demo: its days' short
// names
test('a day found by its title says its number and short name @demo', async ({ page }) => {
	await openTrip(page);
	const d = await page.evaluate(() => {
		const x = DAYS.find((y) => y.short && y.short[1] !== y.title[1]);
		return { n: x.n || DAYS.indexOf(x) + 1, title: x.title[1], short: x.short[1] };
	});
	await search(page, d.title);
	await expect(result(page, d.title).locator('.result-where')).toHaveText(`· Day ${d.n} · ${d.short}`);
});

test.describe('in Chinese', () => {
	test.use({ tripLang: 'zh' });

	// step 4 re-audit L3: the hotel's other-language name finds its card, and the result says why
	test('the hotel’s English name finds the hotel', async ({ page }) => {
		await openTrip(page);
		const en = await page.evaluate(() => PLACES[TRIP.hotel || 'hotel'].name[1]);
		await search(page, en);
		const hits = page.locator('#results-inner .result[data-hit]');
		await expect(hits.first()).toBeVisible();
		await expect(hits.filter({ has: page.locator('.result-text mark') }).first()).toContainText(en, { ignoreCase: true });
	});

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
