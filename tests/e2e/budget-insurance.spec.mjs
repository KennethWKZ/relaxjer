// The budget as what's been paid and what's still to come, and the group's travel insurance
// (ADR-20261128-budget-paid-insurance). Any trip: each test reads the trip's own rows and skips what it doesn't have.
// The view is a small dashboard (amended 2026-11-28): each person's share, the group's whole as one bar, its two halves
// as folds of one-line rows, and the kinds as ranked bars; each number once.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { curBtn, show } from '../support/page.mjs';
import { budgetByKind, budgetTally, forPart, roundHome } from '../../engine/src/core/money.mjs';
/* global BUDGET, TRIP */

const DASH = '#budget-dash';
const KINDS = '#budget-kinds';
const fold = (k) => `${DASH} details.bd-fold[data-fold="${k}"]`;

/** the trip's rows and currency, and the tally the page should show (the trip's own rate), in the currency the view
 *  reads: the trip's, as a phone starts, or the home currency once the header's switch picks it (inHome) */
async function tripBudget(page, inHome = false) {
	const t = await page.evaluate(() => ({ rows: BUDGET.rows, cur: TRIP.currency || {}, pax: TRIP.pax }));
	const code = t.cur.home && t.cur.home !== t.cur.sym && t.cur.rate > 0 ? t.cur.home : null;
	const view = inHome && code ? code : null; // the code the view reads in, null for the trip's own currency
	const opts = { rate: t.cur.rate || 1, home: code, inTrip: !view };
	return { ...t, code, home: view, opts, tally: budgetTally(t.rows, opts) };
}
const fig = (v, approx) => (approx ? roundHome(v) : Math.round(v)).toLocaleString('en-US');
const amt = (b, lo, hi, approx) => {
	const f = (v) => (approx ? roundHome(v) : Math.round(v)).toLocaleString('en-US');
	const body = `${f(lo)}${Math.round(hi) > Math.round(lo) ? `–${f(hi)}` : ''}`;
	return b.home ? `${approx ? '≈ ' : ''}${b.home} ${body}` : `${approx ? '≈ ' : ''}${b.cur.sym}${body}`;
};
/** each person's share as the headline writes it, always "about", rounded as a converted figure is */
const eachAmt = (b, lo, hi) => amt(b, lo / b.pax, hi / b.pax, true);
/** the header's switch to the home currency, when the trip has one */
async function toHome(page) {
	const btn = curBtn(page);
	if (!(await btn.count())) return false;
	await btn.click();
	return true;
}

