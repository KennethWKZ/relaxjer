// Unit tests for the engine's pure modules (engine/src/core). Expected values are what the page showed before the logic
// was pulled out of app.js, so these pin today's behaviour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Time from '../../engine/src/core/time.mjs';
import * as Money from '../../engine/src/core/money.mjs';
import * as Plan from '../../engine/src/core/plan.mjs';
import * as Wrap from '../../engine/src/core/wrap.mjs';
import * as Fit from '../../engine/src/core/fit.mjs';
import * as Sky from '../../engine/src/core/sky.mjs';
import * as Way from '../../engine/src/core/way.mjs';
import * as Wish from '../../engine/src/core/wish.mjs';
import * as Rating from '../../engine/src/core/rating.mjs';
import * as Refill from '../../engine/src/core/refill.mjs';
import * as Tax from '../../engine/src/core/tax.mjs';
import * as Drives from '../../engine/src/core/drives.mjs';
import * as Opening from '../../engine/src/core/opening.mjs';
import * as Reach from '../../engine/src/core/reach.mjs';
import * as Chart from '../../engine/src/core/chart.mjs';
import * as Notice from '../../engine/src/core/notice.mjs';

test('Chart: an axis keeps its top near the largest bar, in round steps', () => {
	assert.deepEqual(Chart.axis(460), { top: 600, marks: [0, 150, 300, 450, 600] }, 'RM 460: not an axis to 800');
	assert.deepEqual(Chart.axis(3600), { top: 4000, marks: [0, 1000, 2000, 3000, 4000] });
	assert.deepEqual(Chart.axis(1300), { top: 1600, marks: [0, 400, 800, 1200, 1600] });
	assert.equal(Chart.axis(0).top > 0, true, 'nothing to show still draws an axis');
	for (const m of [7, 95, 460, 999, 2400, 57900]) assert.ok(Chart.axis(m).top >= m && Chart.axis(m).top <= m * 1.6, `${m}`);
});

test('Time: clock parsing and formatting', () => {
	assert.equal(Time.clockMinutes('09:05'), 545);
	assert.equal(Time.clockMinutes('9:05'), 545);
	assert.equal(Time.clockMinutes('~09:05'), null); // exact HH:MM only
	assert.equal(Time.hm(1460), '00:20'); // an after-midnight flight
	assert.equal(Time.hm(-30), '23:30');
	assert.deepEqual(Time.timesIn('10:00–11:30'), { s: 600, e: 690 });
	assert.deepEqual(Time.timesIn('~18:30'), { s: 1110, e: null });
	assert.deepEqual(Time.timesIn('After the show'), { s: null, e: null });
});

test('Money: a budget tallies what was paid (in the home currency) and what is still to come', () => {
	const rows = [
		{ label: ['机票', 'Flights'], min: 4200, max: 4200, cur: 'home', paid: '2026-12-02', via: 'AirAsia MOVE' },
		{ label: ['酒店', 'Hotel'], min: 2350, max: 2350, cur: 'RM', paid: '2026-11-24' }, // the home code works as 'home'
		{
			label: ['包车', 'Charter'],
			parts: [
				{ amt: 1560, paid: '2027-02-20' }, // the deposit, in the trip's currency
				{ amt: 3900 }, // the balance, on the day
			],
		},
		[['吃饭', 'Meals'], 'NT$7,800–15,600', 7800, 15600],
		{ label: ['加购行李', 'Extra baggage'], tbd: true },
	];
	const t = Money.budgetTally(rows, { rate: 7.8, home: 'RM' });
	assert.equal(t.paid, 4200 + 2350 + 200); // 1,560 / 7.8
	assert.equal(t.paidApprox, true, 'the deposit was converted');
	assert.deepEqual(t.todo, [500 + 1000, 500 + 2000]); // the balance and the meals, converted
	assert.equal(t.todoApprox, true);
	assert.equal(t.paidItems.length, 3);
	assert.equal(t.todoItems.length, 2);
	assert.equal(t.tbdItems.length, 1, 'a row with no price is listed');
	// and never counted
	assert.deepEqual(Money.budgetTally([{ label: ['x', 'x'], tbd: true }], { rate: 7.8, home: 'RM' }).todo, [0, 0]);
	// home-currency payments alone are exact
	assert.equal(Money.budgetTally(rows.slice(0, 2), { rate: 7.8, home: 'RM' }).paidApprox, false);
	// a trip without a home currency keeps its own figures
	assert.deepEqual(Money.budgetTally([[['a', 'a'], 'x', 100, 200]]).todo, [100, 200]);
	// in the trip's currency (the phone reads it): the home currency's payments times the rate, marked converted
	const tt = Money.budgetTally(rows, { rate: 7.8, home: 'RM', inTrip: true });
	assert.equal(Math.round(tt.paid), Math.round((4200 + 2350) * 7.8 + 1560));
	assert.equal(tt.paidApprox, true, 'the flights were converted');
	assert.deepEqual(tt.todo, [3900 + 7800, 3900 + 15600], 'the trip-currency rows as written');
	assert.equal(tt.todoApprox, false);
});

test('Money: a budget row for part of the group, read from its label', () => {
	// how many of the group it's for (truthy), else 0
	assert.equal(Money.forPart(['滑雪课（四人）', 'Ski lesson (four of us)'], 6), 4);
	assert.equal(Money.forPart(['包车', 'Charter for 4'], 6), 4);
	assert.equal(Money.forPart(['温泉（两人）', 'Onsen (two of us)'], 6), 2);
	assert.equal(Money.forPart(['机票（来回）', 'Flights, return'], 6), 0);
	assert.equal(Money.forPart(['门票', 'Tickets for 5'], 5), 0, 'the whole group is not a part of it');
	// a span or a seat count isn't part of the group (step 3 re-audit M2)
	assert.equal(Money.forPart('Parking for 2 hours', 6), 0, 'hours');
	assert.equal(Money.forPart('Charter for 3 days', 6), 0, 'days');
	assert.equal(Money.forPart('包车（12人座）', 6), 0, 'a 12-seater');
	assert.equal(Money.forPart('十二人', 6), 0, 'twelve, not two');
	// what a thing holds, not who it's for (step 4 re-audit L1)
	assert.equal(Money.forPart('Parking, for 2-hour stays', 6), 0, 'a hyphenated span');
	assert.equal(Money.forPart('for 2-hour parking', 6), 0, 'a hyphenated span first');
	assert.equal(Money.forPart('Hotel for 3 rooms', 6), 0, 'rooms');
	assert.equal(Money.forPart('Museum for 2 tickets', 6), 0, 'tickets');
	assert.equal(Money.forPart('Hotel 2人房', 6), 0, 'a room for two');
	assert.equal(Money.forPart('三人间', 6), 0, 'a three-bed room');
	assert.equal(Money.forPart('火锅 4人份', 6), 0, 'a portion for four');
	assert.equal(Money.forPart('一人一份', 6), 0, 'one portion each');
	assert.equal(Money.forPart('5人乘车', 6), 0, "a ride's load");
	// still part of the group
	assert.equal(Money.forPart('9人座车 for 5 of us', 6), 5, 'a 9-seater for five of us');
	assert.equal(Money.forPart('Tour for 3 people', 6), 3);
	assert.equal(Money.forPart('Ferry for 2 adults', 6), 2);
	assert.equal(Money.forPart('滑雪课（四人）', 6), 4);
	assert.equal(Money.forPart('Lesson for 4', 6), 4);
	assert.equal(Money.forPart('Lesson for 4 people', 6), 4);
	assert.equal(Money.forPart('Onsen (four of us)', 6), 4);
	assert.equal(Money.forPart('温泉（4人）', 6), 4);
});

test("Plan: a day's one-line name falls back to the first place of its route and how many", () => {
	assert.equal(Plan.shortFromTitle('猫空缆车 → 音乐会', 'zh'), '猫空缆车等2处');
	assert.equal(Plan.shortFromTitle('Dihua Street → free shopping → airport', 'en'), 'Dihua Street +2 more');
	assert.equal(Plan.shortFromTitle('Free day', 'en'), 'Free day'); // no route: the title is its own name
	assert.equal(Plan.shortFromTitle('  ', 'zh'), '');
});

test('Plan: a repeated hint is full the first time, one line after, and gone once dismissed', () => {
	assert.equal(Plan.hintForm(undefined, false), 'full'); // never shown on this phone
	assert.equal(Plan.hintForm('seen', true), 'full'); // shown in full in this page view: a redraw keeps it so
	assert.equal(Plan.hintForm('seen', false), 'line'); // a later page view
	assert.equal(Plan.hintForm('gone', false), 'gone'); // its ✕
	assert.equal(Plan.hintForm('gone', true), 'gone'); // put away in this very view
});

test('Time: dates and labels', () => {
	assert.equal(Time.dayNumber('2027-03-14') - Time.dayNumber('2027-03-13'), 1);
	assert.equal(Time.addDays('2027-02-28', 1), '2027-03-01');
	assert.equal(Time.addDays('2027-03-01', -1), '2027-02-28');
	assert.equal(Time.dateLabel('2027-03-13', 'en', ['六', 'Sat']), 'Sat 13 Mar');
	assert.equal(Time.dateLabel('2027-03-13', 'zh', ['六', 'Sat']), '3月13日 周六');
	assert.equal(Time.dateLabel('2027-03-18', 'en'), '18 Mar');
	assert.equal(Time.shortDate('2027-03-19', 'en'), '19 Mar');
	assert.equal(Time.compactDate('2027-03-13', 'zh', ['六', 'Sat']), '3/13 周六');
	assert.equal(Time.compactDate('2027-03-13', 'en', ['六', 'Sat']), 'Sat 13 Mar');
	assert.equal(Time.compactDate('2027-11-07', 'zh'), '11/7');
	assert.equal(Time.shortDate('2027-03-19', 'zh'), '3/19');
	assert.equal(Time.rangeLabel('2027-03-13', '2027-03-19', 'en'), '13–19 Mar');
	assert.equal(Time.rangeLabel('2027-03-13', '2027-03-19', 'zh'), '3.13–3.19');
	assert.equal(Time.rangeLabel('2027-03-30', '2027-04-02', 'en'), '30 Mar – 2 Apr');
	// one day in the same form (the insurance sheet's one-day cover beside a week's: re-audit 2 L7)
	assert.equal(Time.rangeLabel('2027-03-16', '2027-03-16', 'en'), '16 Mar');
	assert.equal(Time.rangeLabel('2027-03-16', '2027-03-16', 'zh'), '3.16');
});

test('Time: weekday index, Monday first', () => {
	assert.deepEqual(['2027-03-13', '2027-03-15', '2027-03-18', '2027-03-21'].map(Time.weekdayIndex), [5, 0, 3, 6]); // Sat, Mon, Thu, Sun
});

test('Time: ordinals', () => {
	assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30].map(Time.ordinal), [
		'1st',
		'2nd',
		'3rd',
		'4th',
		'11th',
		'12th',
		'13th',
		'21st',
		'22nd',
		'23rd',
		'30th',
	]);
});

