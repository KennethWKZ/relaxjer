// What changed since the data was written (ADR-20261129-autopilot; engine/src/app/06-notices.js): the autopilot's
// notices as a short line on a stop or a food option on its date and the whole notice, its source and when it was read
// on a tap; a place's hours that day, marked as that day's; an unconfirmed notice reads softer and says so; today's
// official warnings as a banner by the day's weather, the strongest setting its emphasis, and nothing on another day,
// with none in force or from a check a day old; the forecast's snow and wind; and the outside pages the group opens
// themselves. The first tests feed any trip that data the way the build ships it (window.NOTICES, WARNINGS, WX_LINKS,
// FORECAST); the Sapporo demo's own synthetic files are @demo.
import { test, expect, openTrip } from '../support/fixtures.mjs';
import { BAR, feedPage, isoIn, NOTICE, openDayFold, openStop, setStored, show, switchLang, VIEWS } from '../support/page.mjs';

/* global DAYS, PLACES, TRIP */

/** each day's date, forecast spot and whether it drives, with its first stop at each place (where a place's notice
 *  goes), and the trip's time zone */
const tripFacts = (page) =>
	page.evaluate(() => ({
		tz: TRIP.tz || 'UTC',
		days: DAYS.map((d) => {
			const seen = new Set();
			const stops = [];
			d.schedule.forEach((it, i) => {
				if (!it.place || seen.has(it.place)) return;
				seen.add(it.place);
				if (PLACES[it.place] && document.getElementById(`${d.id}-s${i}`)) stops.push({ sid: `${d.id}-s${i}`, place: it.place });
			});
			return {
				id: d.id,
				date: d.date,
				spot: d.forecastSpot || TRIP.forecastSpot || '',
				stops,
				drives: (d.route || []).some((l) => l[2] === 'driving'),
			};
		}),
	}));

const notice = (o) => ({ kind: 'notice', owner: true, by: 'agent', source: 'https://example.org/test/notice', ...o });
const reloaded = async (page) => {
	await page.reload();
	await expect(page.locator('#app [data-sec]').first()).toBeAttached();
};
/** a stop's row, tapped open the way a reader does */
const tapRow = (page, sid) => page.locator(`#${sid} > .stop-b > details.stop-x > summary`).click();

test('a notice is a mark at the end of its stop’s row on its date; a tap opens the whole notice, whose word it is, when it was read and its source', async ({
	page,
}) => {
	await openTrip(page);
	const t = await tripFacts(page);
	const day = t.days.find((d) => d.stops.length >= 2);
	test.skip(!day, 'this trip has no day with two places');
	const [a, b] = day.stops;
	const elsewhere = t.days.filter((d) => d.id !== day.id).flatMap((d) => d.stops.filter((s) => s.place === a.place));
	const text = ['测试：二楼整修，只开一楼', 'Test notice: upstairs shut for repairs, the ground floor is open'];
	await feedPage(page, { NOTICES: [notice({ id: 't1', date: day.date, place: a.place, text, checked: day.date })] });
	await reloaded(page);

	await show(page, `#${a.sid}`);
	const line = page.locator(NOTICE.line(a.sid));
	await expect(line).toBeVisible();
	// one round mark at the row's end, its words for a screen reader and a hover (2026-11-29: the cut sentence said
	// neither its kind nor all of it)
	await expect(line).toContainText(text[1]);
	await expect(line).toHaveAttribute('title', `Notice: ${text[1]}`);
	await expect(line).not.toHaveClass(/is-soft/);
	await expect(line).not.toContainText('Unconfirmed');
	const mark = await line.evaluate((e) => {
		const r = e.getBoundingClientRect();
		const name = e.parentElement.querySelector('.stop-name').getBoundingClientRect();
		return { h: r.height, beside: r.left >= name.right - 1, firstLine: r.top < name.top + 24 };
	});
	expect(mark.h, 'a small mark, not a line of text').toBeLessThanOrEqual(26);
	expect(mark.beside && mark.firstLine, 'beside the name’s first line, costing the row no line of its own').toBe(true);
	// a name long enough to be cut at two lines never hides the mark (release check, 2026-11-29)
	await page.locator(`#${a.sid} .stop-name`).evaluate((n) => {
		n.firstChild.textContent = 'A very long stop name that runs on and on past two lines on a phone held upright, and then some more';
	});
	await expect(line).toBeVisible();
	expect(
		await line.evaluate((e) => {
			const r = e.getBoundingClientRect();
			const s = e.closest('summary').getBoundingClientRect();
			return r.width > 0 && r.right <= s.right + 1 && r.top >= s.top && r.bottom <= s.bottom;
		}),
		'whole, inside its row',
	).toBe(true);
	await reloaded(page);
	await expect(page.locator(NOTICE.line(b.sid)), 'only on its own place').toHaveCount(0);
	for (const s of elsewhere) await expect(page.locator(NOTICE.line(s.sid)), 'only on its own date').toHaveCount(0);

	await tapRow(page, a.sid);
	const card = page.locator(NOTICE.card(a.sid));
	await expect(card).toBeVisible();
	await expect(card).toContainText(text[1]);
	await expect(card).toContainText('From the place or its official page');
	await expect(card).toContainText(/checked \d{1,2} [A-Z][a-z]{2}/);
	const src = card.locator('a.mlink');
	await expect(src).toHaveText(/Source: example\.org/);
	await expect(src).toHaveAttribute('href', 'https://example.org/test/notice');
	await expect(src, 'an outside page: it opens beside the trip').toHaveAttribute('target', '_blank');
	expect((await src.boundingBox()).height, 'a 44 px target').toBeGreaterThanOrEqual(44);
	await expect(line, 'opened, the mark steps aside for the card').toBeHidden();
	// the opened stop's actions: icons, each named for a screen reader and a hover; Show driver is the phone held up
	const acts = page.locator(`#${a.sid} .stop-acts .ibtn`);
	for (const b of await acts.all()) await expect(b).toHaveAttribute('title', /\S/);
	const driver = page.locator(`#${a.sid} .stop-acts [data-driver]`);
	if (await driver.count()) await expect(driver.locator('use')).toHaveAttribute('href', '#i-show');

	await switchLang(page, 'zh');
	await expect(page.locator(NOTICE.card(a.sid))).toContainText(text[0]);
	await expect(page.locator(NOTICE.card(a.sid))).toContainText('店家或官方公布');
});