test('the budget leads with each person’s share of the whole; one bar for paid and still to pay, its halves as folds', async ({ page }) => {
	await openTrip(page, '#budget');
	const b = await tripBudget(page);
	const T = b.tally;
	test.skip(!T.paidItems.length && !T.todoItems.length, 'this trip has no budget with a price');
	const lo = T.paid + T.todo[0];
	const hi = T.paid + T.todo[1];
	const approx = T.paidApprox || T.todoApprox;
	// the headline: each person's share, always "about", in the currency the view reads; an average when a row is for
	// part of the group (re-audit M3)
	const big = page.locator(`${DASH} .bd-big`);
	await expect(big).toBeVisible();
	await expect(big).toHaveText(eachAmt(b, lo, hi));
	const part = b.rows.some((r) => forPart(Array.isArray(r) ? r[0] : r && r.label, b.pax));
	await expect(page.locator(`${DASH} .bd-lab`)).toHaveText(part ? 'Average each' : 'Each person');
	// the group's whole, once, and what it leaves out
	await expect(page.locator(`${DASH} .bd-all`)).toContainText(amt(b, lo, hi, approx));
	if (T.tbdItems.length) await expect(page.locator(`${DASH} .bd-all`)).toContainText(/not counting|不含/);
	// one bar: paid solid from the start, still to pay hatched after it, the end a range could reach dashed; never a donut
	const bar = page.locator(`${DASH} .bd-bar`);
	await expect(bar).toHaveAttribute('role', 'img');
	const segs = await bar.locator('.bd-seg').evaluateAll((s) => s.map((e) => ({ c: e.className, w: e.getBoundingClientRect().width })));
	const W = (await bar.boundingBox()).width;
	const share = (c) => segs.find((s) => s.c.includes(c)).w / W;
	expect(Math.abs(share('is-paid') - T.paid / hi), 'paid, to scale').toBeLessThan(0.02);
	if (T.todo[1] > T.todo[0]) expect(share('is-range'), 'a range shows its uncertain end').toBeGreaterThan(0);
	// the halves: each a fold, shut, its word, its sum (once on the screen) and its count
	if (T.paidItems.length) {
		await expect(page.locator(fold('paid'))).toHaveJSProperty('open', false);
		await expect(page.locator(`${fold('paid')} .bd-v`)).toHaveText(amt(b, T.paid, T.paid, T.paidApprox));
		await expect(page.locator(`${fold('paid')} .fold-n`)).toHaveText(String(T.paidItems.length));
	}
	if (T.todoItems.length) {
		await expect(page.locator(`${fold('todo')} .bd-v`)).toHaveText(amt(b, T.todo[0], T.todo[1], T.todoApprox));
		await expect(page.locator(`${fold('todo')} .fold-n`)).toHaveText(String(T.todoItems.length + T.tbdItems.length));
	}
	// each number once: the paid sum shows in one place on the view
	const paidText = amt(b, T.paid, T.paid, T.paidApprox);
	const times = await page.locator(DASH).evaluate((s, t) => s.innerText.replace(/\u00a0/g, ' ').split(t).length - 1, paidText);
	expect(times, `${paidText} once`).toBe(T.paidItems.length ? 1 : 0);
	// a new rate redraws it, an open fold kept open
	if (b.code && approx) {
		const f = page.locator(fold(T.paidItems.length ? 'paid' : 'todo'));
		await f.locator('> summary').click();
		await show(page, '#rate');
		await page.locator('#rate').fill(String(b.cur.rate * 2));
		const t2 = budgetTally(b.rows, { ...b.opts, rate: b.cur.rate * 2 });
		await expect(page.locator(`${DASH} .bd-all`)).toContainText(amt(b, t2.paid + t2.todo[0], t2.paid + t2.todo[1], true));
		await expect(page.locator(fold(T.paidItems.length ? 'paid' : 'todo'))).toHaveJSProperty('open', true);
	}
});

test('a row is one line; where, when and the booking number wait behind a tap; a deposit is paid and its balance to pay', async ({ page }) => {
	await openTrip(page, '#budget');
	const b = await tripBudget(page);
	test.skip(!b.tally.paidItems.length, 'nothing paid on this trip yet');
	const paid = page.locator(fold('paid'));
	await paid.locator('> summary').click();
	const rows = paid.locator('.bd-row');
	await expect(rows).toHaveCount(b.tally.paidItems.length);
	// one line: its name and its figure, and nothing else until it's opened
	const ref = b.tally.paidItems.map((it) => (it.part ? it.part.ref : it.row.ref)).find(Boolean);
	if (ref) {
		const row = paid.locator('details.bd-row', { has: page.locator(`text=${ref}`) });
		await expect(row.locator('.bd-more')).toBeHidden();
		await row.locator('> summary').click();
		await expect(row.locator('.bd-more')).toContainText(ref);
	}
	const split = b.rows.find((r) => r && r.parts && r.parts.some((p) => p.paid) && r.parts.some((p) => !p.paid));
	if (split) {
		await expect(paid.locator('.bd-part').first()).toBeVisible();
		await page.locator(`${fold('todo')} > summary`).click();
		await expect(page.locator(`${fold('todo')} .bd-part`).first(), 'the balance still to pay').toBeVisible();
	}
});

test('a price not known yet is listed under To pay, never counted and never a zero', async ({ page }) => {
	await openTrip(page, '#budget');
	const b = await tripBudget(page);
	test.skip(!b.tally.tbdItems.length, 'no row without a price on this trip');
	const f = page.locator(fold('todo'));
	await f.locator('> summary').click();
	const tbd = f.locator('.bd-row .bd-tbd');
	await expect(tbd).toHaveCount(b.tally.tbdItems.length);
	await expect(tbd.first()).toHaveText(/Price TBD|价钱待定/);
	// the sum is the tally's, which leaves the row out; the whole says so
	if (b.tally.todoItems.length) await expect(f.locator('.bd-v')).toContainText(fig(b.tally.todo[1], b.tally.todoApprox));
	await expect(page.locator(`${DASH} .bd-all`)).toContainText(/not counting|不含/);
});