test('Time: now in the destination, not on the phone', () => {
	const at = new Date('2027-03-13T17:30:00Z'); // 01:30 next day in Taipei
	assert.deepEqual(Time.nowIn('Asia/Taipei', at), { date: '2027-03-14', mins: 90 });
	// the live demo's clock opens at its set moment and runs on, across midnight too
	assert.deepEqual(Time.demoNow('2027-03-15 10:05', 0), { date: '2027-03-15', mins: 605 });
	assert.deepEqual(Time.demoNow('2027-03-15 10:05', 30 * 6e4 + 59e3), { date: '2027-03-15', mins: 635 });
	assert.deepEqual(Time.demoNow('2027-03-15 23:50', 20 * 6e4), { date: '2027-03-16', mins: 10 });
	assert.deepEqual(Time.demoNow('2027-03-15 10:05', -5e3), { date: '2027-03-15', mins: 605 }, 'a clock set back never runs it backwards');
	// the live demo moves into the visitor's year by whole weeks: the same weekday, the nearest date
	assert.equal(Time.demoShift('2027-03-13', '2027-10-02'), 0);
	assert.equal(Time.demoShift('2027-03-13', '2026-10-02'), -364);
	for (const [today, start] of [
		['2028-06-01', '2028-03-11'],
		['2029-01-01', '2029-03-10'],
		['2031-12-31', '2031-03-15'],
		['2032-02-29', '2032-03-13'],
	]) {
		const n = Time.demoShift('2027-03-13', today);
		assert.equal(n % 7, 0, `${today}: whole weeks`);
		assert.equal(Time.addDays('2027-03-13', n), start, `${today}: lands on ${start}`);
		assert.equal(Time.weekdayIndex(Time.addDays('2027-03-13', n)), Time.weekdayIndex('2027-03-13'), `${today}: still a Saturday`);
	}
	assert.equal(
		Time.shiftDates('due 2027-03-10, checked 2027-03-01 · at 2027-03-15 10:05 · data from 2026-09-30', 364, '2026-11-13', '2027-07-17'),
		'due 2028-03-08, checked 2028-02-28 · at 2028-03-13 10:05 · data from 2026-09-30',
		'trip-season dates move; a date outside the season (a source) stays',
	);
	assert.equal(Time.shiftDates('2027-03-10', 0, '2027-01-01', '2027-12-31'), '2027-03-10');
	assert.equal(
		Time.shiftDates('2027-03-10T01:00:00.000Z · 2027-03-10T10:00:00+09:00 · 20270310', 364, '2026-11-13', '2027-07-17'),
		'2028-03-08T01:00:00.000Z · 2028-03-08T10:00:00+09:00 · 20270310',
		'a moment moves with its date; digits that are no date stay',
	);
	assert.deepEqual(Time.nowIn('Asia/Tokyo', at), { date: '2027-03-14', mins: 150 });
	// each zone keeps its own formatter: asking for one zone never answers in the last one asked
	assert.deepEqual(Time.nowIn('Asia/Taipei', at), { date: '2027-03-14', mins: 90 });
	assert.deepEqual(Time.nowIn('UTC', at), { date: '2027-03-13', mins: 1050 });
	assert.deepEqual(Time.nowIn('Asia/Tokyo', at), { date: '2027-03-14', mins: 150 });
});

test('Money: shares and group markers', () => {
	assert.equal(Money.share(1500, 5), 300);
	assert.equal(Money.share(2250, 5), 450);
	assert.equal(Money.share(1000, 4), 250);
	assert.deepEqual(Money.groupWord(5), ['五人', 'for 5']);
	assert.deepEqual(Money.groupWord(4), ['四人', 'for 4']);
	assert.deepEqual(Money.amountsIn('about **NT$1,200–1,800** each', 'NT$'), [1200, 1800]);
	assert.deepEqual(Money.amountsIn('¥3,000 for 4', '¥'), [3000, 3000]);
	assert.equal(Money.amountsIn('no money here', 'NT$'), null);
});

test('Money: group figures are found, bold or not, and only once', () => {
	const re = () => Money.groupFigureRe('NT$', 5);
	const find = (s) => [...s.matchAll(re())].map((m) => [m[1], m[2], m[3] || null, m[4]]);
	assert.deepEqual(find('NT$1,500–2,250 for 5'), [['NT$1,500–2,250', '1,500', '2,250', ' for 5']]);
	assert.deepEqual(find('NT$800 / 五人'), [['NT$800', '800', null, ' / 五人']]);
	assert.deepEqual(find('NT$600 each, **NT$3,000** for 5'), [['**NT$3,000**', '3,000', null, ' for 5']]);
	assert.deepEqual(find('NT$1,000 for 5 (NT$200 each)'), []); // already shows its share
	assert.deepEqual(find('NT$1,000 for 4'), []); // a different group size
	assert.deepEqual([...'¥8,000 for 4'.matchAll(Money.groupFigureRe('¥', 4))].length, 1);
});

test('Money: a share the text already states is not repeated', () => {
	assert.equal(Money.statesShare('NT$600 each, **NT$3,000** for 5', 'NT$', 3000, 3000, 5), true);
	assert.equal(Money.statesShare('每人 NT$600，五人 **NT$3,000**', 'NT$', 3000, 3000, 5), true);
	assert.equal(Money.statesShare('NT$300–400 each; NT$1,500–2,000 for 5', 'NT$', 1500, 2000, 5), true);
	assert.equal(Money.statesShare('Tickets NT$1,200 for 5', 'NT$', 1200, 1200, 5), false);
	assert.equal(Money.statesShare('NT$6,000 each; dinner NT$3,000 for 5', 'NT$', 3000, 3000, 5), false); // another figure
	assert.equal(Money.statesShare('NT$1,001 for 5', 'NT$', 1001, 1001, 5), false);
});

test('Money: the home-currency line', () => {
	assert.equal(Money.homeText(160, 160, 7.8, 'RM'), '≈ RM 21');
	assert.equal(Money.homeText(1200, 1800, 7.8, 'RM'), '≈ RM 150–230');
	assert.equal(Money.homeText(3000, 3000, 20, 'SGD'), '≈ SGD 150');
	// a range whose ends round to the same figure is one figure
	assert.equal(Money.homeText(160, 162, 7.8, 'RM'), '≈ RM 21');
	assert.equal(Money.homeAmount(1200, 1800, 7.8, 'RM'), 'RM 150–230');
});

test('Money: converted figures claim no more precision than a rate gives', () => {
	assert.equal(Money.roundHome(0), 0);
	assert.equal(Money.roundHome(0.257), 0.3); // one significant figure under 1
	assert.equal(Money.roundHome(0.026), 0.03);
	assert.equal(Money.roundHome(25.6), 26); // whole under 100
	assert.equal(Money.roundHome(2571), 2570); // to 10 under 10,000
	assert.equal(Money.roundHome(27585), 27600); // three significant figures above
	assert.equal(Money.roundHome(509090), 509000);
	assert.equal(Money.homeAmount(10, 10, 38.97, 'RM'), 'RM 0.3');
	assert.equal(Money.homeAmount(781000, 1075000, 38.97, 'RM'), 'RM 20,000–27,600');
});

test("Money: the glance layer's one number is each person's share of the range's middle", () => {
	assert.equal(Money.glanceShare(23900, 29900, 6), 4480); // ¥3,980–4,980 each → about ¥4,480
	assert.equal(Money.glanceShare(3000, 4500, 5), 750);
	assert.equal(Money.glanceShare(500, 500, 5), 100); // a single figure stays itself
	assert.equal(Money.glanceShare(60000, 90000, 2), 37500); // three significant figures above 10,000
	assert.equal(Money.glanceShare(100, 50, 5), 0); // a range that runs backwards says nothing
	assert.equal(Money.glanceShare(100, 200, 0), 0);
});

test('Money: which trips can show their figures in the home currency', () => {
	assert.equal(Money.canSwitch({ sym: '¥', home: 'RM', rate: 38.97 }), true);
	assert.equal(Money.canSwitch({ sym: 'NT$', home: 'NT$', rate: 1 }), false); // the same currency
	assert.equal(Money.canSwitch({ sym: '¥', rate: 1 }), false); // no home currency
	assert.equal(Money.canSwitch({ sym: '¥', home: 'RM', rate: 0 }), false);
	assert.equal(Money.canSwitch(undefined), false);
});

test('Money: amounts in a text, found and converted', () => {
	const home = (t, sym = '¥', rate = 40, h = 'RM') => Money.toHome(t, sym, rate, h);
	// Chinese and English text, commas, decimals, ranges kept as ranges, ≈ added only where nothing says "rough" yet
	assert.equal(home('每人 ¥1,000'), '每人 ≈ RM 25');
	assert.equal(home('门票 ¥2,000，晚餐另计'), '门票 ≈ RM 50，晚餐另计');
	assert.equal(home('≈ ¥56,000–90,000'), '≈ RM 1,400–2,250');
	assert.equal(home('约 ¥4,000–6,000 / 四人'), '约 RM 100–150 / 四人');
	assert.equal(home('about ¥4,000–6,000 each'), 'about RM 100–150 each');
	assert.equal(home('~¥15,000 for 4'), '~RM 380 for 4');
	assert.equal(home('Bus ¥3.5k, taxi ¥1.2万'), 'Bus ≈ RM 88, taxi ≈ RM 300');
	assert.equal(home('¥1,000~¥2,000, ¥500-800'), '≈ RM 25–50, ≈ RM 13–20');
	assert.equal(home('¥3,000+ before tax'), '≈ RM 75+ before tax');
	assert.equal(home('**¥7,200** / 四人'), '**≈ RM 180** / 四人');
	assert.equal(home('约 **¥7,200**'), '约 **RM 180**');
	assert.equal(home('Free (¥0)'), 'Free (RM 0)');
	// another symbol: NT$, with its own rate
	assert.equal(home('NT$400–600 a car', 'NT$', 7.8), '≈ RM 51–77 a car');
	assert.equal(home('门票每人 NT$600，NT$3,000 / 五人', 'NT$', 7.8), '门票每人 ≈ RM 77，≈ RM 380 / 五人');
	// the writer's own home-currency note isn't repeated once the figure is in the home currency
	assert.equal(home('¥60,000（≈ RM 1,540），另问'), '≈ RM 1,500，另问');
	assert.equal(home('¥60,000 (≈ RM 1,540); ask'), '≈ RM 1,500; ask');
	// never converted: other currencies, a symbol glued to letters, times, distances, counts, a symbol with no number
	assert.equal(home('约 USD 500（≈ RM 2,100）'), '约 USD 500（≈ RM 2,100）');
	assert.equal(home('CN¥100, JP¥100'), 'CN¥100, JP¥100');
	assert.equal(home('NT$400', '$', 3.4, 'S$'), 'NT$400');
	assert.equal(home('S$50 or $50', '$', 3.4, 'S$'), 'S$50 or ≈ S$ 15');
	assert.equal(home('10:30–11:00, 5 km, 4人, 搜索：温泉、¥、拉面'), '10:30–11:00, 5 km, 4人, 搜索：温泉、¥、拉面');
	assert.equal(home('RM 2,000 / 四人'), 'RM 2,000 / 四人');
	// "¥1,000-3人" isn't a range: the figure alone converts
	assert.equal(home('¥1,000-3人'), '≈ RM 25-3人');
});

test('Money: each amount handed over with what it says', () => {
	const seen = [];
	const out = Money.mapAmounts('约 ¥1,000–2,000 / 4, ¥300 (≈ RM 8)', '¥', (a) => (seen.push(a), '#'), 'RM');
	assert.equal(out, '约 # / 4, #'); // the words before a figure stay; only the figure is handed over
	assert.deepEqual(seen, [
		{ text: '¥1,000–2,000', lo: 1000, hi: 2000, approx: true, plus: false, note: '' },
		{ text: '¥300', lo: 300, hi: 300, approx: false, plus: false, note: ' (≈ RM 8)' },
	]);
	// without a home currency, a bracket after a figure is the text's own
	assert.equal(
		Money.mapAmounts('¥300 (≈ RM 8)', '¥', () => '#'),
		'# (≈ RM 8)',
	);
});