test('an unconfirmed notice reads softer than the owner’s word, by its shape and its words, not only its colour', async ({ page }) => {
	await openTrip(page);
	const t = await tripFacts(page);
	const day = t.days.find((d) => d.stops.length >= 2);
	test.skip(!day, 'this trip has no day with two places');
	const [a, b] = day.stops;
	await feedPage(page, {
		NOTICES: [
			notice({ id: 'firm', date: day.date, place: a.place, text: ['测试：官方说的', 'Test: the place says so'], checked: day.date }),
			notice({
				id: 'soft',
				date: day.date,
				place: b.place,
				owner: false,
				text: ['测试：网上有人说', 'Test: someone online says so'],
				checked: day.date,
			}),
		],
	});
	await reloaded(page);
	await show(page, `#${a.sid}`);
	const look = (sid) =>
		page.locator(NOTICE.line(sid)).evaluate((e) => ({
			edge: getComputedStyle(e).borderTopStyle,
			mark: getComputedStyle(e.querySelector('svg')).color,
		}));
	const firm = await look(a.sid);
	const soft = await look(b.sid);
	expect(firm.edge, 'the owner’s word: a solid ring').toBe('solid');
	expect(soft.edge, 'unconfirmed: a dashed ring, its shape says it').toBe('dashed');
	expect(soft.mark, 'a quieter mark').not.toBe(firm.mark);
	await expect(page.locator(NOTICE.line(b.sid))).toContainText('Unconfirmed');
	await expect(page.locator(NOTICE.line(b.sid))).toHaveAttribute('title', /^Unconfirmed: /);
	await expect(page.locator(NOTICE.line(a.sid))).not.toContainText('Unconfirmed');

	await openStop(page, b.sid);
	const card = page.locator(NOTICE.card(b.sid));
	await expect(card).toHaveClass(/is-soft/);
	await expect(card).toContainText('Not confirmed by the place');
	expect(await card.evaluate((e) => getComputedStyle(e).borderTopStyle), 'a dashed edge: tentative').toBe('dashed');
});

/** a timed stop at a place that starts after every timed stop before it that day (so a few minutes before it, it is the
 *  card's Now or Next: two rows at one minute, say a landing and the queue after it, make the first one Next), with its
 *  day, date and start in minutes; its place's notices live in the first stop there that day */