// the whole budget view reads in one currency, the one the header's switch picks (re-audit H2): the dashboard, its
// rows, By kind, By day and Cash & cards; a row written in the other is converted (≈), its own figure behind a tap
test('the whole budget view reads in the currency the phone reads, the plan’s own figure behind a tap', async ({ page }) => {
	await openTrip(page, '#budget');
	const start = await tripBudget(page);
	test.skip(!start.code, 'no home currency on this trip');
	for (const inHome of [false, true]) {
		if (inHome) await toHome(page);
		const b = await tripBudget(page, inHome);
		const mine = b.home || b.cur.sym;
		const other = b.home ? b.cur.sym : b.code;
		await expect(page.locator(`${DASH} .bd-big`)).toContainText(mine);
		for (const k of ['paid', 'todo']) {
			const f = page.locator(fold(k));
			if (!(await f.count())) continue;
			if (!(await f.evaluate((d) => d.open))) await f.locator('> summary').click();
			const figs = await f.locator('.bd-fig').allInnerTexts();
			expect(
				figs.filter((t) => !t.replace(/^≈\s*/, '').startsWith(mine)),
				`${k}: every row in ${mine}`,
			).toEqual([]);
		}
		// nothing in the view, its sheets filled, names the other currency, but a converted row's own figure (.cv-o), the
		// rate field, and the shared cash, which reads in the notes the group carries with its home value beside it (step 2
		// re-audit L6)
		const stray = await page.evaluate((o) => {
			if (window.RJ_FILL) window.RJ_FILL();
			const out = [];
			const roots = [document.getElementById('budget'), ...document.querySelectorAll('[id^="budget-p-"]')];
			const re = new RegExp(`(?<![A-Za-z])${o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s?\\d`);
			for (const r of roots) {
				const walk = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
				for (let n = walk.nextNode(); n; n = walk.nextNode())
					if (re.test(n.textContent) && !n.parentElement.closest('.cv-o, .fx, .cash-lines')) out.push(n.textContent.trim().slice(0, 60));
			}
			return out;
		}, other);
		expect(stray, `nothing in ${other} while the view reads ${mine}`).toEqual([]);
		// a converted row says what the plan wrote, once opened
		const conv = page.locator(`${DASH} details.bd-row`, { hasText: '≈' }).first();
		if (await conv.count()) {
			await conv.locator('> summary').click();
			await expect(conv.locator('.bd-more')).toContainText(/In the plan|行程写的/);
		}
	}
});

// the one exception to the view's one currency (step 2 re-audit L6): shared cash is the notes the group carries, so it
// says the trip's currency first and its home value after it, whichever currency the phone reads
test('Cash & cards says the shared cash in the trip’s currency first, about how much at home after it, either way', async ({ page }) => {
	await openTrip(page, '#budget');
	const t = await tripBudget(page);
	const cash = await page.evaluate(() => (typeof MONEY !== 'undefined' && MONEY.cash ? MONEY.cash.amt : null)); // eslint-disable-line no-undef
	test.skip(!t.code || !cash, 'no home currency or no shared cash on this trip');
	for (const inHome of [false, true]) {
		if (inHome) await toHome(page);
		await (await show(page, '#budget [data-part="budget-p-cash"]')).click();
		const lines = page.locator('#budget-p-cash .cash-lines p');
		await expect(lines).toHaveCount(2);
		for (const l of await lines.all()) {
			// an amount the trip writes as rough ("≈ ¥270,000–310,000") still leads with the trip's currency after its ≈
			const text = (await l.innerText())
				.replace(/\u00a0/g, ' ')
				.replace(/^(每人约|Each ≈)\s*/, '')
				.replace(/^[≈约~]\s*/, '');
			expect(text.startsWith(t.cur.sym), `"${text}" leads with the trip's currency`).toBe(true);
			expect(text, 'its home value after it').toContain(`≈ ${t.code}`);
		}
		await page.goBack();
	}
});