test('Plan: flight-tied times', () => {
	assert.equal(Plan.depMinutes(20), 1460); // 00:20 take-off counts as the next day
	assert.equal(Plan.depMinutes(22 * 60), 1320);
	// landing 13:30 (810): +65..+110, and an item that is never before 18:30
	assert.deepEqual(Plan.relMinutes({ arr: [65, 110] }, 810, 1485, false), { a: 875, b: 920 });
	assert.deepEqual(Plan.relMinutes({ arr: [245], min: 1110 }, 810, 1485, false), { a: 1110, b: null });
	// take-off 00:45 (1485): 305 min before, on the evening before; on the take-off day itself the clock is a day on
	assert.deepEqual(Plan.relMinutes({ dep: [-305] }, 810, 1485, false), { a: 1180, b: null });
	assert.deepEqual(Plan.relMinutes({ dep: [0] }, 810, 1485, true), { a: 45, b: null });
	assert.deepEqual(Plan.relMinutes({ dep: [null, -440] }, 810, 1485, false), { a: null, b: 1045 });
});

test('Plan: a push-back stops at the next fixed time', () => {
	const fixed = [1150, 1170]; // 19:10 and 19:30 are fixed
	const pushes = [{ from: 870, min: 60 }];
	assert.equal(Plan.shiftAt(fixed, 660, pushes), 0, 'before the push');
	assert.equal(Plan.shiftAt(fixed, 870, pushes), 60);
	assert.equal(Plan.shiftAt(fixed, 1080, pushes), 60);
	assert.equal(Plan.shiftAt(fixed, 1200, pushes), 0, 'after a fixed time');
	assert.equal(Plan.shiftAt(fixed, 1080, [...pushes, { from: 900, min: 15 }]), 75, 'pushes add up');
	assert.deepEqual(Plan.validPushes([{ from: 870, min: 30 }, { from: null, min: 5 }, { from: 900, min: 0 }, null]), [{ from: 870, min: 30 }]);
	assert.equal(Plan.validPushes('junk').length, 0);
});

test('Plan: an added stop near a fixed time', () => {
	const fixed = [
		{ s: 1150, e: null, id: 'meet' },
		{ s: 1170, e: 1260, id: 'concert' },
	];
	assert.equal(Plan.nearFixed(1140, fixed)?.id, 'meet'); // 19:00, 10 min before 19:10
	assert.equal(Plan.nearFixed(1100, fixed), null); // 18:20 is 50 min before 19:10, outside the 45-min window
	assert.equal(Plan.nearFixed(1240, fixed)?.id, 'concert'); // during it
	assert.equal(Plan.nearFixed(900, fixed), null);
});

test('Plan: an added stop slots in by time; an untimed last row (back to the hotel) stays last', () => {
	const day = [
		{ s: 600, e: 690 }, // 10:00–11:30
		{ s: 960, e: 1170 }, // 16:00–19:30
		{ s: null, e: null }, // Evening: back to the hotel
	];
	assert.equal(Plan.slotFor(day, 1020), 2, '17:00: inside the 16:00–19:30 block, before going back');
	assert.equal(Plan.slotFor(day, 1230), 2, '20:30: still before the untimed last row');
	assert.equal(Plan.slotFor(day, 480), 0, '08:00: first');
	assert.equal(Plan.slotFor(day, 960), 2, 'a tie goes after the row that starts then');
	const middle = [
		{ s: 600, e: 720 },
		{ s: null, e: null },
		{ s: 900, e: null },
	]; // 10:00–12:00, Lunch, 15:00
	assert.equal(Plan.slotFor(middle, 690), 1, 'an untimed row in the middle starts when the row before ends');
	assert.equal(Plan.slotFor(middle, 750), 2);
	assert.equal(Plan.slotFor([{ s: 600, e: null }], 700), 1, 'after the last timed row: at the end');
});

test('Plan: "+" under a stop suggests a time that lands right after it', () => {
	assert.equal(Plan.gapTime(960, 1170, null), 1170, 'the end of 16:00–19:30');
	assert.equal(Plan.gapTime(600, 690, 690), 675, 'ends when the next starts: just before it');
	assert.equal(Plan.gapTime(600, null, 615), 607, 'very close: between the two');
	assert.equal(Plan.gapTime(null, null, 600), 570, 'no time of its own: before the next');
	assert.equal(Plan.gapTime(null, null, null), null);
	assert.equal(Plan.gapTime(1410, null, null), 1425, 'never past 23:45');
	const rows = Plan.effectiveRows([
		{ s: 960, e: 1170 },
		{ s: null, e: null },
	]);
	assert.deepEqual(rows[1], { s: 1170, e: null, closes: true }, 'an untimed last row starts when the one before ends, and closes the day');
	assert.equal(Plan.effectiveRows([{ s: null, e: null }])[0].closes, false, 'a day with no times at all has no closing row');
	assert.equal(
		Plan.slotFor(
			[
				{ s: null, e: null },
				{ s: null, e: null },
			],
			600,
		),
		2,
		'and its added stops go at the end',
	);
});

test('Plan: the last day runs past midnight, and stops after the late check-in still slot before the flight', () => {
	const last = [
		{ s: 660, e: null },
		{ s: 1255, e: 1285 },
		{ s: 45, e: null },
	]; // 11:00, 20:55–21:25, 00:45
	assert.deepEqual(
		Plan.onOneClock(last).map((r) => r.s),
		[660, 1255, 1485],
	);
	assert.equal(Plan.slotFor(last, 1290), 2, '21:30: after the check-in, before the 00:45 flight');
	assert.equal(Plan.slotFor(last, 15), 2, '00:15: after midnight, still before the flight');
	assert.equal(Plan.minuteOn(last, 420), 420, '07:00 stays morning');
	assert.equal(Plan.minuteOn(last, 60), 1500);
	assert.equal(Plan.onOneClock([{ s: 1380, e: 60 }])[0].e, 1500, 'an end before its start is the next morning');
});

test('Plan: a "+" only where a stop can go right after: not before a row that starts at the same minute', () => {
	assert.deepEqual(
		Plan.roomAfter([
			{ s: 630, e: null }, // 10:30 Arrive in Tamsui
			{ s: 630, e: 735 }, // 10:30–12:15 Old Street
			{ s: 735, e: 810 }, // 12:15–13:30 Lunch
			{ s: null, e: null }, // Evening: back to the hotel
		]),
		[false, true, true, false],
	);
});

test('Plan: day roles come from the trip, any length', () => {
	const days = (n) => Array.from({ length: n }, (_, i) => ({ id: `d${i + 1}`, date: `2027-03-${String(13 + i).padStart(2, '0')}` }));
	// an after-midnight take-off: the group leaves on the evening before; the last day holds only the flight
	assert.deepEqual(Plan.dayRoles(days(7), { dep: '00:45', date: '2027-03-19' }), { arrive: 'd1', leave: 'd6', flight: 'd7', free: 'd6' });
	assert.deepEqual(Plan.dayRoles(days(4), { dep: '00:45', date: '2027-03-16' }), { arrive: 'd1', leave: 'd3', flight: 'd4', free: 'd3' });
	// an evening flight: the last day is both the airport evening and the flight
	assert.deepEqual(Plan.dayRoles(days(3), { dep: '21:10', date: '2027-03-15' }), { arrive: 'd1', leave: 'd3', flight: null, free: 'd3' });
	// the free-time day is whichever day the data marks
	const marked = days(5).map((d) => (d.id === 'd2' ? { ...d, freeFrom: '14:00' } : d));
	assert.equal(Plan.dayRoles(marked, { dep: '10:00', date: '2027-03-17' }).free, 'd2');
});

test('Plan: one hotel for the trip, or one per night', () => {
	const days = ['d1', 'd2', 'd3', 'd4'].map((id) => ({ id }));
	assert.deepEqual(Plan.hotelsByDay(days), { d1: 'hotel', d2: 'hotel', d3: 'hotel', d4: 'hotel' });
	assert.deepEqual(Plan.hotelsByDay(days, 'inn'), { d1: 'inn', d2: 'inn', d3: 'inn', d4: 'inn' });
	// moving on night 3: the new hotel from then on, the leave day keeps where the bags are
	days[2].hotel = 'onsen';
	assert.deepEqual(Plan.hotelsByDay(days, 'inn'), { d1: 'inn', d2: 'inn', d3: 'onsen', d4: 'onsen' });
});

test('Plan: a stop’s kind is read with a ride first, and no bare 饭 or 去', () => {
	const k = Plan.stopKind;
	// 饭店 is a hotel, not a meal: back at the hotel is the bed, a taxi back to it a ride
	assert.equal(k('回饭店休息', 'Back to the hotel to rest', { hotel: true }), 'bed');
	assert.equal(k('坐出租车回饭店', 'Taxi back to the hotel', { hotel: true }), 'car');
	assert.equal(k('出发去机场', 'Leave for the airport', { hotel: true, rideMode: 'train' }), 'train');
	assert.equal(k('出发去机场', 'Leave for the airport', { hotel: true }), 'route');
	// a meal still reads as a meal, at the hotel too, and 去 doesn't make 去吃饭 a ride
	assert.equal(k('酒店早餐', 'Breakfast at the hotel', { hotel: true }), 'food');
	assert.equal(k('去吃牛肉面', 'Go for beef noodles', { rideMode: 'car' }), 'food');
	assert.equal(k('午饭', 'Lunch'), 'food');
	// a named vehicle says its kind; the city's own metro name too
	assert.equal(k('机场捷运直达车到 A1', 'Airport MRT express to A1'), 'train');
	assert.equal(k('捷运到中正纪念堂', 'MRT to the memorial hall', { metro: ['捷运', 'MRT'] }), 'train');
	assert.equal(k('包车在酒店门口接', 'Charter pickup at the hotel door', { hotel: true }), 'car');
	assert.equal(k('搭巴士上山', 'Bus up the hill'), 'bus');
	// a move is a ride only on a leg the route rides, else on the way; a bare 去 says nothing
	assert.equal(k('到九份', 'Up to Jiufen', { rideMode: 'bus' }), 'bus');
	assert.equal(k('到九份', 'Up to Jiufen'), 'route');
	assert.equal(k('去看夜景', 'Night view'), 'sight');
	assert.equal(k('步行到河边', 'Walk to the river', { rideMode: 'car' }), 'walk');
	// a booked stop at a terminal is the flight; shopping is the bag; the rest is a sight
	assert.equal(k('起飞', 'Take off', { terminal: true, booked: true }), 'plane');
	assert.equal(k('逛街买伴手礼', 'Shop for gifts'), 'bag');
	assert.equal(k('故宫博物院', 'Palace Museum'), 'sight');
	assert.equal(k('午后自由', 'Free afternoon', { mealHere: true }), 'food');
});

test('Plan: an added stop’s time is checked against getting there and getting on', () => {
	// a shop in Ximending at 17:00, during 16:00–19:30 there: reached from 16:00, a 6-min walk: fine
	const shop = Plan.legCheck({ at: 1020, from: { start: 960, end: 1170 }, go: { walk: 6, taxi: 12 }, next: null });
	assert.deepEqual([shop.best.mode, shop.short, shop.tight], ['walk', 0, false]);
	// 19:35 at a place 40 min away by MRT, 25 by taxi, after 16:00–19:30: earliest 19:55, 20 min short
	const far = Plan.legCheck({ at: 1175, from: { start: 960, end: 1170 }, go: { walk: 90, taxi: 25, mrt: 40 }, next: null });
	assert.deepEqual([far.best.mode, far.earliest, far.short], ['taxi', 1195, 20]);
	// the 20:00 show is 30 min on from there: leave by 19:30, so a 19:45 stop can't make it
	const show = Plan.legCheck({ at: 1185, from: null, go: null, next: 1200, onward: { walk: 50, taxi: 30 } });
	assert.deepEqual([show.leaveBy, show.tight, show.onBest.mode], [1170, true, 'taxi']);
	assert.equal(Plan.legCheck({ at: 600, from: null, go: null, next: null }).best, null, 'nothing to check against');
	assert.equal(Plan.legCheck({ at: 1170, from: { start: 960, end: 1170 }, go: { walk: 4 } }).short, 0, 'a few minutes short: no word');
});