const timedPlaceStop = (page) =>
	page.evaluate(() => {
		for (const d of DAYS) {
			const timed = d.schedule
				.map((it, i) => ({ it, i, li: document.getElementById(`${d.id}-s${i}`) }))
				.filter((x) => x.li && x.li.dataset.s != null);
			for (const [k, x] of timed.entries())
				if (k && timed.slice(0, k).every((y) => +y.li.dataset.s < +x.li.dataset.s) && x.it.place && PLACES[x.it.place] && !x.it._skip) {
					const first = d.schedule.findIndex((s) => s.place === x.it.place && !s._skip);
					return { day: d.id, date: d.date, place: x.it.place, sid: `${d.id}-s${x.i}`, holder: `${d.id}-s${first}`, s: +x.li.dataset.s };
				}
		}
		return null;
	});
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** the sheet a notice's strip opens over the page: the stop, the whole notice, and Open this stop to the stop itself */
async function sheetOpensStop(page, strip, s, text) {
	await strip.click();
	const sheet = page.locator(NOTICE.sheet);
	await expect(sheet).toBeVisible();
	await expect(sheet.locator('.ntc')).toContainText(text[1]);
	await expect(sheet).toContainText('From the place or its official page');
	await expect(sheet.locator('a.mlink'), 'its source, to open').toHaveAttribute('href', 'https://example.org/test/notice');
	const go = page.locator(NOTICE.sheetGo);
	await expect(go).toHaveText(/Open this stop/);
	await expect(go).toHaveAttribute('href', `#${s.holder}-ntc`);
	await go.click();
	await expect(sheet).toBeHidden();
	await expect(page.locator(NOTICE.card(s.holder))).toBeVisible();
	await expect(page.locator(`#${s.holder} details.stop-x`), 'the stop opened on it').toHaveJSProperty('open', true);
}

test('the Now card says a notice on the stop now or next on one tinted line led by its kind; a tap shows the whole of it over Today', async ({
	page,
}) => {
	await openTrip(page);
	const s = await timedPlaceStop(page);
	test.skip(!s, 'no timed stop at a place after a day’s first');
	const text = ['测试：今天缆车停驶', 'Test notice: the ropeway is not running today'];
	await feedPage(page, {
		NOTICES: [
			notice({ id: 'now1', date: s.date, place: s.place, text, checked: s.date }),
			// the same place on another day says nothing on this card
			notice({ id: 'now2', date: '2000-01-01', place: s.place, text: ['别的日子', 'Another day'], checked: s.date }),
		],
	});
	await setStored(page, { now: `${s.date} ${hm(Math.max(0, s.s - 5))}` });
	await expect(page.locator(`#now a[href="#${s.sid}"]`), 'five minutes before it, the stop is Now or Next').not.toHaveCount(0);
	const strip = page.locator(NOTICE.nowLine);
	await expect(strip, 'once on the card, even when now and next are at the same place').toHaveCount(1);
	await expect(strip).toBeVisible();
	await expect(strip.locator('.ntc-tag'), 'led by its kind, in words').toHaveText('Notice');
	await expect(strip).toContainText(text[1]);
	await expect(strip).not.toContainText('Another day');
	await expect(strip, 'on the page’s first draw nothing rings').not.toHaveClass(/is-new/);
	const box = await strip.evaluate((e) => {
		const r = e.getBoundingClientRect();
		const t = e.querySelector('.ntc-lt');
		const lh = parseFloat(getComputedStyle(t).lineHeight);
		return {
			h: r.height,
			inside: r.right <= e.closest('#now').getBoundingClientRect().right + 1,
			oneLine: t.getBoundingClientRect().height <= lh * 1.5,
			tint: getComputedStyle(e).backgroundColor !== getComputedStyle(e.closest('#now')).backgroundColor,
		};
	});
	expect(box.h, 'a 44 px target').toBeGreaterThanOrEqual(44);
	expect(box.inside, 'never wider than the card').toBe(true);
	expect(box.oneLine, 'one line on the glance layer').toBe(true);
	expect(box.tint, 'on its own tint').toBe(true);
	await sheetOpensStop(page, strip, s, text);

	// no notice that day: no strip
	await feedPage(page, { NOTICES: [] });
	await reloaded(page);
	await expect(page.locator(NOTICE.nowLine)).toHaveCount(0);
});

test('a closed day’s strip says Closed first, in the closed tint, and the strongest notice leads with +1 for the rest', async ({ page }) => {
	await openTrip(page);
	const s = await timedPlaceStop(page);
	test.skip(!s, 'no timed stop at a place after a day’s first');
	await feedPage(page, {
		NOTICES: [
			notice({ id: 'c0', date: s.date, place: s.place, text: ['只收现金', 'Cash only today'], checked: s.date }),
			notice({ id: 'c1', kind: 'closed', date: s.date, place: s.place, text: ['今天临时休息', 'Closed today for a private event'], checked: s.date }),
		],
	});
	await setStored(page, { now: `${s.date} ${hm(Math.max(0, s.s - 5))}` });
	const strip = page.locator(NOTICE.nowLine);
	await expect(strip).toHaveClass(/is-shut/);
	await expect(strip.locator('.ntc-tag')).toHaveText('Closed');
	await expect(strip).toContainText('Closed today for a private event');
	await expect(strip.locator('.ntc-more')).toHaveText('+1');
});

