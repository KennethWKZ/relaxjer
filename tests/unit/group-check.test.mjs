// The heads-up before a publish (scripts/group-check.mjs, ADR-20261129-live-trip-data): a build that changes a stop the
// group skipped, pushed back from or added a stop beside is named, without stopping the publish. Synthetic data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { recordHid, recordKeys, sealRecord } from '../../engine/src/core/sync.mjs';
import { stopKeys } from '../../engine/src/core/plan.mjs';
import { groupRecords, groupTouches, planOf } from '../../scripts/group-check.mjs';
import { groupHeadsUp } from '../../scripts/publish-trip.mjs';

const KEY = 'k'.repeat(43);
const TRIP = 'T'.repeat(22);
const day = (schedule, o = {}) => ({ id: 'd2', date: '2030-02-02', schedule, ...o });
const stop = (t, en, place) => ({ t, what: [`中${en}`, en], ...(place ? { place } : {}) });
const OLD = [
	day([stop('09:00', 'Breakfast', 'inn'), stop('10:00', 'Museum', 'museum'), stop('12:00', 'Lunch', 'noodles'), stop('15:00', 'Tower', 'tower')]),
];
// a built page as the build writes it: its data.js, then its stops as inert JSON (engine/build.mjs, rj-plan)
const page = (days) =>
	`<html><script>const TRIP={};const DAYS=${JSON.stringify(days)};</script><script type="application/json" id="rj-plan">${JSON.stringify(days).replace(/</g, '\\u003c')}</script></html>`;

test('a built page’s plan is read from its inert JSON, never by running the page', () => {
	assert.deepEqual(planOf(page(OLD)).DAYS, OLD);
	assert.equal(planOf('<html>no plan</html>'), null, 'a page built before the block: no plan');
	assert.equal(planOf('<script type="application/json" id="rj-plan">[; broken</script>'), null, 'one that doesn’t parse: no plan, not a crash');
	// the live copy comes from the host: code in it never runs here, whatever it is
	const hostile = `<script>globalThis.ranHere = 1; const DAYS = (globalThis.ranHere = 2, []);</script>`;
	assert.equal(planOf(hostile), null);
	assert.equal(globalThis.ranHere, undefined, 'the page’s script never ran');
});

test('what a build changes under the group: a skip that no longer matches, a push-back from a changed stop, a stop added beside one', () => {
	const [, museumKey] = stopKeys(OLD[0]);
	const records = {
		[`skip:${museumKey}`]: { by: 'Ann' },
		'shift:2030-02-02': [{ from: 12 * 60, min: 30 }],
		'stop:x1': { id: 'x1', day: 'd2', t: '13:30', name: 'Tea shop', lat: 1, lng: 2 },
	};
	assert.deepEqual(groupTouches({ oldDays: OLD, newDays: OLD, records }), [], 'the same plan: nothing to say');

	// the museum moves to 10:30, lunch to another place, the tower is untouched
	const NEW = [
		day([stop('09:00', 'Breakfast', 'inn'), stop('10:30', 'Museum', 'museum'), stop('12:00', 'Lunch', 'ramen'), stop('15:00', 'Tower', 'tower')]),
	];
	const lines = groupTouches({ oldDays: OLD, newDays: NEW, records });
	assert.equal(lines.length, 3);
	assert.ok(lines.some((l) => /^Day 2 · 10:00 Museum: the group skipped it, .* comes back on every phone$/.test(l)));
	assert.ok(lines.some((l) => /^Day 2 · 12:00 Lunch: the group moved the day by \+30 min from here/.test(l)));
	assert.ok(lines.some((l) => /^Day 2 · 12:00 Lunch: the group added "Tea shop" at 13:30 beside it/.test(l)));

	// with no live copy to compare, only a skip can be checked
	const blind = groupTouches({ oldDays: null, newDays: NEW, records });
	assert.equal(blind.length, 1);
	assert.match(blind[0], /a stop the group skipped .* isn't in this build as written/);
	// a put-back skip (null) and records on other days say nothing
	assert.deepEqual(
		groupTouches({ oldDays: OLD, newDays: NEW, records: { [`skip:${museumKey}`]: null, 'shift:2031-01-01': [{ from: 600, min: 10 }] } }),
		[],
	);
});

test('the group’s records come from a token trip’s database, opened with its key; an approval trip or a dead line is skipped without a word of the error', async () => {
	const keys = await recordKeys(KEY);
	const db = {};
	for (const [rid, v] of [
		['shift:2030-02-02', [{ from: 720, min: 30 }]],
		['tick:x', true],
	]) {
		const hid = await recordHid(keys.mac, rid);
		db[hid] = { c: await sealRecord(keys.enc, TRIP, hid, { r: rid, v, n: 'Ann' }), u: 1, d: 'device01' };
	}
	const sync = { url: 'https://example-default-rtdb.firebaseio.com', trip: TRIP, writeToken: 'w'.repeat(32), syncKey: KEY };
	let asked = '';
	const ok = await groupRecords(sync, { fetch: async (u) => ((asked = u), { ok: true, json: async () => db }) });
	assert.equal(asked, `${sync.url}/trips/${TRIP}/r.json`);
	assert.deepEqual(ok.records, { 'shift:2030-02-02': [{ from: 720, min: 30 }], 'tick:x': true });
	assert.match((await groupRecords({ ...sync, approval: true })).why, /device approval/);
	const down = await groupRecords(sync, {
		fetch: async () => {
			throw new Error(`connect failed to ${sync.url}/trips/${TRIP}`);
		},
	});
	assert.equal(down.why, 'the database is out of reach');

	// the publish prints the heads-up, and nothing secret
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'group-check-'));
	fs.writeFileSync(path.join(dir, 'demo.json'), JSON.stringify(sync));
	const NEW = [
		day([stop('09:00', 'Breakfast', 'inn'), stop('10:00', 'Museum', 'museum'), stop('12:00', 'Lunch', 'ramen'), stop('15:00', 'Tower', 'tower')]),
	];
	const out = [];
	await groupHeadsUp('demo', page(OLD), page(NEW), {
		syncDir: dir,
		log: (s) => out.push(s),
		fetch: async () => ({ ok: true, json: async () => db }),
	});
	assert.match(
		out.join('\n'),
		/heads-up: this build changes stops the group acted on \(it still publishes\):\n {4}Day 2 · 12:00 Lunch: the group moved the day by \+30 min/,
	);
	for (const secret of [KEY, TRIP, sync.writeToken]) assert.ok(!out.join('\n').includes(secret));
	out.length = 0;
	await groupHeadsUp('demo', page(OLD), page(OLD), {
		syncDir: dir,
		log: (s) => out.push(s),
		fetch: async () => ({ ok: true, json: async () => db }),
	});
	assert.deepEqual(out, ['  group check: nothing the group did is touched']);
	out.length = 0;
	await groupHeadsUp('other', page(OLD), page(NEW), { syncDir: dir, log: (s) => out.push(s) });
	assert.deepEqual(out, [], 'a trip without group sync: nothing said');
	fs.rmSync(dir, { recursive: true, force: true });
});