test('Wrap: a number range or a phone number stays on one line', () => {
	const k = (s) => Wrap.keepRanges(s).replace(/<span class="rng">(.*?)<\/span>/g, '[$1]');
	assert.equal(k('NT$110–150 each'), 'NT$[110–150 each]'); // a short unit goes with it
	assert.equal(k('约60–75分钟'), '约[60–75分钟]');
	assert.equal(k('Mon–Fri 08:00–23:00'), 'Mon–Fri [08:00–23:00]'); // days are words, not numbers
	assert.equal(k('runs 09/30–11/14'), 'runs [09/30–11/14]');
	assert.equal(k('60–75 minutes'), '[60–75] minutes'); // a long word stays free
	assert.equal(k('Tel 02-2629-6860.'), 'Tel [02-2629-6860].');
	assert.equal(k('from 2026-09-30, 6-7 min'), 'from [2026-09-30], [6-7 min]');
	assert.equal(k('免费收惊（11:20-18:30）'), '免费收惊（[11:20-18:30]）'); // a plain hyphen between times
	assert.equal(k('105巷4-9號4-8號'), '105巷[4-9]號[4-8號]'); // a unit runs only to the next number
	assert.equal(k('Tel +886 2 2557 5379.'), 'Tel [+886 2 2557 5379].'); // spaced, after a country code
	assert.equal(k('WhatsApp +886 981 521 124 or Line'), 'WhatsApp [+886 981 521 124] or Line');
	assert.equal(k('also +60 3-1234 5678'), 'also [+60 3-1234 5678]'); // a space, then hyphens, after a country code
	assert.equal(k('call (02)2536-4459 or (02) 2883 9684'), 'call [(02)2536-4459] or [(02) 2883 9684]'); // an area code in brackets
	assert.equal(k('3 cars 2 hours, room 12 3'), '3 cars 2 hours, room 12 3'); // spaced digits alone stay free
	assert.equal(k('D3 at 19:00, A1 B1'), 'D3 at 19:00, A1 B1'); // a lone time or code: nothing to keep together
	assert.equal(k('a &amp; b, &#39;x&#39;'), 'a &amp; b, &#39;x&#39;'); // escaped entities are left alone
});

test("Plan: a stored route leg's times only while it still joins the same stops", () => {
	const legs = {
		'd3:1': { min: 14, from: 'canal', to: 'street', mode: 'walking' },
		'd3:2': { min: 20, from: 'street', to: 'museum', mode: 'walking' },
		'd2:0': { min: 9 }, // stored before the refresh recorded the ends
	};
	assert.equal(Plan.storedLeg(legs, 'd3', 1, ['canal', 'street', 'walking']).min, 14);
	// the day was reordered: position 2 now joins other stops, so no time rather than another leg's
	assert.equal(Plan.storedLeg(legs, 'd3', 2, ['station', 'market', 'walking']), null);
	assert.equal(Plan.storedLeg(legs, 'd3', 1, ['canal', 'street', 'driving']), null); // same stops, another way
	// a stop before it was removed or added: the same two stops, the same way, at another position of the day keep their time
	assert.equal(Plan.storedLeg(legs, 'd3', 0, ['street', 'museum', 'walking']).min, 20);
	assert.equal(Plan.storedLeg(legs, 'd3', 3, ['canal', 'street', 'walking']).min, 14);
	assert.equal(Plan.storedLeg(legs, 'd4', 1, ['street', 'museum', 'walking']), null); // never another day's
	assert.equal(Plan.storedLeg(legs, 'd2', 0, ['a', 'b', 'transit']).min, 9);
	assert.equal(Plan.storedLeg(legs, 'd4', 0, ['a', 'b', 'transit']), null);
	assert.equal(Plan.storedLeg(undefined, 'd1', 0, ['a', 'b', 'walking']), null);
	// a leg Google can't time (a train in Japan): the trip's own minutes, only while Google has none for it
	assert.deepEqual(Plan.storedLeg(undefined, 'd1', 0, ['a', 'b', 'transit', 90]), { min: 90, own: true });
	assert.deepEqual(Plan.storedLeg({}, 'd1', 0, ['a', 'b', 'transit', '10:00', 37]), { min: 37, own: true });
	assert.equal(Plan.storedLeg(legs, 'd2', 0, ['a', 'b', 'transit', 40]).min, 9); // Google's time wins
	assert.equal(Plan.storedLeg({}, 'd1', 0, ['a', 'b', 'driving', '16:55']), null); // an 'HH:MM' is not minutes
});

// a decide option's own route (ADR-20261127-decide-option-route) keeps its legs under `<day>:<k>:<i>`, apart from the day's
test("Plan: a decide option's stored legs and the day's never stand in for each other", () => {
	assert.equal(Plan.legScope('d3'), 'd3');
	assert.equal(Plan.legScope('d3', 'b'), 'd3:b');
	const legs = {
		'd3:0': { min: 30, from: 'hotel', to: 'falls', mode: 'driving' },
		'd3:b:0': { min: 25, from: 'hotel', to: 'lake', mode: 'driving' },
		'd3:b:1': { min: 12, from: 'lake', to: 'pond', mode: 'driving' },
		'd3:1:0': { min: 8, from: 'falls', to: 'pond', mode: 'walking' }, // an option whose k is a digit
	};
	const opt = (k) => Plan.legScope('d3', k);
	assert.equal(Plan.storedLeg(legs, opt('b'), 1, ['lake', 'pond', 'driving']).min, 12);
	assert.equal(Plan.storedLeg(legs, opt('b'), 0, ['lake', 'pond', 'driving']).min, 12); // a leg moved within the option
	// the day never takes an option's leg, at its position or by its ends
	assert.equal(Plan.storedLeg(legs, 'd3', 1, ['lake', 'pond', 'driving']), null);
	assert.equal(Plan.storedLeg(legs, 'd3', 2, ['falls', 'pond', 'walking']), null);
	// an option never takes the day's leg, nor another option's
	assert.equal(Plan.storedLeg(legs, opt('a'), 0, ['hotel', 'falls', 'driving']), null);
	assert.equal(Plan.storedLeg(legs, opt('a'), 0, ['hotel', 'lake', 'driving']), null);
	assert.equal(Plan.storedLeg(legs, opt('1'), 0, ['falls', 'pond', 'walking']).min, 8);
	assert.equal(Plan.storedLeg(legs, opt('1'), 1, ['hotel', 'falls', 'driving']), null); // 'd3:1' is the day's second leg
	assert.equal(Plan.storedLeg(legs, 'd3', 0, ['hotel', 'falls', 'driving']).min, 30);
	// the trip's own minutes work the same on an option's leg
	assert.deepEqual(Plan.storedLeg(legs, opt('c'), 0, ['pond', 'inn', 'transit', '10:00', 20]), { min: 20, own: true });
});

// a made-up city on a grid: 0.01° of latitude is about 1.1 km
const at = (dLat, dLng = 0) => ({ lat: 35 + dLat, lng: 139 + dLng });
const PLACE = at(0);

test('Fit: distance bands and the room after a stop', () => {
	assert.ok(Math.abs(Fit.distKm(at(0), at(0.01)) - 1.112) < 0.01);
	assert.equal(Fit.band(0.5), 0); // a short walk
	assert.equal(Fit.band(0.7), 0);
	assert.equal(Fit.band(2), 1); // a short ride
	assert.equal(Fit.band(7.9), 2);
	assert.equal(Fit.band(12), Fit.BANDS.length); // far
	// 10:00–12:00, next timed stop 14:00: two free hours
	assert.equal(Fit.freeAfter(600, 720, [540, 600, 840]), 120);
	// no end counts an hour; nothing timed after it runs to the evening
	assert.equal(Fit.freeAfter(1080, null, [600, 1080]), Fit.DAY_END - 1140);
	assert.equal(Fit.freeAfter(1290, 1320, []), 0); // already past the evening
	assert.equal(Fit.freeAfter(null, null, [600]), null);
});

test('Fit: each day measured from its nearest stop, hotels and past stops left out', () => {
	const days = [
		{
			id: 'd1',
			stops: [
				{ ...at(0.002), hotel: true },
				{ ...at(0.05), name: 'far' },
			],
		},
		{
			id: 'd2',
			stops: [
				{ ...at(0.004), name: 'near', room: 30 },
				{ ...at(0.02), name: 'mid' },
			],
		},
		{
			id: 'd3',
			stops: [
				{ ...at(0.001), past: true },
				{ ...at(0.03), name: 'later' },
			],
		},
		{ id: 'd4', stops: [{ lat: null, lng: null, name: 'no position' }] },
	];
	const { rows } = Fit.fitDays(PLACE, days);
	assert.deepEqual(
		rows.map((r) => [r.id, r.stop.name]),
		[
			['d2', 'near'],
			['d3', 'later'],
			['d1', 'far'],
		],
		'nearest first; a day with nothing to measure from is left out',
	);
});

test('Fit: the best day is the nearest band, then room after the stop, then the nearer', () => {
	const day = (id, dLat, extra = {}, stop = {}) => ({ id, stops: [{ ...at(dLat), ...stop }], ...extra });
	// both a short walk away: the one with two free hours after its stop beats the one 200 m nearer without
	let f = Fit.fitDays(PLACE, [day('d1', 0.002, {}, { room: 20 }), day('d2', 0.004, {}, { room: 120 })]);
	assert.equal(f.best.id, 'd2');
	assert.equal(f.best.roomy, true);
	// a short walk without room still beats a ride with room
	f = Fit.fitDays(PLACE, [day('d1', 0.003, {}, { room: 0 }), day('d2', 0.02, {}, { room: 200 })]);
	assert.equal(f.best.id, 'd1');
	// free time counts as room; a crowded day (four added stops) has none
	f = Fit.fitDays(PLACE, [day('d1', 0.002, { crowded: true }, { room: 300 }), day('d2', 0.005, {}, { free: true })]);
	assert.equal(f.best.id, 'd2');
	// same band, same room: the nearer
	f = Fit.fitDays(PLACE, [day('d1', 0.005), day('d2', 0.003)]);
	assert.equal(f.best.id, 'd2');
});

test('Fit: closed, already planned and past days are listed but never suggested; far is flagged', () => {
	const f = Fit.fitDays(PLACE, [
		{ id: 'd1', closed: true, stops: [at(0.001)] },
		{ id: 'd2', planned: true, stops: [at(0.002)] },
		{ id: 'd3', over: true, stops: [at(0.003)] },
		{ id: 'd4', stops: [at(0.1)] },
	]);
	assert.deepEqual(
		f.rows.map((r) => [r.id, r.ok]),
		[
			['d1', false],
			['d2', false],
			['d3', false],
			['d4', true],
		],
	);
	assert.equal(f.best.id, 'd4');
	assert.equal(f.far, true, '11 km from every stop it could join');
	const none = Fit.fitDays(PLACE, [{ id: 'd1', closed: true, stops: [at(0.001)] }]);
	assert.equal(none.best, null);
	assert.equal(none.far, false);
	assert.deepEqual(Fit.fitDays(PLACE, []), { rows: [], best: null, far: false });
});