test('the Days list shows a notice’s strip under its stop, once a place, so it reads without opening the day; a tap shows the whole of it', async ({
	page,
}) => {
	await openTrip(page);
	test.skip(!(await page.locator(BAR.days).isVisible()), 'no Days list at this width');
	const s = await timedPlaceStop(page);
	test.skip(!s, 'no timed stop at a place after a day’s first');
	const text = ['测试：二楼整修，只开一楼', 'Test notice: upstairs shut for repairs, the ground floor is open'];
	await feedPage(page, { NOTICES: [notice({ id: 'dd1', date: s.date, place: s.place, text, checked: s.date })] });
	await reloaded(page);

	await page.locator(BAR.days).click();
	await openDayFold(page, s.day);
	const strip = page.locator(NOTICE.daysLine(s.day));
	await expect(strip, 'once a place that day').toHaveCount(1);
	await expect(strip).toBeVisible();
	await expect(strip.locator('.ntc-tag')).toHaveText('Notice');
	await expect(strip).toContainText(text[1]);
	expect((await strip.boundingBox()).height, 'a 44 px target').toBeGreaterThanOrEqual(44);
	expect(
		await strip.evaluate((e) => e.getBoundingClientRect().right <= e.closest('details').getBoundingClientRect().right + 1),
		'inside the list, never wider',
	).toBe(true);
	await sheetOpensStop(page, strip, s, text);
});

test('Today carries a dot while today has a notice this phone hasn’t read, on the bar’s 今天 or the rail’s Today; opening the stop or its sheet reads it', async ({
	page,
}) => {
	await openTrip(page);
	// a phone's bottom bar, else a desktop's rail
	const onBar = await page.locator(BAR.today).isVisible();
	const today = page.locator(onBar ? BAR.today : VIEWS.railToday);
	test.skip(!(await today.isVisible()), 'neither a bottom bar nor a rail at this width');
	const s = await timedPlaceStop(page);
	test.skip(!s, 'no timed stop at a place after a day’s first');
	const text = ['测试：今天缆车停驶', 'Test notice: the ropeway is not running today'];
	await feedPage(page, {
		NOTICES: [
			notice({ id: 'dot1', date: s.date, place: s.place, text, checked: s.date }),
			// another day's notice lights nothing today
			notice({ id: 'dot2', date: '2000-01-01', place: s.place, text: ['别的日子', 'Another day'], checked: s.date }),
		],
	});
	await setStored(page, { now: `${s.date} ${hm(Math.max(0, s.s - 5))}` });
	const dot = page.locator(onBar ? BAR.todayDot : VIEWS.railTodayDot);
	await expect(dot, 'unread today: the dot').toBeVisible();
	await expect(dot, 'its words, not only its colour').toHaveText('New notice');
	const box = await dot.boundingBox();
	const tab = await today.boundingBox();
	expect(box.x >= tab.x && box.x + box.width <= tab.x + tab.width && box.y >= tab.y - 1, 'on Today, not off it').toBe(true);

	// the stop opened: read, the dot goes, and stays gone after a reload (this phone's own)
	await show(page, `#${s.holder}`);
	await tapRow(page, s.holder);
	await expect(page.locator(NOTICE.card(s.holder))).toBeVisible();
	await expect(dot).toBeHidden();
	await reloaded(page);
	await expect(page.locator(NOTICE.nowLine), 'the notice itself stays').toHaveCount(1);
	await expect(dot).toBeHidden();

	// read nothing yet: the notice's sheet on the Now card reads it too (the stop shut first: a reload reopens what was
	// open, and an opened stop reads its notices)
	await show(page, `#${s.holder}`);
	if (await page.locator(`#${s.holder} details.stop-x`).evaluate((d) => d.open)) await tapRow(page, s.holder);
	await setStored(page, { ntcRead: [] });
	await expect(dot).toBeVisible();
	// the reload kept the reader on the day they were in: the dot's Today is the way back to the Now card
	await today.click();
	await expect(page.locator(NOTICE.nowLine)).toBeVisible();
	await page.locator(NOTICE.nowLine).click();
	await expect(page.locator(NOTICE.sheet)).toBeVisible();
	await expect(dot).toBeHidden();
});

