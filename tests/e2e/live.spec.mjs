// Live trip data (ADR-20261129-live-trip-data): what the scheduled refresh sends through group sync reaches an open page
// at once, through the test server's stand-in database, sealed by the refresh's own writer (scripts/autopilot/live.mjs):
// a notice shows as its mark on its stop and goes when it's cleared, a closure on the owner's word shuts today's stop
// and says so, a fresher forecast and a new warning show on the day's weather with a message, nothing of it counts as
// a group member's change, and a page that can no longer reach the database keeps what it last got.
import { test, expect } from '../support/fixtures.mjs';
import { isoIn, NOTICE, setStored, show } from '../support/page.mjs';
import { endSync, freshDatabase, hasSyncPage, joinSpace, openSync, sendLive, skipWelcome } from '../support/sync.mjs';

/* global DAYS, PLACES, TRIP */

/** a day with a stop at a place, its first such stop, its forecast spot, and the trip's time zone */
const firstStopDay = (page) =>
	page.evaluate(() => {
		for (const d of DAYS)
			for (const [i, it] of d.schedule.entries())
				if (it.place && PLACES[it.place] && document.getElementById(`${d.id}-s${i}`))
					return {
						id: d.id,
						date: d.date,
						spot: d.forecastSpot || TRIP.forecastSpot || '',
						sid: `${d.id}-s${i}`,
						place: it.place,
						tz: TRIP.tz || 'UTC',
					};
		return null;
	});
const notice = (day, o = {}) => ({
	id: `agent:${day.place}:${day.date}:notice`,
	kind: 'notice',
	date: day.date,
	place: day.place,
	text: ['测试：实时通知', 'Test: a live notice from the refresh'],
	source: 'https://example.org/test/live',
	owner: true,
	checked: day.date,
	by: 'agent',
	...o,
});

test.describe('live trip data through group sync', () => {
	test.skip(() => !hasSyncPage(), 'the legacy engine has no group sync');
	let day;
	test.beforeEach(async ({ page, context, request }, testInfo) => {
		await freshDatabase(request, testInfo);
		await joinSpace(context, testInfo);
		await skipWelcome(context);
		await openSync(page);
		day = await firstStopDay(page);
		test.skip(!day, 'this trip has no stop at a place');
		await setStored(page, { now: `${day.date} 08:00` });
	});

	test('a notice the refresh sends shows on its stop at once, and goes when it’s cleared', async ({ page, request }, testInfo) => {
		const n = notice(day);
		await sendLive(request, testInfo, [[`ntc:${n.id}`, n]]);
		const mark = page.locator(NOTICE.line(day.sid));
		await expect(mark).toBeAttached();
		await show(page, `#${day.sid}`);
		await expect(mark).toBeVisible();
		await expect(mark).toHaveAttribute('title', `Notice: ${n.text[1]}`);
		await expect(page.locator('#syncAway'), 'not a group member’s change').toHaveCount(0);
		await sendLive(request, testInfo, [[`ntc:${n.id}`, null]]);
		await expect(mark).toHaveCount(0);
		// a later run's records keep it cleared (the phone keeps every record it got, not only the last batch)
		await sendLive(request, testInfo, [['fcat', { checked: day.date, at: null, source: 'tenki.jp' }]]);
		await page.waitForTimeout(1500);
		await expect(mark).toHaveCount(0);
	});

	test('a notice the refresh sends on the stop now or next rings once on the Now card; drawn again, it doesn’t', async ({
		page,
		request,
	}, testInfo) => {
		// the clock a few minutes before the stop, so it's Now or Next on the card
		const at = await page.locator(`#${day.sid}`).getAttribute('data-s');
		test.skip(at == null, 'the stop has no time of its own');
		const m = Math.max(0, +at - 5);
		await setStored(page, { now: `${day.date} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` });
		await expect(page.locator(`#now a[href="#${day.sid}"]`)).not.toHaveCount(0);
		await expect(page.locator(NOTICE.nowLine)).toHaveCount(0);
		const n = notice(day);
		await sendLive(request, testInfo, [[`ntc:${n.id}`, n]]);
		const strip = page.locator(NOTICE.nowLine);
		await expect(strip).toBeVisible();
		await expect(strip, 'new since the card was drawn: it rings').toHaveClass(/is-new/);
		await page.reload();
		await expect(strip).toBeVisible();
		await expect(strip, 'the page drawn again: it stays, and doesn’t ring').not.toHaveClass(/is-new/);
	});

	test('a closure on the owner’s word shuts today’s stop and says so; cleared, the stop opens again', async ({ page, request }, testInfo) => {
		const n = notice(day, {
			id: `agent:${day.place}:${day.date}:closed`,
			kind: 'closed',
			text: ['测试：今天休息', 'Test: closed for a private event'],
		});
		await sendLive(request, testInfo, [[`ntc:${n.id}`, n]]);
		await expect(page.locator('#toast')).toContainText('Closed today');
		await expect(page.locator(NOTICE.shutWhy(day.sid))).toContainText('closed for a private event');
		await sendLive(request, testInfo, [[`ntc:${n.id}`, null]]);
		await expect(page.locator(NOTICE.shutWhy(day.sid))).toHaveCount(0);
	});

	test('a fresher forecast and a new warning show on the day’s weather, the warning with a message', async ({ page, request }, testInfo) => {
		test.skip(!day.spot, 'this trip has no forecast spot');
		await sendLive(request, testInfo, [
			['fcat', { checked: day.date, at: isoIn(day.tz, `${day.date} 07:30`), source: 'tenki.jp' }],
			[`fc:${day.date}`, { [day.spot]: { tmin: -6, tmax: -1, rain: 70, mm: 5, code: 73, snow: 12.4, wind: 9.6 } }],
		]);
		await expect(page.locator(NOTICE.snow(day.id)).first()).toHaveText('snow 12 cm');
		await expect(page.locator(NOTICE.age(day.id)).first()).toHaveText('checked 07:30');
		await sendLive(request, testInfo, [
			[
				'warn',
				{
					checked: isoIn(day.tz, `${day.date} 07:45`),
					reported: null,
					spots: { [day.spot]: [{ code: '06', zh: '大雪警报', ja: '大雪警報', en: 'Heavy snow warning', level: 'warning' }] },
				},
			],
		]);
		await expect(page.locator('#toast')).toContainText('Weather warning: Heavy snow warning');
		await expect(page.locator(NOTICE.warn(day.id))).toHaveAttribute('data-warn', 'warning');
		// the first batch is still there: a new batch adds to what the phone has (release check, 2026-11-30)
		await expect(page.locator(NOTICE.snow(day.id)).first()).toHaveText('snow 12 cm');
		await page.reload();
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
		await expect(page.locator(NOTICE.snow(day.id)).first(), 'and kept across a reload').toHaveText('snow 12 cm');
		await expect(page.locator(NOTICE.warn(day.id))).toHaveAttribute('data-warn', 'warning');
	});

	test('a page that can no longer reach the database keeps what it last got', async ({ page, request }, testInfo) => {
		const n = notice(day);
		await sendLive(request, testInfo, [[`ntc:${n.id}`, n]]);
		await expect(page.locator(NOTICE.line(day.sid))).toBeAttached();
		await endSync(request, testInfo); // the records are gone from the database, and it answers nothing more
		await page.reload();
		await expect(page.locator('#app [data-sec]').first()).toBeAttached();
		await show(page, `#${day.sid}`);
		await expect(page.locator(NOTICE.line(day.sid)), 'kept on the phone').toBeVisible();
	});
});