test('Sky: which sky a page draws, a forecast as its weather, and how much falls', () => {
	// the trip's choice in a world with a sky, else the world's; a world without one draws none whatever the trip says
	assert.equal(Sky.modeFor(undefined, 'live'), 'live');
	assert.equal(Sky.modeFor('globe', 'live'), 'globe');
	assert.equal(Sky.modeFor('off', 'live'), 'off');
	assert.equal(Sky.modeFor('pile', null), 'off');
	assert.equal(Sky.modeFor('snowstorm', 'live'), 'live');
	// no forecast: a light snowfall; clear by day or a clear night after dark; rain reads as showers in a snow world
	assert.equal(Sky.kindOf(null), Sky.DEFAULT_KIND);
	assert.equal(Sky.kindOf(0), 'clear');
	assert.equal(Sky.kindOf(1, true), 'night');
	assert.equal(Sky.kindOf(3, true), 'light');
	assert.equal(Sky.kindOf(61), 'shower');
	assert.equal(Sky.kindOf(71), 'light');
	assert.equal(Sky.kindOf(75), 'heavy');
	assert.equal(Sky.kindOf(85), 'shower');
	assert.equal(Sky.kindOf(86), 'heavy');
	for (let c = 0; c <= 99; c++) assert.ok(Sky.KINDS.includes(Sky.kindOf(c)), `code ${c}`);
	assert.ok(Sky.isNight(18 * 60) && Sky.isNight(5 * 60 + 59) && !Sky.isNight(6 * 60) && !Sky.isNight(17 * 60 + 59));
	// every weather has its fall and its words in both languages
	for (const k of Sky.KINDS) assert.ok(Sky.FALL[k], k);
	for (const c of [0, 2, 45, 61, 71, 73, 75, 85, 95]) {
		const w = Sky.wordFor(c);
		assert.ok(w.name[0] && w.name[1] && w.icon, `code ${c}`);
	}
	assert.equal(Sky.wordFor(0, true).icon, 'moon');
	// the cap holds whatever the screen: a phone's band 110 flakes, a desktop's sky 240
	assert.equal(Sky.flakesFor(Sky.FALL.heavy, 390 * 844, Sky.CAP.phone), 110);
	assert.equal(Sky.flakesFor(Sky.FALL.heavy, 2560 * 1440, Sky.CAP.desk), 240);
	assert.equal(Sky.flakesFor(Sky.FALL.night, 1e6, 240), 0);
	assert.ok(Sky.flakesFor(Sky.FALL.light, 390 * 300, 110) < Sky.flakesFor(Sky.FALL.heavy, 390 * 300, 110));
	// the globe snows its own snow whatever the weather, but keeps a clear night's stars
	assert.equal(Sky.fallFor('globe', 'heavy').dens, Sky.GLOBE.dens);
	assert.equal(Sky.fallFor('globe', 'night').stars, 1);
	assert.equal(Sky.fallFor('live', 'heavy'), Sky.FALL.heavy);
	// a shake settles: its energy is under a tenth after SETTLE seconds
	assert.ok(Math.exp(-Sky.SETTLE / Sky.TAU) < 0.1);
});

test('Way: the walk or ride Google measures to a place, in the group’s minutes', () => {
	// a walk up to the page's 20 minutes at the group's pace; past it, a ride (taxi first for seniors)
	assert.equal(Way.modeFor(20), 'WALK');
	assert.equal(Way.modeFor(20.5), 'DRIVE');
	const at = (lat, lng) => ({ latitude: lat, longitude: lng });
	const json = {
		places: [
			{ id: 'g-far', location: at(43.07, 141.36) },
			{ id: 'g-here', location: at(43.0601, 141.3501) },
		],
		routingSummaries: [{ legs: [{ duration: '1200s', distanceMeters: 2000 }] }, { legs: [{ duration: '600s', distanceMeters: 800 }] }],
	};
	// a Google result is found by its id; a trip place without one by the nearest result within 150 m of its pin
	assert.equal(Way.pickIndex(json.places, { gpid: 'g-here' }), 1);
	assert.equal(Way.pickIndex(json.places, { lat: 43.06, lng: 141.35 }), 1);
	assert.equal(Way.pickIndex(json.places, { lat: 43.1, lng: 141.4 }), -1, 'nothing near the pin is the place');
	assert.equal(Way.pickIndex(json.places, { gpid: 'g-gone' }), -1);
	// a walk in the group's minutes (Google's 10 min × 1.4); a ride's minutes as Google gives them
	assert.deepEqual(Way.legOf(json, { gpid: 'g-here' }, 'WALK', 1.4), { m: 800, min: 14, mode: 'WALK' });
	assert.deepEqual(Way.legOf(json, { gpid: 'g-here' }, 'DRIVE', 1.4), { m: 800, min: 10, mode: 'DRIVE' });
	// a place Google didn't find, a summary without a leg, or an answer without places says nothing
	assert.equal(Way.legOf(json, { gpid: 'g-gone' }, 'WALK', 1.4), null);
	assert.equal(Way.legOf({ places: json.places, routingSummaries: [{}, {}] }, { gpid: 'g-here' }, 'WALK', 1.4), null);
	assert.equal(Way.legOf({}, { gpid: 'g-here' }, 'WALK', 1.4), null);
	// next door still reads a minute, never zero
	assert.equal(
		Way.legOf({ places: [{ id: 'x' }], routingSummaries: [{ legs: [{ duration: '20s', distanceMeters: 15 }] }] }, { gpid: 'x' }, 'WALK', 1.4).min,
		1,
	);
});

test('Way: the group walks at the trip’s pace (TRIP.walkPace), the seniors’ pace when it sets none', () => {
	// left out: the seniors' pace, so every trip without the field walks as before
	assert.equal(Way.paceOf(undefined), Way.DEFAULT_PACE);
	assert.equal(Way.paceOf(null), Way.DEFAULT_PACE);
	assert.equal(Way.DEFAULT_PACE, 1.4);
	// 1: Google's own walking time, for a group of fit adults
	assert.equal(Way.paceOf(1), 1);
	// 750 m in a straight line: 975 m on streets, 13 min at 75 m a minute; the seniors take 40 % longer
	assert.equal(Way.walkMin(750, 1), 13);
	assert.equal(Math.round(Way.walkMin(750, Way.paceOf(undefined))), 18);
	assert.equal(Way.walkMin(750, Way.paceOf(1)), 13);
	// Google's walk to a place follows the same pace: 10 min stays 10 for fit adults, 14 for the seniors
	const json = { places: [{ id: 'g' }], routingSummaries: [{ legs: [{ duration: '600s', distanceMeters: 800 }] }] };
	assert.equal(Way.legOf(json, { gpid: 'g' }, 'WALK', Way.paceOf(1)).min, 10);
	assert.equal(Way.legOf(json, { gpid: 'g' }, 'WALK', Way.paceOf(undefined)).min, 14);
	// a trip may set Google's own time up to twice it; anything else fails the contract and the build
	for (const ok of [undefined, null, 1, 1.25, 2]) assert.equal(Way.paceProblem(ok), '', `${ok} is a pace`);
	for (const bad of [0.5, 0, -1, 2.5, '1.4', true, NaN, Infinity, [1]])
		assert.match(Way.paceProblem(bad), /TRIP\.walkPace must be a number from 1 to 2/, `${String(bad)} is not a pace`);
});

test('Wish: a wishlist day can name its meal, and a stop suggests the item only at that meal', () => {
	// meant for day 3's dinner: not offered at day 3's lunch, which can be a long way off
	const dinner = [{ day: 'd2' }, { day: 'd3', meal: 'dinner' }];
	assert.equal(Wish.fitsStop(dinner, 'd3', ['dinner']), true);
	assert.equal(Wish.fitsStop(dinner, 'd3', ['lunch']), false);
	assert.equal(Wish.fitsStop(dinner, 'd3', ['dinner', 'supper']), true, 'a stop serving several meals');
	assert.equal(Wish.fitsStop(dinner, 'd2', ['lunch']), true, 'no meal named: every meal that day, as before');
	assert.equal(Wish.fitsStop(dinner, 'd4', ['dinner']), false, 'another day');
	assert.equal(Wish.fitsStop([{ day: 'd3', meal: ['lunch', 'snack'] }], 'd3', ['snack']), true, 'a list of meals');
	for (const none of [undefined, null, []]) assert.equal(Wish.fitsStop(none, 'd3', ['lunch']), false);
	// the contract: a meal the page knows, or a list of them
	assert.deepEqual(Wish.fitMealProblems('w-a', dinner), []);
	assert.deepEqual(Wish.fitMealProblems('w-a', [{ day: 'd3', meal: ['lunch', 'snack'] }]), []);
	for (const bad of ['Dinner', 'brunch', '', [], ['lunch', 'tea'], 3])
		assert.match(
			Wish.fitMealProblems('w-a', [{ day: 'd3', meal: bad }])[0] || '',
			/wish w-a: fits\[0\]\.meal must be one of/,
			`${JSON.stringify(bad)} is not a meal`,
		);
});

test('Rating: Tabelog and Google sort on one scale', () => {
	// Tabelog 3.0 sits with a typical Google 3.8, its "very good" 3.5 with a very good Google 4.4
	assert.equal(Rating.score(3, 'Tabelog'), 3.8);
	assert.ok(Math.abs(Rating.score(3.5, 'Tabelog') - 4.4) < 1e-9);
	assert.ok(Math.abs(Rating.score('3.5', '食べログ') - 4.4) < 1e-9, 'a rating kept as text, the Japanese site name');
	assert.equal(Rating.score(4.3, 'Google Maps'), 4.3);
	assert.equal(Rating.score(4.3), 4.3, 'no source reads as Google-like stars');
	for (const none of [undefined, null, '', 0, 'n/a']) assert.equal(Rating.score(none, 'Tabelog'), 0, `${String(none)} is no rating`);
	// the case that sent the fix: a Google 4.3 chain branch no longer outranks a Tabelog 3.67 or 3.82
	const list = [
		{ n: 'chain', rating: 4.3, rating_source: 'Google' },
		{ n: 'ramen', rating: 3.67, rating_source: 'Tabelog' },
		{ n: 'unrated' },
		{ n: 'curry', rating: 3.82, rating_source: 'Tabelog' },
		{ n: 'cafe', rating: 4.7, rating_source: 'Google Maps' },
		{ n: 'plain', rating: 3.4, rating_source: 'Tabelog' },
	];
	assert.deepEqual(
		list.sort(Rating.byScore()).map((x) => x.n),
		['curry', 'cafe', 'ramen', 'chain', 'plain', 'unrated'],
	);
	// another shape, read through pick
	const hits = [
		{ rating: 4.2, rsrc: 'Google Maps' },
		{ rating: 3.6, rsrc: 'Tabelog' },
	];
	assert.deepEqual(
		hits.sort(Rating.byScore((x) => [x.rating, x.rsrc])).map((x) => x.rating),
		[3.6, 4.2],
	);
});