test('a notice of a place’s hours shows them as that day’s, on the row and in the opened stop', async ({ page }) => {
	await openTrip(page);
	const t = await tripFacts(page);
	const day = t.days.find((d) => d.stops.length);
	const [a] = day.stops;
	await feedPage(page, {
		NOTICES: [
			notice({
				id: 'hrs',
				date: day.date,
				place: a.place,
				kind: 'hours',
				hours: ['10:00–15:00', '10:00–15:00'],
				text: ['测试：提早关门', 'Test: closes early'],
				checked: day.date,
			}),
		],
	});
	await reloaded(page);
	await show(page, `#${a.sid}`);
	const line = page.locator(NOTICE.line(a.sid));
	await expect(line, 'read out with the mark').toContainText('That day 10:00–15:00');
	await expect(line).toHaveAttribute('title', /^Hours changed: That day 10:00–15:00 · /);
	await expect(line.locator('svg use')).toHaveAttribute('href', '#i-clock');
	await tapRow(page, a.sid);
	await expect(page.locator(`${NOTICE.card(a.sid)} .ntc-h`)).toHaveText(/That day\s*10:00–15:00/);
});

test.describe('today’s official warnings, by the day’s weather', () => {
	const ADVISORY = { code: '15', zh: '强风注意报', ja: '強風注意報', en: 'Strong wind advisory', level: 'advisory' };
	const WARNING = { code: '06', zh: '大雪警报', ja: '大雪警報', en: 'Heavy snow warning', level: 'warning' };
	const EMERGENCY = { code: '32', zh: '暴风雪特别警报', ja: '暴風雪特別警報', en: 'Blizzard emergency warning', level: 'emergency' };

	/** the first two days with a forecast spot, the warnings checked at 09:30 on the first, the clock at `now` */
	async function atDay(page, list, now = '10:00', dayIndex = 0) {
		await openTrip(page);
		const t = await tripFacts(page);
		const days = t.days.filter((d) => d.spot);
		test.skip(days.length < 2, 'this trip has no forecast spot for two days');
		const [d1] = days;
		const spots = Object.fromEntries(days.map((d) => [d.spot, list]));
		await feedPage(page, { WARNINGS: { checked: isoIn(t.tz, `${d1.date} 09:30`), reported: isoIn(t.tz, `${d1.date} 09:20`), spots } });
		const at = days[dayIndex];
		await setStored(page, { now: `${at.date} ${now}` });
		return days;
	}

	test('on today: one line, the strongest first, who issued it and when it was checked; a tap lists each one', async ({ page }) => {
		const [d1, d2] = await atDay(page, [ADVISORY, WARNING]);
		const banner = page.locator(NOTICE.warn(d1.id));
		await expect(banner).toHaveCount(1);
		await expect(banner).toHaveAttribute('data-warn', 'warning');
		const sum = page.locator(NOTICE.warnSum(d1.id));
		await show(page, sum);
		await expect(sum).toContainText('Heavy snow warning');
		await expect(sum).toContainText('+1');
		await expect(sum).toContainText('· 09:30');
		expect((await sum.boundingBox()).height, 'a 44 px target').toBeGreaterThanOrEqual(44);
		await sum.click();
		await expect(page.locator(NOTICE.warnRows(d1.id))).toHaveCount(2);
		await expect(page.locator(NOTICE.warnRows(d1.id)).first()).toContainText('Heavy snow warning');
		// opened, the summary only counts them: the body names each one and who checked them when, said once
		await expect(sum.locator('.wx-warn-o')).toBeVisible();
		await expect(sum.locator('.wx-warn-o')).toHaveText('2 in force now');
		await expect(sum.locator('.wx-warn-t')).toBeHidden();
		await expect(sum.locator('.wx-warn-by')).toBeHidden();
		await expect(page.locator(NOTICE.warn(d1.id)).locator('.wx-warn-body')).toContainText('checked 09:30');
		await expect(banner).toContainText('stays here until the page next updates');
		await expect(page.locator(NOTICE.warn(d2.id)), 'another day: nothing').toHaveCount(0);
	});

	test('the strongest sets the emphasis: an emergency is a solid bar', async ({ page }) => {
		const [d1] = await atDay(page, [ADVISORY, EMERGENCY]);
		await expect(page.locator(NOTICE.warn(d1.id))).toHaveAttribute('data-warn', 'emergency');
		const emergency = await page.locator(NOTICE.warnSum(d1.id)).evaluate((e) => getComputedStyle(e).backgroundColor);
		expect(emergency, 'the alarm red, the same in both themes').toBe('rgb(179, 38, 30)');
	});

	test('none in force, or a check a day old: nothing at all', async ({ page }) => {
		const [d1] = await atDay(page, []);
		await expect(page.locator('details.wx-warn')).toHaveCount(0);
		await expect(page.locator(`#${d1.id}`)).toBeAttached();
		// the next day, the same file is 24 h old: a warning lifted since may still be in it
		const days = await atDay(page, [WARNING], '10:00', 1);
		await expect(page.locator(NOTICE.warn(days[1].id))).toHaveCount(0);
		await expect(page.locator('details.wx-warn')).toHaveCount(0);
	});
});