// audit batch 5: a day's spend row for part of the group ("Ski lesson (four of us)") is shared by those it's for, never
// divided by the whole group; a row for everyone says each person's share. The day with such a row, else the first
test('a day’s spend rows share each figure among those it’s for: the whole group, or the part a row names', async ({ page }) => {
	await openTrip(page);
	const t = await page.evaluate(() => ({ days: DAYS, pax: TRIP.pax })); // eslint-disable-line no-undef
	const spends = t.days.flatMap((d) => d.blocks.map((b, i) => ({ d, b, part: `${d.id}-p-b${i}` })).filter((x) => x.b.type === 'budget'));
	test.skip(!spends.length, 'no day spend on this trip');
	const pick = spends.find((x) => x.b.rows.some((r) => forPart(r[0], t.pax))) || spends[0];
	await (await show(page, `#${pick.d.id} [data-part="${pick.part}"]`)).click();
	const rows = page.locator(`#${pick.part} .kv-each > div`);
	await expect(rows).toHaveCount(pick.b.rows.length);
	for (const [i, r] of pick.b.rows.entries()) {
		const each = rows.nth(i).locator('.dd-each');
		if (!(await each.count())) continue; // a small figure says no share
		const n = forPart(r[0], t.pax);
		if (n) await expect(each, r[0][1]).toContainText(`each of ${n}`);
		else await expect(each, r[0][1]).toHaveText(/^each /);
	}
});

// step 3 re-audit M1 (Kenneth's format): a day whose rows are partly for part of the group (Sapporo's Day 3: a lesson
// for four, a bus to the onsen for two) shows one share per part: the rows everyone shares split by six, and the part's
// own rows by its people. Never one "each" for the whole day
test.describe('the Sapporo demo’s split day', { tag: '@demo' }, () => {
	test.skip(!!(process.env.TRIP_DIR || process.env.LEGACY_ENGINE_DIR), 'the Sapporo demo, on this engine');
	test.use({ tripNow: null });

	// the taxis and the meals (¥22,000–30,000) by six, plus ¥19,500–25,500 by four, or ¥2,400 by two
	const SKI = '4 skiing ≈ ¥8.5–11.4k each';
	const ONSEN = '2 at the onsen ≈ ¥4.9–6.2k each';

	test('its total and its card show a share for each part, and its line wraps only between parts', async ({ page }) => {
		await page.goto('/trip-demo-sapporo.html#d3');
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
		const t = await page.evaluate(() => {
			const d = DAYS.find((x) => x.id === 'd3'); // eslint-disable-line no-undef
			const i = d.blocks.findIndex((b) => b.type === 'budget');
			return { part: `d3-p-b${i}`, rows: d.blocks[i].rows, pax: TRIP.pax };
		});
		expect(t.rows.filter((r) => forPart(r[0], t.pax)).length, 'rows for part of the group').toBe(2);
		const card = page.locator('#d3 .l-facts .part-shares');
		await expect(card.locator('.pshare')).toHaveText([SKI, ONSEN]);
		await expect(card).toContainText('(est.)');
		// each part keeps to one line
		for (const p of await card.locator('.pshare').all()) {
			const r = await p.evaluate((e) => ({ h: e.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(e).fontSize) }));
			expect(r.h, 'a part never wraps inside').toBeLessThan(r.fs * 2);
		}
		await (await show(page, `#d3 [data-part="${t.part}"]`)).click();
		await expect(page.locator(`#${t.part} .total .each .pshare`)).toHaveText([SKI, ONSEN]);
		// each part's share in the home currency too, as a single figure has it, and the day's estimate said (step 4 re-audit M3)
		const each = page.locator(`#${t.part} .total .each`);
		await expect(each.locator('.rm-i')).toHaveCount(2);
		for (const r of await each.locator('.rm-i').allInnerTexts()) expect(r).toMatch(/^≈ [A-Z]{2,3} [\d,]+(–[\d,]+)?$/);
		await expect(each).toContainText('(est.)');
	});

	test('in Chinese too: 4 人滑雪, 2 人泡汤', async ({ page }) => {
		await page.goto('/trip-demo-sapporo.html#d3');
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
		await page.locator('#langBtn').click();
		await expect(page.locator('#d3 .l-facts .pshare')).toHaveText(['4 人滑雪 每人约 ¥8.5–11.4k', '2 人泡汤 每人约 ¥4.9–6.2k']);
	});
});