test('Refill: a window may run over New Year, and only an outdoor tap shuts for winter', () => {
	assert.equal(Refill.inWindow('2027-02-20', ['11-01', '04-30']), true);
	assert.equal(Refill.inWindow('2027-04-30', ['11-01', '04-30']), true); // ends included
	assert.equal(Refill.inWindow('2027-05-01', ['11-01', '04-30']), false);
	assert.equal(Refill.inWindow('2027-07-01', ['06-01', '08-31']), true);
	assert.equal(Refill.inWindow('2027-07-01', null), false);
	const rule = ['11-01', '04-30'];
	const tap = { kind: 'tap', lat: 43, indoor: null, seasonal: null };
	assert.equal(Refill.shutFor(tap, '2027-02-20', rule), true, 'a tap not known to be indoors counts as outdoors');
	assert.equal(Refill.shutFor(tap, '2027-06-10', rule), false, 'outside the window');
	assert.equal(Refill.shutFor({ ...tap, indoor: true }, '2027-02-20', rule), false, 'a source that says indoors keeps it');
	assert.equal(Refill.shutFor({ ...tap, indoor: false }, '2027-02-20', rule), true, 'and one that says outdoors shuts it');
	assert.equal(Refill.shutFor({ ...tap, indoor: false }, '2027-02-20', null), false, 'outdoors, but no winter rule and not marked seasonal');
	assert.equal(Refill.shutFor({ ...tap, seasonal: false }, '2027-02-20', rule), false, 'marked open all year');
	assert.equal(Refill.shutFor({ ...tap, kind: 'shop' }, '2027-02-20', rule), false);
	assert.equal(Refill.shutFor({ ...tap, kind: 'shelter' }, '2027-02-20', rule), false);
	// no pack rule: only a tap OpenStreetMap marks seasonal, in the default winter (south of the equator, June to August)
	assert.equal(Refill.shutFor(tap, '2027-02-20', null), false);
	assert.equal(Refill.shutFor({ ...tap, seasonal: true }, '2027-02-20', null), true);
	assert.equal(Refill.shutFor({ ...tap, seasonal: true }, '2027-03-10', null), false);
	assert.equal(Refill.shutFor({ ...tap, seasonal: true, lat: -33 }, '2027-07-10', null), true);
	assert.equal(Refill.shutFor({ ...tap, seasonal: true }, null, rule), false, 'no day: nothing to judge');
});

test('Refill: open at a time, from hours by ISO weekday, past midnight included', () => {
	const week = (o, c) => ({ days: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), d === 7 ? [] : [[o, c]]])), known: true });
	const shop = week('10:00', '22:00');
	assert.equal(Refill.openAt(shop, 1, 9 * 60 + 59), false);
	assert.equal(Refill.openAt(shop, 1, 10 * 60), true);
	assert.equal(Refill.openAt(shop, 1, 22 * 60), false, 'closes at its closing time');
	assert.equal(Refill.openAt(shop, 7, 12 * 60), false, 'closed on Sunday (an empty list)');
	assert.deepEqual(Refill.dayRanges(shop, 7), []);
	assert.equal(Refill.openAt(null, 1, 600), null, 'no hours: not known');
	assert.equal(Refill.openAt({ ...shop, known: false }, 1, 600), null);
	const late = week('11:00', '02:00'); // runs into the next day
	assert.equal(Refill.openAt(late, 2, 23 * 60), true);
	assert.equal(Refill.openAt(late, 3, 60), true, 'Tuesday night, at one on Wednesday');
	assert.equal(Refill.openAt(late, 1, 60), false, 'Sunday was closed, so nothing runs into Monday');
	assert.equal(Refill.openAt(week('18:00', '26:00'), 2, 90), true, 'a range written past 24:00');
	assert.equal(Refill.openAt(week('00:00', '24:00'), 4, 0), true);
});

test('Refill: a place lists its nearest three within reach, leaving out and counting what winter shuts', () => {
	const rule = ['11-01', '04-30'];
	const s = (kind, extra = {}) => ({ kind, lat: 43, ...extra });
	const near = [
		[s('tap'), 80],
		[s('shop'), 300],
		[s('tap', { indoor: true }), 120],
		[s('tap'), 590],
		[s('shelter'), 450],
		[s('shop'), 700], // beyond 600 m
		[s('shop'), 500],
	];
	const winter = Refill.listNear(near, '2027-02-20', rule);
	assert.deepEqual(
		winter.list.map(([, m]) => m),
		[120, 300, 450],
	);
	assert.equal(winter.shut, 2, 'the two outdoor taps within 600 m');
	assert.equal(winter.more, 1);
	const summer = Refill.listNear(near, '2027-07-10', rule);
	assert.deepEqual(
		summer.list.map(([, m]) => m),
		[80, 120, 300],
	);
	assert.equal(summer.shut, 0);
	assert.deepEqual(Refill.listNear([], '2027-02-20', rule), { list: [], shut: 0, more: 0 });
});

test('Money: every budget row has a kind: its cat, an estimate’s trailing name, the airport anchor, else other', () => {
	assert.deepEqual(Money.budgetKinds, ['transport', 'car', 'lodging', 'food', 'tickets', 'activity', 'insurance', 'other']);
	assert.equal(Money.rowKind({ label: ['酒店', 'Hotel'], min: 1, max: 1, cat: 'lodging' }), 'lodging');
	assert.equal(Money.rowKind([['吃饭', 'Meals'], 'x', 1, 2, 'food']), 'food'); // a trailing name from the list
	assert.equal(Money.rowKind([['缆车', 'Lifts'], 'x', 1, 2, 'airport', 'activity']), 'activity'); // after the anchor
	assert.equal(Money.rowKind([['机场', 'Airport'], 'x', 1, 2, 'airport']), 'transport'); // the airport anchor alone
	assert.equal(Money.rowKind([['杂项', 'Odds'], 'x', 1, 2]), 'other');
	assert.equal(Money.rowKind({ label: ['x', 'x'], min: 1, max: 1, cat: 'spa' }), 'other', 'a name off the list');
	assert.equal(Money.rowKind(null), 'other');
	// a day card's budget tags read as the same kinds where they mean one
	assert.equal(Money.kindOfTag('train'), 'transport');
	assert.equal(Money.kindOfTag('airportMrt'), 'transport');
	assert.equal(Money.kindOfTag('food'), 'food');
	assert.equal(Money.kindOfTag('ticket'), 'tickets');
	assert.equal(Money.kindOfTag('car'), 'car');
	assert.equal(Money.kindOfTag('card'), null, 'a transit card top-up is money moved, not a kind');
	assert.equal(Money.kindOfTag(undefined), null);
});

test('Money: the budget by kind adds up to the view’s totals, biggest first', () => {
	const rows = [
		{ label: ['机票', 'Flights'], min: 4200, max: 4200, cur: 'home', paid: '2026-12-02', cat: 'transport' },
		{ label: ['酒店', 'Hotel'], min: 2350, max: 2350, cur: 'RM', paid: '2026-11-24', cat: 'lodging' },
		{ label: ['包车', 'Charter'], cat: 'transport', parts: [{ amt: 1560, paid: '2027-02-20' }, { amt: 3900 }] },
		[['吃饭', 'Meals'], 'NT$7,800–15,600', 7800, 15600, 'food'],
		[['机场来回', 'Airport'], 'NT$1,560–3,120', 1560, 3120, 'airport'],
		[['杂项', 'Odds'], 'NT$780', 780, 780],
		{ label: ['加购行李', 'Extra baggage'], tbd: true, cat: 'transport' },
		{ label: ['保险', 'Insurance'], tbd: true, cat: 'insurance' },
	];
	const opts = { rate: 7.8, home: 'RM' };
	const T = Money.budgetTally(rows, opts);
	const K = Money.budgetByKind(rows, opts);
	const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);
	close(
		K.reduce((n, k) => n + k.paid, 0),
		T.paid,
	);
	close(
		K.reduce((n, k) => n + k.todo[0], 0),
		T.todo[0],
	);
	close(
		K.reduce((n, k) => n + k.todo[1], 0),
		T.todo[1],
	);
	assert.deepEqual(
		K.map((k) => k.cat),
		['transport', 'lodging', 'food', 'other', 'insurance'],
		'biggest first; a kind with only a price TBD last',
	);
	const tr = K[0];
	close(tr.paid, 4200 + 200); // the deposit, converted
	close(tr.todo[0], 500 + 200); // the balance and the airport, converted
	assert.equal(tr.tbd, 1);
	assert.equal(tr.paidApprox, true);
	assert.equal(K[1].paidApprox, false, 'paid at home: exact');
	assert.equal(K[2].todoApprox, true);
	assert.deepEqual(K.at(-1), { cat: 'insurance', paid: 0, paidApprox: false, todo: [0, 0], todoApprox: false, tbd: 1, rows: 1, share: 0 });
	// each kind's share of the whole, by the middle of its range; they add up to the whole
	const all = T.paid + (T.todo[0] + T.todo[1]) / 2;
	close(
		K.reduce((n, k) => n + k.share, 0),
		1,
	);
	close(tr.share, (tr.paid + (tr.todo[0] + tr.todo[1]) / 2) / all);
	assert.deepEqual(Money.budgetByKind([]), []);
});

test('Tax: a coupon is good through its last day, and the trip’s coupons split into good and gone', () => {
	assert.equal(Tax.expired('2027-03-31', '2027-03-31'), false, 'its last day still counts');
	assert.equal(Tax.expired('2027-03-31', '2027-04-01'), true);
	assert.equal(Tax.expired(undefined, '2027-04-01'), false, 'no last day: never runs out');
	assert.equal(Tax.expired('2027-03-31', null), false, 'no day to judge by');
	const coupons = [{ id: 'a', until: '2027-03-31' }, { id: 'b', until: '2027-03-01' }, { id: 'c' }, { id: 'd', until: '2027-02-10' }];
	const on = Tax.couponsOn(coupons, '2027-03-06');
	assert.deepEqual(
		on.good.map((c) => c.id),
		['a', 'c'],
	);
	assert.deepEqual(
		on.gone.map((c) => c.id),
		['b', 'd'],
		'in the trip’s order',
	);
	assert.deepEqual(Tax.couponsOn(undefined, '2027-03-06'), { good: [], gone: [] });
});

test('Tax: a coupon with no last day never expires, however late the day', () => {
	const satu = { id: 'no-end', shop: 'x', h: ['x', 'x'] };
	assert.equal(Tax.expired(satu.until, '2099-12-31'), false);
	assert.deepEqual(Tax.couponsOn([satu], '2099-12-31'), { good: [satu], gone: [] });
	assert.equal(Tax.expired('', '2027-03-06'), false, 'an empty one is no date either');
});

test('Tax: the coupon viewer turns a landscape coupon on a portrait screen, and nothing else', () => {
	assert.equal(Tax.turnFor(1080, 600, 390, 844), true, 'a barcode strip on a phone held upright');
	assert.equal(Tax.turnFor(1100, 1540, 390, 844), false, 'a store flyer stays upright');
	assert.equal(Tax.turnFor(1080, 600, 844, 390), false, 'the phone is already sideways');
	assert.equal(Tax.turnFor(800, 800, 390, 844), false, 'a square one');
	assert.equal(Tax.turnFor(1080, 600, 1280, 800), false, 'a desktop');
});