test("the day's weather says its snow and wind when they're worth a word, and the Weather view credits each source", async ({ page }) => {
	await openTrip(page);
	const t = await tripFacts(page);
	const days = t.days.filter((d) => d.spot);
	test.skip(days.length < 2, 'this trip has no forecast spot for two days');
	const [d1, d2] = days;
	const day = (o) => ({ tmin: -6, tmax: -1, rain: 70, mm: 5, code: 73, ...o });
	await feedPage(page, {
		FORECAST: {
			checked: d1.date,
			source: 'tenki.jp',
			days: {
				[d1.date]: { [d1.spot]: day({ snow: 12.4, wind: 9.6, src: 'tenki' }) },
				[d2.date]: { [d2.spot]: day({ snow: 0.4, wind: 7.2, rain: null }) },
			},
		},
	});
	await reloaded(page);
	await expect(page.locator(NOTICE.snow(d1.id)).first()).toHaveText('snow 12 cm');
	await expect(page.locator(NOTICE.wind(d1.id)).first()).toHaveText('wind 10 m/s');
	await expect(page.locator(NOTICE.snow(d2.id)), 'under 1 cm: nothing').toHaveCount(0);
	await expect(page.locator(NOTICE.wind(d2.id)), 'under 8 m/s: nothing').toHaveCount(0);
	// below zero: real minus signs and a word between the ends, never "-6--1°" or a dash between two minus signs; a
	// model with no rain chance prints none
	await expect(page.getByText('\u22126°\u00a0to\u00a0\u22121°').first()).toBeAttached();
	expect(await page.locator('body').innerHTML(), 'no hyphen-run range, no "null%"').not.toMatch(/-6--1°|\u2212\d+\u2009–|null%/);
	await switchLang(page, 'zh');
	await expect(page.getByText('\u22126°\u00a0至\u00a0\u22121°').first()).toBeAttached();
	await expect(page.locator(NOTICE.snow(d1.id)).first()).toHaveText('降雪 12 cm');
	await expect(page.locator(NOTICE.wind(d1.id)).first()).toHaveText('风 10 m/s');
	await switchLang(page, 'en');
	const credit = page.locator(NOTICE.fcCredit);
	test.skip(!(await credit.count()), 'this trip has no Weather view');
	await expect(credit).toHaveAttribute('data-fc-src', 'tenki.jp Open-Meteo');
	await expect(credit).toContainText('tenki.jp, and Open-Meteo where it has no day');
	await expect(credit, 'Open-Meteo’s licence asks for its credit').toContainText('Open-Meteo.com, CC BY 4.0');
});

test('the forecast says how old it is: the time on the day of its check, then "yesterday"', async ({ page }) => {
	await openTrip(page);
	const t = await tripFacts(page);
	const days = t.days.filter((d) => d.spot);
	test.skip(days.length < 2, 'this trip has no forecast spot for two days');
	const [d1, d2] = days;
	const day = { tmin: 1, tmax: 6, rain: 20, mm: 0, code: 2 };
	await feedPage(page, {
		FORECAST: {
			checked: d1.date,
			at: isoIn(t.tz, `${d1.date} 05:30`),
			source: 'open-meteo',
			days: { [d1.date]: { [d1.spot]: day }, [d2.date]: { [d2.spot]: day } },
		},
	});
	await setStored(page, { now: `${d1.date} 10:00` });
	await expect(page.locator(NOTICE.age(d1.id)).first()).toHaveText('checked 05:30');
	await expect(page.locator(NOTICE.age(d1.id)).first()).toHaveAttribute('data-fc-age', 'today');
	await switchLang(page, 'zh');
	await expect(page.locator(NOTICE.age(d1.id)).first()).toHaveText('05:30 查');
	await switchLang(page, 'en');
	// the next day with no new check: the refresh stopped, and the line says so
	await setStored(page, { now: `${d2.date} 10:00` });
	await expect(page.locator(NOTICE.age(d2.id)).first()).toHaveText('checked yesterday');
	await expect(page.locator(NOTICE.age(d2.id)).first()).toHaveAttribute('data-fc-age', 'yesterday');
});

