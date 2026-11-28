// The budget as what's been paid and what's still to come, and the group's travel insurance
// (ADR-20261128-budget-paid-insurance). Any trip: each test reads the trip's own rows and skips what it doesn't have.
// The view is a small dashboard (amended 2026-11-28): each person's share, the group's whole as one bar, its two halves
// as folds of one-line rows, and the kinds as ranked bars; each number once.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { show } from '../support/page.mjs';
import { budgetByKind, budgetTally, roundHome } from '../../engine/src/core/money.mjs';
/* global BUDGET, TRIP */

const DASH = '#budget-dash';
const KINDS = '#budget-kinds';
const fold = (k) => `${DASH} details.bd-fold[data-fold="${k}"]`;

/** the trip's rows and currency, and the tally the page should show (the trip's own rate) */
async function tripBudget(page) {
	const t = await page.evaluate(() => ({ rows: BUDGET.rows, cur: TRIP.currency || {}, pax: TRIP.pax }));
	const home = t.cur.home && t.cur.home !== t.cur.sym && t.cur.rate > 0 ? t.cur.home : null;
	return { ...t, home, tally: budgetTally(t.rows, { rate: home ? t.cur.rate : 1, home }) };
}
const fig = (v, approx) => (approx ? roundHome(v) : Math.round(v)).toLocaleString('en-US');
const amt = (b, lo, hi, approx) => {
	const f = (v) => (b.home && approx ? roundHome(v) : Math.round(v)).toLocaleString('en-US');
	const body = `${f(lo)}${Math.round(hi) > Math.round(lo) ? `–${f(hi)}` : ''}`;
	return b.home ? `${approx ? '≈ ' : ''}${b.home} ${body}` : `${b.cur.sym}${body}`;
};

test('the budget leads with each person’s share of the whole; one bar for paid and still to pay, its halves as folds', async ({ page }) => {
	await openTrip(page, '#budget');
	const b = await tripBudget(page);
	const T = b.tally;
	test.skip(!T.paidItems.length && !T.todoItems.length, 'this trip has no budget with a price');
	const lo = T.paid + T.todo[0];
	const hi = T.paid + T.todo[1];
	const approx = T.paidApprox || T.todoApprox;
	// the headline: each person's share, always "about", in the home currency
	const big = page.locator(`${DASH} .bd-big`);
	await expect(big).toBeVisible();
	if (b.home) await expect(big).toHaveText(amt(b, lo / b.pax, hi / b.pax, true));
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
	const times = await page.locator(DASH).evaluate((s, t) => s.innerText.split(t).length - 1, paidText);
	expect(times, `${paidText} once`).toBe(T.paidItems.length ? 1 : 0);
	// a new rate redraws it, an open fold kept open
	if (b.home && approx) {
		const f = page.locator(fold(T.paidItems.length ? 'paid' : 'todo'));
		await f.locator('> summary').click();
		await show(page, '#rate');
		await page.locator('#rate').fill(String(b.cur.rate * 2));
		const t2 = budgetTally(b.rows, { rate: b.cur.rate * 2, home: b.home });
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

test('the rows read in the dashboard’s one currency, the plan’s own figure behind a tap', async ({ page }) => {
	await openTrip(page, '#budget');
	const b = await tripBudget(page);
	test.skip(!b.home, 'no home currency on this trip');
	for (const k of ['paid', 'todo']) {
		const f = page.locator(fold(k));
		if (!(await f.count())) continue;
		await f.locator('> summary').click();
		const figs = await f.locator('.bd-fig').allInnerTexts();
		expect(
			figs.filter((t) => !t.replace(/^≈\s*/, '').startsWith(b.home)),
			`${k}: every row in ${b.home}`,
		).toEqual([]);
	}
	// a converted row says what the plan wrote, once opened
	const conv = page.locator(`${DASH} details.bd-row`, { hasText: '≈' }).first();
	if (await conv.count()) {
		await conv.locator('> summary').click();
		await expect(conv.locator('.bd-more')).toContainText(/In the plan|行程写的/);
	}
});

// any trip: By kind ranks the kinds, biggest first, each with a bar drawn as the whole is; the kinds add up to the
// view's totals (ADR-20261128-budget-paid-insurance, amended)
test('By kind ranks each kind of spend, biggest first, with a bar, adding up to the totals', async ({ page }) => {
	await openTrip(page, '#budget');
	const b = await tripBudget(page);
	const kinds = budgetByKind(b.rows, { rate: b.home ? b.cur.rate : 1, home: b.home });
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