// audit batch 12: the budget's notes say the shared pot once ("Shared pot ¥150,000" under "A shared pot of ¥150,000")
test('the budget’s notes name the shared pot’s figure once', async ({ page }) => {
	await openTrip(page, '#budget');
	const fold = await show(page, '#fold-budget-notes');
	await fold.evaluate((d) => (d.open = true));
	const pot = await page.evaluate(() => (BUDGET.poolText ? BUDGET.poolText[1] : ''));
	const fig = (pot.match(/\d[\d,]*/) || [''])[0];
	const text = await fold.innerText();
	if (fig) expect(text.split(fig).length - 1, `${fig} said once`).toBeLessThanOrEqual(1);
	await expect(fold.locator('.fold-n')).toHaveText(String(await fold.locator('.fold-body > p').count()));
});

// any trip: By kind ranks the kinds, biggest first, each with a bar drawn as the whole is; the kinds add up to the
// view's totals (ADR-20261128-budget-paid-insurance, amended)
test('By kind ranks each kind of spend, biggest first, with a bar, adding up to the totals', async ({ page }) => {
	await openTrip(page, '#budget');
	const b = await tripBudget(page);
	const kinds = budgetByKind(b.rows, b.opts);
	test.skip(!kinds.length, 'this trip has no budget rows');
	const rows = page.locator(`${KINDS} li.bk`);
	await (await show(page, KINDS)).isVisible();
	await expect(rows).toHaveCount(kinds.length);
	expect(await rows.evaluateAll((ls) => ls.map((l) => l.dataset.kind))).toEqual(kinds.map((k) => k.cat));
	const shares = await rows.evaluateAll((ls) => ls.map((l) => +l.dataset.share));
	expect(
		[...shares].sort((x, y) => y - x),
		'biggest first',
	).toEqual(shares);
	// the kinds add up to the view's totals, to the unit
	const sum = (f) => kinds.reduce((n, k) => n + f(k), 0);
	expect(Math.abs(sum((k) => k.paid) - b.tally.paid)).toBeLessThan(1e-6);
	expect(Math.abs(sum((k) => k.todo[1]) - b.tally.todo[1])).toBeLessThan(1e-6);
	// the biggest kind's bar fills its track; each row one figure, a kind with only a price TBD says so with no bar
	const first = rows.first();
	const bar = await first.locator('.bd-bar').evaluate((e) => ({ h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width }));
	expect(bar.h).toBeGreaterThanOrEqual(8);
	expect(bar.w).toBeGreaterThan(100);
	const filled = await first.locator('.bd-seg').evaluateAll((s) => s.reduce((n, e) => n + e.getBoundingClientRect().width, 0));
	expect(filled, 'the biggest kind fills its bar').toBeGreaterThan(bar.w * 0.95);
	for (const [i, k] of kinds.entries()) {
		const r = rows.nth(i);
		if (k.paid + k.todo[1] > 0) await expect(r.locator('.bd-fig')).toHaveCount(1);
		else {
			await expect(r.locator('.bd-bar')).toHaveCount(0);
			await expect(r.locator('.bd-tbd')).toHaveText(/Price TBD|价钱待定/);
		}
	}
	// a kind's name and its figure never run into each other, a TBD chip with them (re-audit H1)
	const clash = await rows.evaluateAll((ls) =>
		ls.flatMap((l) => {
			const n = l.querySelector('.bk-n').getBoundingClientRect();
			const v = l.querySelector('.bk-v').getBoundingClientRect();
			const apart = n.right <= v.left + 0.5 || v.bottom <= n.top + 0.5 || n.bottom <= v.top + 0.5;
			return apart || !v.width ? [] : [l.dataset.kind];
		}),
	);
	expect(clash, 'name and figure apart').toEqual([]);
});