test('the outside pages: the day’s forecast on its weather, a place’s own on its stop, the roads with a drive', async ({ page }) => {
	await openTrip(page);
	const t = await tripFacts(page);
	const day = t.days.find((d) => d.spot && d.stops.length >= 2);
	test.skip(!day, 'this trip has no day with a forecast spot and two places');
	const [a, b] = day.stops;
	const drive = t.days.find((d) => d.drives);
	const still = t.days.find((d) => !d.drives && d.id !== day.id);
	await feedPage(page, {
		WX_LINKS: {
			[day.spot]: 'https://example.org/test/forecast',
			[a.place]: 'https://example.org/test/place',
			roads: 'https://example.org/test/roads',
		},
	});
	await reloaded(page);
	const fc = page.locator(NOTICE.dayWxLink(day.id)).first();
	await show(page, fc);
	await expect(fc).toHaveAttribute('href', 'https://example.org/test/forecast');
	await expect(fc).toHaveAttribute('target', '_blank');
	await expect(fc).toContainText('Full forecast');
	await expect(fc, 'named by where it goes').toContainText('example.org');
	expect((await fc.boundingBox()).height, 'a 44 px target').toBeGreaterThanOrEqual(44);

	await openStop(page, a.sid);
	const here = page.locator(NOTICE.stopWx(a.sid));
	await expect(here).toHaveAttribute('href', 'https://example.org/test/place');
	await expect(here).toHaveAttribute('target', '_blank');
	await expect(here).toContainText('Weather here');
	await openStop(page, b.sid);
	await expect(page.locator(NOTICE.stopWx(b.sid)), 'only the place with a page').toHaveCount(0);

	if (drive) {
		const roads = await show(page, `dialog#${drive.id}-p-route ${NOTICE.roadsRoute}`);
		await expect(roads).toHaveAttribute('href', 'https://example.org/test/roads');
		await expect(roads).toContainText('Road conditions');
	}
	if (still) await expect(page.locator(`dialog#${still.id}-p-route ${NOTICE.roadsRoute}`), 'no drive: no roads').toHaveCount(0);
});