test('Tax: the coupon viewer fits the whole coupon, and a zoom doubles it without dropping the turn', () => {
	const strip = { imgW: 1080, imgH: 600, boxW: 366, boxH: 732, viewW: 390, viewH: 844, dpr: 3 };
	const fit = Tax.couponView(strip);
	assert.equal(fit.turned, true);
	assert.ok(Math.abs(fit.scale - 366 / 600) < 1e-9, 'turned, its short side fills the width');
	assert.ok(fit.w <= 366 + 1e-9 && fit.h <= 732 + 1e-9, 'the whole coupon on the screen');
	assert.ok(Math.abs(fit.w - 366) < 1e-9 && Math.abs(fit.h - 1080 * fit.scale) < 1e-9, 'turned: the long side runs down the screen');
	const zoom = Tax.couponView({ ...strip, zoomed: true });
	assert.equal(zoom.turned, true, 'zoomed in, it stays turned');
	assert.ok(Math.abs(zoom.scale - fit.scale * 2) < 1e-9, 'twice the fit');
	assert.ok(Math.abs(zoom.iw - 1080 * zoom.scale) < 1e-9 && Math.abs(zoom.w - zoom.ih) < 1e-9);
	// a desktop zooms to one image pixel to one screen pixel when that is more than twice the fit
	const desk = Tax.couponView({ imgW: 6000, imgH: 3200, boxW: 1256, boxH: 688, viewW: 1280, viewH: 800, dpr: 2, zoomed: true });
	assert.equal(desk.turned, false);
	assert.equal(desk.scale, 0.5);
	// a small coupon is never blown up to fit; a zoom still doubles it
	assert.equal(Tax.couponView({ imgW: 300, imgH: 400, boxW: 366, boxH: 732, viewW: 390, viewH: 844 }).scale, 1);
	assert.equal(Tax.couponView({ imgW: 300, imgH: 400, boxW: 366, boxH: 732, viewW: 390, viewH: 844, zoomed: true }).scale, 2);
	assert.deepEqual(
		Tax.couponView({ imgW: 0, imgH: 0, boxW: 366, boxH: 732, viewW: 390, viewH: 844 }),
		{ turned: false, scale: 0, w: 0, h: 0, iw: 0, ih: 0 },
		'not loaded yet',
	);
});

test('Drives: a drive’s stops show under the row the group is in while it drives, and it sets off when the refresh asked', () => {
	// a "Leave for …" row at the start, the arrival later: the stops show under the leaving row
	const leave = [
		{ place: 'hotel', t: '08:30' },
		{ place: 'hotel', t: '~10:50' },
		{ place: 'zoo', t: '~12:50–15:00' },
		{ place: 'hotel', t: '17:30' },
	];
	assert.deepEqual(
		Drives.legRows(leave, [
			['hotel', 'zoo', 'driving'],
			['zoo', 'hotel', 'driving'],
		]),
		[
			{ at: 1, dep: 650 },
			{ at: 2, dep: 900 },
		],
	);
	// a "Drive to …" row at the destination, timed when the row before ends: the stops show under that row
	const driveTo = [
		{ place: 'hotel', t: ['07:30–08:30', '07:30–08:30'] },
		{ place: 'zoo', t: '08:30' },
		{ place: 'zoo', t: '10:45–13:00' },
	];
	assert.deepEqual(Drives.legRows(driveTo, [['hotel', 'zoo', 'driving']]), [{ at: 1, dep: 510 }]);
	// a destination the schedule never reaches: nothing; a row with no clock before it: no set-off time
	assert.deepEqual(Drives.legRows(leave, [['hotel', 'nowhere', 'driving']]), [null]);
	assert.deepEqual(
		Drives.legRows(
			[
				{ place: 'a', t: ['早上', 'Morning'] },
				{ place: 'b', t: '13:00' },
			],
			[['a', 'b', 'driving']],
		),
		[{ at: 0, dep: null }],
	);
	assert.deepEqual(Drives.legRows([{ place: 'b', t: '09:00' }], [['a', 'b', 'driving']]), [{ at: 0, dep: null }], 'the first row');
	assert.deepEqual(Drives.legRows(undefined, undefined), []);
});

test('Drives: the next stop on a drive under way is the first still ahead by the clock, and none before or long after', () => {
	const stops = [{ min: 35 }, { min: 70 }, { min: 110 }];
	assert.equal(Drives.nextStop(stops, 0, 130), 0, 'just set off');
	assert.equal(Drives.nextStop(stops, 40, 130), 1);
	assert.equal(Drives.nextStop(stops, 70, 130), 2, 'level with one: the one after');
	assert.equal(Drives.nextStop(stops, 115, 130), -1, 'every stop behind');
	assert.equal(Drives.nextStop(stops, -5, 130), -1, 'not set off yet');
	assert.equal(Drives.nextStop(stops, 200, 130), -1, 'should long have arrived');
	assert.equal(Drives.nextStop(stops, null, 130), -1, 'no set-off time');
	assert.deepEqual(Drives.kinds, ['sa', 'pa', 'roadside', 'fuel', 'store']);
});

test('Money: a figure is counted for the group, each, in another currency, or plainly (audit batch 5)', () => {
	const k = (t) => Money.figureKind(t, 'NT$', 5);
	assert.equal(k('NT$3,000–4,000 / 五人'), 'group');
	assert.equal(k('NT$3,000 for 5'), 'group');
	assert.equal(k('每人 NT$600'), 'each');
	assert.equal(k('NT$600 each'), 'each');
	assert.equal(k('NT$600–800 / 人'), 'each');
	assert.equal(k('NT$1,200'), 'plain');
	assert.equal(k('RM 120 at home'), 'home');
	assert.equal(k('2 hours, Day 4'), '', 'numbers that are no money');
	assert.equal(k(''), '');
});

test('Opening: a week of hours from Google’s week or the refresh’s English line, and open at a moment', () => {
	const g = Opening.weekOf(['10:00–22:00', '10:00–22:00', 'closed', '10:00–14:00,17:00–22:00', '24h', '18:00–02:00', '10:00–22:00']);
	assert.equal(Opening.openAt(g, 0, 9 * 60 + 59), false);
	assert.equal(Opening.openAt(g, 0, 10 * 60), true);
	assert.equal(Opening.openAt(g, 2, 12 * 60), false, 'closed that day');
	assert.equal(Opening.openAt(g, 3, 15 * 60), false, 'between its two openings');
	assert.equal(Opening.openAt(g, 4, 3 * 60), true, 'open 24 h');
	assert.equal(Opening.openAt(g, 5, 23 * 60), true, 'a late night');
	assert.equal(Opening.openAt(g, 6, 60), true, 'past midnight, from the night before');
	assert.equal(Opening.openAt(g, 6, 3 * 60), false);
	const line = Opening.weekOf('Mon–Tue, Thu–Fri, Sun 11:00–14:00, 17:00–21:00; Sat 24 h; closed Wed');
	assert.equal(Opening.openAt(line, 0, 12 * 60), true);
	assert.equal(Opening.openAt(line, 0, 15 * 60), false);
	assert.equal(Opening.openAt(line, 2, 12 * 60), false);
	assert.equal(Opening.openAt(line, 5, 4 * 60), true);
	assert.equal(Opening.openAt(Opening.weekOf('Daily 07:00–23:00'), 3, 22 * 60), true);
	assert.equal(Opening.openAt(Opening.weekOf('Open 24 h'), 1, 0), true);
	assert.equal(Opening.openAt(Opening.weekOf('11:00–21:00'), 4, 21 * 60), false, 'a bare range: every day');
	assert.equal(Opening.weekOf('Mon–Fri 11:00–21:00'), null, 'the weekend unknown');
	assert.equal(Opening.weekOf('ask at the desk'), null);
	assert.equal(Opening.openAt(null, 0, 600), null, 'unknown, never closed');
});

test('Opening: Google’s opening periods become the page’s week, so a place found on Google says closed that day', () => {
	const P = (od, oh, cd, ch, om = 0, cm = 0) => ({ open: { day: od, hour: oh, minute: om }, close: { day: cd, hour: ch, minute: cm } });
	// Google counts from Sunday (0); the week is Monday first. Never open on Wednesday; two openings on Thursday; a late
	// Saturday past midnight stays on Saturday
	const week = Opening.weekFromPeriods([
		P(1, 11, 1, 21),
		P(2, 11, 2, 21),
		P(4, 11, 4, 14, 0, 30),
		P(4, 17, 4, 21),
		P(5, 11, 5, 21),
		P(6, 18, 0, 2),
		P(0, 9, 0, 17, 30),
	]);
	assert.deepEqual(week, ['11:00–21:00', '11:00–21:00', 'closed', '11:00–14:30,17:00–21:00', '11:00–21:00', '18:00–2:00', '9:30–17:00']);
	// it reads back as the data refresh's week does: open late on Saturday night, shut on Wednesday
	const w = Opening.weekOf(week);
	assert.equal(Opening.openAt(w, 6, 60), true, 'Sunday 01:00, from Saturday night');
	assert.equal(Opening.openAt(w, 2, 12 * 60), false);
	// always open: one period with no close; a day or more split at each midnight
	assert.deepEqual(Opening.weekFromPeriods([{ open: { day: 0, hour: 0, minute: 0 } }]), Array(7).fill('24h'));
	assert.deepEqual(Opening.weekFromPeriods([P(1, 8, 3, 20)]), ['8:00–24:00', '24h', '0:00–20:00', 'closed', 'closed', 'closed', 'closed']);
	// nothing, or something it can't read
	assert.equal(Opening.weekFromPeriods([]), null);
	assert.equal(Opening.weekFromPeriods(undefined), null);
	assert.equal(Opening.weekFromPeriods([{ open: { day: 1, hour: 9 } }, { open: { day: 9, hour: 9 }, close: { day: 9, hour: 17 } }]), null);
});

test('Reach: a walk under 1.2 km, the metro when both ends have a station, a drive on a car day, else far', () => {
	const st = (zh, m, more = {}) => ({ zh, en: zh, lat: 43, lng: 141, min: 3, m, walk: true, ...more });
	const a = st('A', 300);
	const b = st('B', 450);
	const walkOf = (m) => m / 50; // the page's walk at the group's pace, here 50 m a minute
	const go = { km: 3.6, walkMin: 61, driveMin: 21, rideKm: 3.4, walkOf };
	assert.deepEqual(Reach.reach({ km: 0.8, walkMin: 13.6, driveMin: 12 }), { mode: 'walk', min: 14, km: 0.8 });
	const m = Reach.reach({ ...go, from: a, to: b });
	assert.equal(m.mode, 'metro');
	assert.equal(m.station, b);
	assert.equal(m.min, Math.round(6 + Reach.rideMin(3.4) + 9), 'walk in and out at the group pace, and the ride');
	assert.equal(Reach.rideMin(3.4), 13, 'a wait, then about 25 km/h');
	assert.equal(Reach.reach({ ...go, from: a, to: { ...b, train: true } }).mode, 'train');
	assert.deepEqual(Reach.reach({ ...go, driving: true, from: a, to: b }), { mode: 'drive', min: 21, km: 3.6 });
	assert.deepEqual(Reach.reach({ ...go, km: 5, from: a, to: null }), { mode: 'far', km: 5 }, 'no station at the far end');
	assert.deepEqual(Reach.reach({ ...go, km: 5, from: a, to: { ...b, walk: false } }), { mode: 'far', km: 5 }, 'a station too far to walk');
	assert.deepEqual(Reach.reach({ ...go, km: 5, from: a, to: { ...a } }), { mode: 'far', km: 5 }, 'the same station');
	assert.deepEqual(Reach.reach({ ...go, km: 5, from: a, to: b, rideKm: null }), { mode: 'far', km: 5 }, 'no distance between them');
	assert.equal(Reach.reach({ km: null }), null);
	assert.equal(Reach.WALK_KM, 1.2);
});