// Day-to-day spend (re-audit H2, audit batch 5; step 2 re-audit H2): a row a day with a budget, its one figure, its bar
// from zero (never floating), the sheet named as its tile and saying what it counts, for the whole group. Only a day the
// plan merely estimates is hatched; today is hollow, a day gone by quieter; the key names only the marks in use
test('Day-to-day spend: a row a day, one figure, its bar from zero, hatched only when estimated, today hollow', async ({ page }) => {
	await openTrip(page, '#budget');
	const t = await page.evaluate(() => {
		/* eslint-disable no-undef */
		const ds = DAYS.filter((d) => d.blocks.some((x) => x.type === 'budget'));
		const b = (d) => d.blocks.find((x) => x.type === 'budget');
		return { n: ds.length, est: ds.map((d) => !!b(d).est), range: ds.some((d) => b(d).max > b(d).min), pax: TRIP.pax };
		/* eslint-enable no-undef */
	});
	test.skip(!t.n, 'no day budget on this trip');
	await (await show(page, '#budget [data-part="budget-p-days"]')).click();
	const sh = page.locator('#budget-p-days');
	await expect(sh).toBeVisible();
	await expect(sh.locator('.bsheet-h')).toHaveText('Day-to-day spend');
	await expect(sh.locator('.bd-days-h')).toContainText(`For all ${t.pax}`);
	const rows = sh.locator('a.bk-day');
	await expect(rows).toHaveCount(t.n);
	const today = await page.evaluate(() => document.querySelector('#budget-p-days .bd-bar.is-now') !== null);
	for (const [i, r] of (await rows.all()).entries()) {
		await expect(r.locator('.bd-fig')).toHaveCount(1);
		const bar = r.locator('.bd-bar');
		const gap = await bar.evaluate((el) => el.firstElementChild.getBoundingClientRect().left - el.getBoundingClientRect().left);
		expect(Math.abs(gap), 'the bar starts at zero').toBeLessThan(1);
		await expect(bar.locator('.bd-seg').first(), 'hatched only when the plan merely estimates the day').toHaveClass(t.est[i] ? /is-todo/ : /is-paid/);
	}
	// the key: one mark per kind of bar the list draws, never a Paid it doesn't use
	const kinds = [t.est.some((e) => !e), t.est.some(Boolean), t.range, today].filter(Boolean).length;
	await expect(sh.locator('.bd-key .bd-kk')).toHaveCount(kinds);
	await expect(sh.locator('.bd-key')).not.toContainText('Paid');
	if (today) {
		// today hollow: its bar's fill is clear, its edge drawn
		const now = await sh
			.locator('.bd-bar.is-now .bd-seg')
			.first()
			.evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(now).toBe('rgba(0, 0, 0, 0)');
	}
});

test('the Insurance tile shows only when the trip has a policy; the first number to call is in sight, the rest folded', async ({ page }) => {
	await openTrip(page);
	const has = await page.evaluate(() => typeof INSURANCE !== 'undefined' && INSURANCE.policies.length); // eslint-disable-line no-undef
	const ins = page.locator('#top [data-part="top-p-ins"]');
	if (!has) {
		await expect(ins).toHaveCount(0);
		return;
	}
	await show(page, ins);
	await ins.click();
	const s = page.locator('#top-p-ins');
	await expect(s).toBeVisible();
	// measured as laid out (offsetHeight): the sheet's rise scales its box by a hair while it settles
	const tall = (l) => l.evaluate((e) => e.offsetHeight);
	// each policy: one line, then its first number to call, a 44 px button on screen without opening anything
	const first = s.locator('.ins-card').first().locator('a[href^="tel:"]').first();
	await expect(first).toBeVisible();
	await expect(first).toBeInViewport();
	expect(await tall(first), 'a 44 px target').toBeGreaterThanOrEqual(44);
	// the buttons say what they do, not the number; the number is in the link and the button's name (Kenneth, 2026-11-28).
	// Its words as written (textContent): the buttons in shut folds aren't drawn, so they have no rendered text yet
	const digits = (t) => (t.match(/\d/g) || []).length;
	for (const a of await s.locator('a[href^="tel:"], a[href*="wa.me"]').all()) {
		const shown = await a.evaluate((e) => e.textContent);
		expect(digits(shown), `"${shown}" prints no number`).toBe(0);
		expect(shown.trim()).toMatch(/^(Call|致电|WhatsApp)$/);
		const num = (await a.getAttribute('href')).replace(/\D/g, '');
		expect((await a.getAttribute('aria-label')).replace(/\D/g, ''), 'the number is in its name').toContain(num);
	}
	// the rest waits in folds, all shut
	const folds = s.locator('details.sfold');
	expect(await folds.evaluateAll((ds) => ds.filter((d) => d.open).length), 'every fold shut').toBe(0);
	await expect(s.locator('.ins-covers').first()).toBeHidden();
	for (const f of await folds.all()) await f.locator('> summary').click();
	await expect(s.locator('.ins-covers').first()).toBeVisible();
	const tels = s.locator('a[href^="tel:"]');
	expect(await tels.count()).toBeGreaterThan(0);
	for (const a of await tels.all()) {
		expect(await a.getAttribute('href')).toMatch(/^tel:\+?\d{6,}$/);
		expect(await tall(a), 'a 44 px target').toBeGreaterThanOrEqual(44);
	}
	for (const a of await s.locator('a[href*="wa.me"]').all()) {
		expect(await a.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\d{6,}$/);
		expect(await tall(a), 'WhatsApp as big as the call').toBeGreaterThanOrEqual(44);
	}
	// what to keep for a claim: an event a line, its list on a tap
	const claim = s.locator('details.ins-claim').first();
	if (await claim.count()) {
		await expect(claim.locator('ul')).toBeHidden();
		await claim.locator('> summary').click();
		await expect(claim.locator('ul')).toBeVisible();
	}
	// (the short trip, pnpm test:e2e:short, carries no insurance: the same test there proves the tile stays away)
});