test.describe("the Sapporo demo's notices, warnings and links", { tag: '@demo' }, () => {
	test.skip(!!(process.env.TRIP_DIR || process.env.LEGACY_ENGINE_DIR), 'the Sapporo demo, on this engine');
	test.use({ tripNow: null }); // its own demo clock: Day 3 at 10:35, in the visitor's own year

	const open = async (page, hash = '') => {
		await page.goto(`/trip-demo-sapporo.html${hash}`);
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
	};
	/** Day 3's morning is behind the demo's clock, folded into "N done": open it, as a reader does to look back */
	const showDone = async (page) => {
		const btn = page.locator('#d3 .stop-fold [data-fold="d3"]');
		await show(page, btn);
		if (await page.locator('#d3 .sched.folded').count()) await btn.click();
		await expect(page.locator('#d3 .sched.folded')).toHaveCount(0);
	};

	test("Day 3, today in the demo, has JMA's heavy snow warning by its weather, and Today's band too; Day 4 none", async ({ page }) => {
		await open(page, '#d3');
		const sum = page.locator(NOTICE.warnSum('d3'));
		await expect(sum).toBeVisible();
		await expect(page.locator(NOTICE.warn('d3'))).toHaveAttribute('data-warn', 'warning');
		await expect(sum).toContainText('Heavy snow warning');
		await expect(sum).toContainText('JMA · 10:00');
		await sum.click();
		await expect(page.locator(NOTICE.warnRows('d3'))).toHaveText([/Heavy snow warning\s*大雪警報/, /Strong wind advisory\s*強風注意報/]);
		await expect(page.locator(NOTICE.warnRows('d3')).first().locator('[lang="ja"]')).toHaveText('大雪警報');
		await expect(page.locator(NOTICE.warn('d3'))).toContainText('Japan Meteorological Agency 気象庁');
		await expect(page.locator(`${NOTICE.warn('d3')} a.mlink`)).toHaveAttribute('href', /^https:\/\/www\.jma\.go\.jp\//);
		// under the forecast it's about, before what to wear
		const order = await page.locator(NOTICE.warn('d3')).evaluate((w) => {
			const band = w.closest('[data-band]');
			const all = [...band.querySelectorAll('.wx-line, details.wx-warn')];
			return all.map((e) => (e.matches('details') ? 'warn' : e.querySelector('.wx-wear') ? 'wear' : 'forecast'));
		});
		expect(order).toEqual(['forecast', 'warn', 'wear']);
		await expect(page.locator('#top details.wx-warn'), "today's, on Today").toHaveCount(1);
		await expect(page.locator(NOTICE.warn('d4'))).toHaveCount(0);
		await switchLang(page, 'zh');
		await expect(page.locator(NOTICE.warnSum('d3'))).toContainText('大雪警报');
		await expect(page.locator(NOTICE.warnSum('d3'))).toContainText('气象厅 · 10:00');
	});

	test("a notice on a stop, an unconfirmed one, a meal option's, a place's hours that day and a closed day's reason", async ({ page }) => {
		await open(page, '#d3');
		// the ski hill: unconfirmed, and only on the first of its four stops that day
		await expect(page.locator('#d3 li.stop[data-place="teine"] .stop-ntc')).toHaveCount(1);
		await showDone(page);
		await show(page, '#d3-s1');
		const hill = page.locator(NOTICE.line('d3-s1'));
		await expect(hill).toContainText('Unconfirmed');
		await expect(hill).toContainText('summit lift');
		await expect(hill).toHaveClass(/is-soft/);
		// dinner by Odori: the owner's word
		const odori = page.locator('#d3 li.stop[data-place="odori"] .stop-ntc');
		await expect(odori).toContainText('Snow sculptures');
		await expect(odori).not.toHaveClass(/is-soft/);
		// lunch at the lodge: its option's line in the opened stop, which opens the option's card with the notice dated
		await openStop(page, 'd3-s4');
		const meal = page.locator(NOTICE.mealLines('d3-s4'));
		await expect(meal).toHaveCount(1);
		await expect(meal).toContainText('Demo Lodge Canteen');
		await expect(meal).toContainText('Cash only');
		await meal.click();
		const card = page.locator(NOTICE.foodCard);
		await expect(card).toBeVisible();
		await expect(card.locator('.ntc')).toContainText(/\d{1,2} Feb\s*Cash only: the card reader is down/);
		await page.keyboard.press('Escape');
		// Shiroi Koibito Park on Day 4: that day's hours
		await expect(page.locator('#d4 li.stop[data-place="shiroi"] .stop-ntc')).toContainText('That day 10:00–16:00');
		// the music box museum on Day 2: shut that day, with its reason beside it
		await expect(page.locator('#d2 li.stop[data-place="music"] .stop-shut')).toContainText(/Closed that day\s*·\s*Booked for a private event/);
		// the soup curry on Day 4: off the day's dinner, its reason under the meal
		const curry = await page.evaluate(() => {
			const li = [...document.querySelectorAll('#d4 li.stop')].pop();
			return li && li.id;
		});
		await openStop(page, curry);
		// its name carries the Japanese one after it (the native layer)
		await expect(page.locator(NOTICE.mealLines(curry))).toContainText(/Demo Soup Curry \(示範スープカレー\)\s*Closed\s*Staff holiday/);
	});

	test("the drive's roads page, the ski hill's own weather and the day's forecast page", async ({ page }) => {
		await open(page, '#d3');
		await expect(page.locator('#d3 a.wx-go')).toHaveAttribute('href', 'https://example.org/demo-weather/sapporo-hourly');
		await showDone(page);
		await openStop(page, 'd3-s1');
		await expect(page.locator(NOTICE.stopWx('d3-s1'))).toHaveAttribute('href', 'https://example.org/demo-weather/teine-summit');
		await openStop(page, 'd5-s1');
		const fold = page.locator('#d5-s1 .stop-dstops').first();
		await fold.locator('.sn-tog').click();
		await expect(page.locator(NOTICE.roadsFold('d5-s1')).first()).toHaveAttribute('href', 'https://example.org/demo-roads/hokkaido');
		const route = await show(page, `dialog#d5-p-route ${NOTICE.roadsRoute}`);
		await expect(route).toHaveAttribute('href', 'https://example.org/demo-roads/hokkaido');
	});

	test("the notices and the warnings' check move into the visitor's year with the trip", async ({ page }) => {
		await open(page);
		const moved = await page.evaluate(() => ({
			notices: window.NOTICES.every((n) => DAYS.some((d) => d.date === n.date)),
			checked: window.WARNINGS.checked.slice(0, 10) === DAYS[2].date,
		}));
		expect(moved).toEqual({ notices: true, checked: true });
	});
});