// ADR-20261128-map-trip-area: the trip's area is its places' box and a margin; a phone outside it is far, and the map
// stays on the trip. Synthetic boxes, the size of a city trip and of a road trip
test("Fit: the trip's area, how far a point is from it, and a day's box", () => {
	const city = [121.18, 24.95, 121.9, 25.22]; // about 72 × 30 km
	const road = [140.9, 42.7, 142.55, 43.82]; // about 135 × 125 km
	assert.equal(Fit.areaMargin(city), Fit.AREA_MIN, 'a small box keeps the least margin');
	assert.ok(Fit.areaMargin(road) > Fit.AREA_MIN && Fit.areaMargin(road) < Fit.AREA_MAX, 'a wide one a quarter of its diagonal');
	assert.equal(Fit.areaMargin([0, 0, 40, 40]), Fit.AREA_MAX, 'never more than the most');
	assert.equal(Fit.toBox({ lat: 25.05, lng: 121.5 }, city), 0, 'inside the box: 0');
	assert.equal(Fit.outsideArea({ lat: 25.05, lng: 121.5 }, city), false);
	// a point 15 km past the box's east edge is still in the area; one 3,000 km away is far
	assert.equal(Fit.outsideArea({ lat: 25.05, lng: 122.05 }, city), false, 'just past the edge, inside the margin');
	assert.equal(Fit.outsideArea({ lat: 3.139, lng: 101.6869 }, city), true, 'another country');
	assert.ok(Math.abs(Fit.toBox({ lat: 3.139, lng: 101.6869 }, city) - 3150) < 150, 'measured to the box, not its middle');
	assert.equal(Fit.outsideArea({ lat: 25, lng: 121 }, null), null, 'no box: no answer, the caller keeps its own rule');
	assert.equal(Fit.outsideArea({ lat: NaN, lng: 121 }, city), null);
	// a far distance as the page says it
	assert.equal(Fit.roundKm(5283), 5300);
	assert.equal(Fit.roundKm(12345), 12000);
	assert.equal(Fit.roundKm(437), 440);
	assert.equal(Fit.roundKm(42.4), 42);
	assert.equal(Fit.roundKm(0), 0);
	// a day's box: its stops, nothing else; none without any
	assert.deepEqual(
		Fit.boxOf([
			{ lat: 25.1, lng: 121.5 },
			{ lat: 25.13, lng: 121.52 },
			{ lat: null, lng: 121 },
		]),
		[121.5, 25.1, 121.52, 25.13],
	);
	assert.equal(Fit.boxOf([]), null);
});

// a coupon's card shows its best discount only when the coupon prints a percent (its English lines; 折 counts the other
// way and isn't read), never a made-up one (ADR-20261128-tax-refund, amended)
test('Tax: a coupon’s best discount, from what it prints', () => {
	const c = {
		h: ['外国旅客优惠', 'A tourist discount'],
		items: [
			['满 NT$3,000 打 95 折', '5% off from NT$3,000'],
			['满 NT$10,000 打 93 折', '7% off from NT$10,000'],
		],
	};
	assert.equal(Tax.couponBest(c), 7);
	assert.equal(Tax.couponBest({ h: ['10% 折扣', '10% off everything'] }), 10, 'the offer line counts too');
	assert.equal(Tax.couponBest({ items: [['满 ¥5,000 减 ¥500', '¥500 off from ¥5,000']] }), null, 'an amount off: no percent');
	assert.equal(Tax.couponBest({ items: [['打 95 折', '']] }), null, 'Chinese 折 alone is not read');
	assert.equal(Tax.couponBest(null), null);
});

// the autopilot's notices on the page (ADR-20261129-autopilot): a place shut or its hours changed only on the owner's word;
// anything else is a line, softer while unconfirmed; the surest notice leads
test('Notice: which notices a place shows on a date, and what each one does', () => {
	const n = (o) => ({ id: o.id || o.kind, date: '2027-02-08', place: 'peak', kind: 'notice', text: ['示范', 'Demo'], owner: false, ...o });
	const all = [
		n({ id: 'a', kind: 'notice' }),
		n({ id: 'b', kind: 'notice', owner: true }),
		n({ id: 'c', kind: 'hours', owner: true, hours: ['10:00–15:00', '10:00–15:00'] }),
		n({ id: 'd', date: '2027-02-09', kind: 'closed', owner: true }),
		n({ id: 'e', place: 'other' }),
		{ id: 'f', date: '2027-02-08', place: 'peak', kind: 'moved', text: ['x', 'y'] }, // not a kind the page knows
		n({ id: 'g', text: ['只有中文'] }), // both languages or nothing
	];
	assert.deepEqual(
		Notice.forPlace(all, 'peak', '2027-02-08').map((x) => x.id),
		['b', 'c', 'a'],
		'the owner’s word first',
	);
	assert.deepEqual(
		Notice.forPlace(all, 'peak').map((x) => x.id),
		['b', 'c', 'd', 'a'],
		'every date, by date within the owner’s word',
	);
	assert.deepEqual(Notice.forPlace(all, '', '2027-02-08'), []);
	assert.deepEqual(Notice.forPlace(null, 'peak'), []);
	assert.equal(Notice.role(all[3]), 'closed');
	assert.equal(Notice.role(all[2]), 'hours');
	assert.equal(Notice.role(all[1]), 'line');
	assert.equal(Notice.role(n({ kind: 'closed', owner: false })), 'line', 'unconfirmed: a line, never the shut state');
	assert.equal(Notice.role(n({ kind: 'hours', owner: true })), 'line', 'hours without the hours: a line');
	assert.equal(Notice.confirmed(all[0]), false);
	assert.equal(Notice.confirmed(all[1]), true);
});

test('Notice: a source opens only as http(s), labelled by its host', () => {
	assert.equal(Notice.host('https://www.example.org/demo/notice?x=1'), 'example.org');
	assert.equal(Notice.host('http://Example.ORG:8080/a'), 'example.org');
	assert.equal(Notice.safeHref('javascript:alert(1)'), '');
	assert.equal(Notice.safeHref('https://example.org/"onmouseover'), '');
	assert.equal(Notice.host('ftp://example.org/'), '');
	assert.equal(Notice.host(undefined), '');
});

// JMA's warnings by today's weather: nothing on another day, nothing from a check a day old, the strongest first
test('Notice: the warnings a day shows, strongest first, only today and while the check is fresh', () => {
	const w = {
		checked: '2027-02-08T01:00:00.000Z',
		spots: {
			city: [
				{ code: '15', zh: '强风注意报', ja: '強風注意報', en: 'Strong wind advisory', level: 'advisory' },
				{ code: '06', zh: '大雪警报', ja: '大雪警報', en: 'Heavy snow warning', level: 'warning' },
				{ code: '06', zh: '大雪警报', ja: '大雪警報', en: 'Heavy snow warning', level: 'warning' },
				{ code: '99', zh: '气象警报或注意报', en: 'Weather warning or advisory', level: 'odd' },
			],
			hill: [],
		},
	};
	const now = { date: '2027-02-08', mins: 10 * 60 + 35 };
	const checked = { date: '2027-02-08', mins: 10 * 60 };
	const got = Notice.warningsFor(w, 'city', { day: '2027-02-08', now, checked });
	assert.equal(got.level, 'warning');
	assert.deepEqual(
		got.list.map((x) => [x.code, x.level]),
		[
			['06', 'warning'],
			['15', 'advisory'],
			['99', 'advisory'],
		],
		'said once, an unknown level read as an advisory',
	);
	assert.equal(Notice.warningsFor(w, 'city', { day: '2027-02-09', now, checked }), null, 'another day: nothing');
	assert.equal(Notice.warningsFor(w, 'hill', { day: '2027-02-08', now, checked }), null, 'none in force: nothing');
	assert.equal(Notice.warningsFor(w, 'nowhere', { day: '2027-02-08', now, checked }), null);
	const late = { date: '2027-02-09', mins: 10 * 60 + 1 };
	assert.equal(Notice.warningsFor(w, 'city', { day: late.date, now: late, checked }), null, 'a day old: says nothing about now');
	const early = { date: '2027-02-08', mins: 6 * 60 };
	assert.ok(Notice.warningsFor(w, 'city', { day: early.date, now: early, checked }), 'a clock set back a few hours still reads it');
	assert.equal(Notice.warningsFor(w, 'city', { day: now.date, now, checked: null }), null, 'no check time: nothing');
	assert.equal(Notice.warningsFor(null, 'city', { day: now.date, now, checked }), null);
	const emergency = {
		spots: { city: [...w.spots.city, { code: '32', zh: '暴风雪特别警报', en: 'Blizzard emergency warning', level: 'emergency' }] },
	};
	assert.equal(Notice.warningsFor(emergency, 'city', { day: now.date, now, checked }).level, 'emergency');
});

test('Notice: snow and wind worth a word, and who the forecast is credited to', () => {
	assert.deepEqual(Notice.wxExtras({ snow: 12.4, wind: 9.6 }), { snow: 12, wind: 10 });
	assert.deepEqual(Notice.wxExtras({ snow: 0.6, wind: 7.9 }), { snow: null, wind: null }, 'under 1 cm and 8 m/s: nothing');
	assert.deepEqual(Notice.wxExtras({ snow: 1, wind: 8 }), { snow: 1, wind: 8 });
	const at = (date, mins = 330) => ({ date, mins });
	assert.deepEqual(Notice.forecastAge(at('2030-02-02'), at('2030-02-02', 600)), { when: 'today', mins: 330 });
	assert.deepEqual(Notice.forecastAge({ date: '2030-02-02', mins: null }, at('2030-02-02')), { when: 'today', mins: null }, 'a date only');
	assert.deepEqual(Notice.forecastAge(at('2030-01-31'), at('2030-02-01')), { when: 'yesterday' }, 'across a month');
	assert.deepEqual(Notice.forecastAge(at('2030-01-30'), at('2030-02-01')), { when: 'date', date: '2030-01-30' });
	assert.equal(Notice.forecastAge(at('2030-02-03'), at('2030-02-01')), null, 'a clock set back to plan: nothing');
	assert.equal(Notice.forecastAge(null, at('2030-02-01')), null);
	assert.deepEqual(Notice.wxExtras({ snow: null }), { snow: null, wind: null });
	assert.deepEqual(Notice.wxExtras(null), { snow: null, wind: null });
	const fc = {
		source: 'tenki.jp',
		days: { '2027-02-08': { city: { src: 'tenki', tmax: -1 }, hill: { tmax: -6 } }, '2027-02-09': { city: { tmax: 0 } } },
	};
	assert.equal(Notice.daySource(fc, fc.days['2027-02-08'].city), 'tenki.jp');
	assert.equal(Notice.daySource(fc, fc.days['2027-02-08'].hill), 'Open-Meteo', 'a day the other source had no word for');
	assert.deepEqual(Notice.sources(fc), ['tenki.jp', 'Open-Meteo'], 'the laid-over source first');
	assert.deepEqual(Notice.sources({ source: 'open-meteo', days: { '2027-02-08': { city: { tmax: 1 } } } }), ['Open-Meteo']);
	assert.deepEqual(Notice.sources(null), []);
	assert.equal(Notice.sourceName('open-meteo'), 'Open-Meteo');
});

test('sky: a temperature below zero takes a real minus sign, and a range of negatives keeps its dash apart from the signs', () => {
	assert.equal(Sky.deg(-9), '\u22129');
	assert.equal(Sky.deg(0), '0');
	assert.equal(Sky.deg(4), '4');
	assert.equal(Sky.tempRange(3, 8), '3–8°', 'above zero, the tight en dash as before');
	assert.equal(Sky.tempRange(-9, -4), '\u22129°\u00a0to\u00a0\u22124°', 'never "-9--4°", nor a dash between two minus signs');
	assert.equal(Sky.tempRange(-9, -4, '至'), '\u22129°\u00a0至\u00a0\u22124°', 'the word in the reader’s language');
	assert.equal(Sky.tempRange(-3, 2), '\u22123°\u00a0to\u00a02°');
	assert.equal(Sky.tempRange(-2, -2), '\u22122°', 'one number when both ends agree');
	assert.doesNotMatch(Sky.tempRange(-9, -4), /--|-/, 'no hyphen-minus anywhere');
});