// a row's note (2026-11-29): what used to crowd its name lives in its note, the first line when the row opens, and never
// in the row's one line. Any trip with a noted row
test('a budget row’s note shows first when the row opens, never on its one line', async ({ page }) => {
	await openTrip(page, '#budget');
	const noted = await page.evaluate(() => BUDGET.rows.filter((r) => r && !Array.isArray(r) && r.note).map((r) => ({ label: r.label, note: r.note })));
	test.skip(!noted.length, 'no budget row with a note on this trip');
	for (const k of ['paid', 'todo']) {
		const f = page.locator(fold(k));
		if ((await f.count()) && !(await f.evaluate((d) => d.open))) await f.locator('> summary').click();
	}
	for (const r of noted) {
		const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const row = page
			.locator(`${DASH} details.bd-row`, { has: page.locator('.bd-rn', { hasText: new RegExp(`${esc(r.label[0])}|${esc(r.label[1])}`) }) })
			.first();
		await expect(row, `${r.label[1]}: a row that opens`).toBeVisible();
		const line = await row.locator('> summary').innerText();
		expect(line.includes(r.note[0]) || line.includes(r.note[1]), 'the note is not on the row’s one line').toBe(false);
		await row.locator('> summary').click();
		// its opening words: a figure in it may read in the view's currency, the planner's own after it
		const open = (s) => esc(s.replace(/\*\*/g, '').slice(0, 6));
		await expect(row.locator('.bd-more .bd-m').first()).toContainText(new RegExp(`${open(r.note[0])}|${open(r.note[1])}`));
	}
});

// the cards in Cash & cards, one line each (2026-11-29): a card { t, d } opens to its fees and rules; a plain line (a rule
// for every card) opens nothing. Any trip whose cards are written that way
test('Cash & cards lists each card on one line that opens to its details; a plain rule opens nothing', async ({ page }) => {
	await openTrip(page, '#budget');
	const cards = await page.evaluate(() => (typeof MONEY !== 'undefined' && Array.isArray(MONEY.card) ? MONEY.card : [])); // eslint-disable-line no-undef
	test.skip(!cards.some((c) => c && !Array.isArray(c) && c.t), 'no card rows on this trip');
	await (await show(page, '#budget [data-part="budget-p-cash"]')).click();
	const rows = page.locator('#budget-p-cash .card-rows > .card-row');
	await expect(rows).toHaveCount(cards.length);
	await expect(page.locator('#budget-p-cash .tier-h', { hasText: /^(卡|Cards)$/ })).toHaveCount(1);
	for (let i = 0; i < cards.length; i++) {
		const c = cards[i];
		const row = rows.nth(i);
		if (Array.isArray(c) || !c.d) {
			await expect(row.locator('summary'), 'a plain line opens nothing').toHaveCount(0);
			continue;
		}
		const sum = row.locator('> summary');
		const box = await sum.boundingBox();
		expect(box.height, 'a 44 px row').toBeGreaterThanOrEqual(44);
		await expect(row.locator('.bd-more')).toBeHidden();
		await sum.click();
		await expect(row.locator('.bd-more')).toBeVisible();
		await expect(row.locator('.bd-more')).toContainText(
			new RegExp(`${c.d[0].slice(0, 6).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|${c.d[1].slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
		);
	}
});
