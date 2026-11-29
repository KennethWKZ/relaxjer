// The autopilot's live records (ADR-20261129-live-trip-data): their shapes (engine/src/core/sync.mjs cleanLive), the
// record crypto the page and the writer share, what a run sends (scripts/autopilot/live.mjs) and what `pnpm sync live`
// lists (scripts/sync/sync.mjs). Synthetic data only: no real trip, key or database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { cleanLive, cleanRecord, LIVE_KINDS, openRecord, recordHid, recordKeys, sealRecord } from '../../engine/src/core/sync.mjs';
import { afterSend, LIVE_DEV, liveBody, liveRecords, liveSync, MAX_C, sendLive, toSend } from '../../scripts/autopilot/live.mjs';
import { liveReport, openLive } from '../../scripts/sync/sync.mjs';
import { fakeRtdb } from '../support/fake-rtdb.mjs';

const KEY = 'k'.repeat(43);
const TRIP = 'T'.repeat(22);
const TOKEN = 'w'.repeat(32);
const SYNC = { url: 'https://example-default-rtdb.asia-southeast1.firebasedatabase.app', trip: TRIP, token: TOKEN, key: KEY };
const day = (o = {}) => ({ tmin: -7, tmax: -2, rain: 60, mm: 4, code: 73, ...o });
const notice = (o = {}) => ({
	id: 'agent:hill:2030-02-02:notice',
	kind: 'notice',
	date: '2030-02-02',
	place: 'hill',
	text: ['测试：山顶缆车下午可能停', 'Test: the summit lift may stop in the afternoon'],
	source: 'https://example.org/test/notice',
	owner: false,
	checked: '2030-02-02',
	by: 'agent',
	...o,
});
const FC = {
	checked: '2030-02-02',
	at: '2030-02-01T20:30:00Z',
	source: 'tenki.jp',
	days: { '2030-02-02': { spot: day({ snow: 14.2, wind: 11.4, src: 'tenki' }) }, '2030-02-03': { spot: day() } },
};
const WARN = {
	checked: '2030-02-02T01:00:00.000Z',
	reported: '2030-02-02T09:50:00+09:00',
	spots: { spot: [{ code: '06', zh: '大雪警报', ja: '大雪警報', en: 'Heavy snow warning', level: 'warning' }] },
};

test('live records: each kind keeps the shape the page reads, and anything else is left out', () => {
	assert.deepEqual(LIVE_KINDS, ['fc', 'fcat', 'warn', 'ntc']);
	assert.deepEqual(
		cleanLive('fc:2030-02-02', { spot: day({ extra: 'x', src: 'tenki' }) }),
		{ spot: { ...day(), src: 'tenki' } },
		'only the numbers and the source',
	);
	assert.equal(cleanLive('fc:tomorrow', { spot: day() }), undefined, 'a day is a date');
	assert.equal(cleanLive('fc:2030-02-02', { spot: { tmin: 1 } }), undefined, 'a day needs its low and high');
	assert.equal(cleanLive('fc:2030-02-02', { 'a spot': day() }), undefined, 'a spot is a plain key');
	assert.deepEqual(cleanLive('fcat', { checked: '2030-02-02', at: 'soon', source: 'tenki.jp' }), {
		checked: '2030-02-02',
		at: null,
		source: 'tenki.jp',
	});
	assert.equal(cleanLive('fcat:x', { checked: '2030-02-02' }), undefined, 'one fcat record per trip');
	const warn = cleanLive('warn', { ...WARN, spots: { spot: [...WARN.spots.spot, { code: '99', en: 'Made up', level: 'severe' }] } });
	assert.deepEqual(
		warn.spots.spot.map((w) => w.en),
		['Heavy snow warning'],
		'a level the page doesn’t know is dropped',
	);
	assert.equal(cleanLive('warn', { spots: {} }), undefined, 'warnings need their check time');
	const n = cleanLive(`ntc:${notice().id}`, notice({ extra: 'x' }));
	assert.equal(n.extra, undefined);
	assert.equal(n.owner, false);
	assert.ok(
		cleanLive('ntc:agent:示範食堂:2030-02-02:closed', notice({ place: '示範食堂', kind: 'closed', owner: true })),
		'a food option’s own name',
	);
	assert.equal(cleanLive('ntc:x', notice({ source: 'javascript:alert(1)' })), undefined, 'a source opens only as http(s)');
	assert.equal(cleanLive('ntc:x', notice({ text: ['只有中文'] })), undefined, 'words in both languages');
	assert.equal(cleanLive('ntc:x', null), null, 'cleared');
	assert.equal(cleanLive('stop:x', { id: 'x' }), undefined, 'not a live kind');
	assert.deepEqual(cleanRecord('fc:2030-02-02', { spot: day() }), { spot: day() }, 'a phone takes them like any record');
});

test('the record crypto the page and the writer share: sealed with the trip and name bound in, the format phones already read', async () => {
	const keys = await recordKeys(KEY);
	const rid = 'stop:abc';
	const hid = await recordHid(keys.mac, rid);
	assert.match(hid, /^[A-Za-z0-9_-]{22}$/);
	const v = { id: 'abc', day: 'd1', t: '10:00', name: 'Test place', q: 'Test place', lat: 1, lng: 2, gpid: null, addr: '' };
	const rec = { c: await sealRecord(keys.enc, TRIP, hid, { r: rid, v, n: 'Ann' }), u: 5, d: 'device01' };
	assert.deepEqual(await openRecord(keys, TRIP, hid, rec), [rid, { v, u: 5, d: 'device01', n: 'Ann' }]);
	assert.equal(await openRecord(keys, 'X'.repeat(22), hid, rec), null, 'another trip');
	assert.equal(await openRecord(keys, TRIP, await recordHid(keys.mac, 'stop:other'), rec), null, 'copied under another name');
	assert.equal(await openRecord(await recordKeys('j'.repeat(43)), TRIP, hid, rec), null, 'another key');

	// the page sealed records this way before the code moved into core: a phone's old records still open, and a phone
	// on an older page opens what the writer seals
	const raw = await crypto.subtle.importKey(
		'raw',
		Uint8Array.from(atob(KEY.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
		'HKDF',
		false,
		['deriveKey'],
	);
	const derive = (info, alg, use) =>
		crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode(info) }, raw, alg, false, use);
	const mac = await derive('relaxjer sync name', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign']);
	const enc = await derive('relaxjer sync record', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']);
	const b64u = (u8) => Buffer.from(u8).toString('base64url');
	const oldHid = b64u(new Uint8Array(await crypto.subtle.sign('HMAC', mac, new TextEncoder().encode(rid)))).slice(0, 22);
	assert.equal(oldHid, hid, 'the same name');
	const [iv, ct] = rec.c.split('.');
	const pt = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: Buffer.from(iv, 'base64url'), additionalData: new TextEncoder().encode(`${TRIP}/${hid}`) },
		enc,
		Buffer.from(ct, 'base64url'),
	);
	assert.equal(JSON.parse(new TextDecoder().decode(pt)).r, rid, 'the old page’s open reads the shared seal');
});

test('a run’s records: the forecast by day, its check, the warnings and each notice; only what changed is sent', () => {
	const recs = liveRecords({ forecast: FC, warnings: WARN, notices: [notice(), { id: 'bad', kind: 'gossip' }] });
	assert.deepEqual(Object.keys(recs).sort(), ['fc:2030-02-02', 'fc:2030-02-03', 'fcat', `ntc:${notice().id}`, 'warn']);
	assert.deepEqual(recs.fcat, { checked: '2030-02-02', at: '2030-02-01T20:30:00Z', source: 'tenki.jp' });
	assert.deepEqual(liveRecords({}), {}, 'nothing read, nothing sent');
	const dropped = [];
	liveRecords({ notices: [notice({ source: 'not a link' })], onDrop: (rid) => dropped.push(rid) });
	assert.deepEqual(dropped, [`ntc:${notice().id}`], 'a notice that can’t go live is named, so the run says so');

	const first = toSend(recs, {});
	assert.equal(first.length, 5, 'the first run sends everything');
	const sent = afterSend({}, first);
	assert.deepEqual(toSend(recs, sent), [], 'nothing new, nothing sent');

	// an hour later: Day 2's high moved, the check time moved, the notice is gone
	const later = liveRecords({
		forecast: { ...FC, at: '2030-02-02T05:00:00Z', days: { ...FC.days, '2030-02-03': { spot: day({ tmax: 1 }) } } },
		warnings: WARN,
		notices: [],
	});
	const next = toSend(later, sent);
	assert.deepEqual(next.map(([rid]) => rid).sort(), ['fc:2030-02-03', 'fcat', `ntc:${notice().id}`]);
	assert.equal(next.find(([rid]) => rid.startsWith('ntc:'))[1], null, 'a notice that’s gone is cleared once');
	const sent2 = afterSend(sent, next);
	assert.equal(sent2[`ntc:${notice().id}`], undefined);
	assert.deepEqual(toSend(later, sent2), [], 'and not again');
	// a day that drops out of the forecast is never cleared: a past day stops showing on its own
	const { days } = FC;
	assert.deepEqual(
		toSend(
			liveRecords({ forecast: { ...FC, days: { '2030-02-03': days['2030-02-03'] } } }),
			afterSend({}, toSend(liveRecords({ forecast: FC }), {})),
		),
		[],
	);
});

test('the body a run sends: each record sealed and named as the page reads it, from the autopilot, with the token, never too long', async () => {
	const list = toSend(liveRecords({ forecast: FC, warnings: WARN, notices: [notice()] }), {});
	const body = await liveBody(SYNC, list, { now: 1_900_000_000_000 });
	const keys = await recordKeys(KEY);
	assert.equal(Object.keys(body).length, list.length);
	for (const [rid, v] of list) {
		const hid = await recordHid(keys.mac, rid);
		const rec = body[hid];
		assert.ok(rec, rid);
		assert.equal(rec.u, 1_900_000_000_000);
		assert.equal(rec.d, LIVE_DEV);
		assert.match(rec.d, /^[A-Za-z0-9_-]{6,24}$/, 'a device id the rules take');
		assert.equal(rec.k, TOKEN);
		assert.ok(rec.c.length <= MAX_C);
		const opened = await openRecord(keys, TRIP, hid, rec, cleanLive);
		assert.deepEqual(opened[1].v, v, `${rid} opens as sent`);
	}
	// a record too long for the database is refused before anything is sent, naming only its kind
	const padded = [['fc:2030-02-02', Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`spot${i}`, day({ snow: 1, wind: 1, src: 'tenki' })]))]];
	await assert.rejects(liveBody(SYNC, padded), /record fc is \d+ characters, over the 4096/);
});

test('sending: one PATCH to the trip’s records, nothing at all when nothing changed; the stand-in database takes it as the rules do', async () => {
	const calls = [];
	const stub = async (url, init) => (calls.push([url, init]), { ok: true, status: 200 });
	assert.deepEqual(await sendLive(SYNC, {}, { fetch: stub }), { ok: true, status: 0 });
	assert.equal(calls.length, 0);
	const body = await liveBody(SYNC, toSend(liveRecords({ forecast: FC }), {}));
	await sendLive(SYNC, body, { fetch: stub });
	assert.equal(calls[0][0], `${SYNC.url}/trips/${TRIP}/r.json?print=silent`);
	assert.equal(calls[0][1].method, 'PATCH');
	assert.deepEqual(JSON.parse(calls[0][1].body), body);

	const server = http.createServer((req, res) => {
		if (!fakeRtdb(req, res, new URL(req.url, 'http://127.0.0.1'))) res.writeHead(404).end();
	});
	await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
	const base = `http://127.0.0.1:${server.address().port}`;
	const ns = `live-${process.pid}`;
	const local = { ...SYNC, url: `${base}/__rtdb` };
	const inNs = (url, init) => fetch(`${url}&ns=${ns}`, init);
	try {
		await fetch(`${base}/__rtdb-admin/key?trip=${TRIP}&ns=${ns}`, { method: 'POST', body: TOKEN });
		const now = Date.now();
		const r1 = await sendLive(local, await liveBody(local, toSend(liveRecords({ forecast: FC, warnings: WARN, notices: [notice()] }), {}), { now }), {
			fetch: inNs,
		});
		assert.equal(r1.ok, true, 'a token trip takes the autopilot’s records');
		const r2 = await sendLive(
			local,
			await liveBody({ ...local, token: 'x'.repeat(32) }, [['fcat', { checked: '2030-02-03', at: null, source: '' }]], { now: now + 1 }),
			{ fetch: inNs },
		);
		assert.equal(r2.ok, false, 'not without the trip’s token');
		const r3 = await sendLive(local, await liveBody(local, [['fcat', { checked: '2030-02-01', at: null, source: '' }]], { now: now - 1 }), {
			fetch: inNs,
		});
		assert.equal(r3.ok, false, 'never an older version over a newer one');

		// what `pnpm sync live` reads back
		const stored = await (await fetch(`${base}/__rtdb/trips/${TRIP}/r.json?ns=${ns}`)).json();
		const live = await openLive(stored, { trip: TRIP, syncKey: KEY });
		assert.deepEqual(Object.keys(live).sort(), ['fc:2030-02-02', 'fc:2030-02-03', 'fcat', `ntc:${notice().id}`, 'warn']);
		const lines = liveReport(live, { now: now + 5 * 60000 });
		assert.match(
			lines[0],
			/^forecast: checked 2030-02-02 at 2030-02-01T20:30:00Z \(tenki\.jp\), sent 5 min ago; 2 days \(2030-02-02 to 2030-02-03\)$/,
		);
		assert.match(lines[1], /^warnings: checked .*: spot: Heavy snow warning \(warning\)$/);
		assert.equal(lines[2], 'notices: 1');
		assert.match(lines[3], /2030-02-02 hill · notice \(unconfirmed\) · Test: the summit lift may stop .* · example\.org$/);
		const out = lines.join('\n');
		for (const secret of [KEY, TOKEN, TRIP]) assert.ok(!out.includes(secret), 'no key, token or trip id in what it prints');

		// a notice cleared on a later run is gone from the list
		await sendLive(local, await liveBody(local, [[`ntc:${notice().id}`, null]], { now: now + 2 }), { fetch: inNs });
		const after = await openLive(await (await fetch(`${base}/__rtdb/trips/${TRIP}/r.json?ns=${ns}`)).json(), { trip: TRIP, syncKey: KEY });
		assert.equal(after[`ntc:${notice().id}`], undefined);
		assert.match(liveReport(after).join('\n'), /notices: 0/);
	} finally {
		server.close();
	}
});

test('which trips send live records: a token trip with a complete sync file; approval trips keep publishing', () => {
	const file = (o) => ({ read: () => JSON.stringify({ url: SYNC.url, trip: TRIP, writeToken: TOKEN, syncKey: KEY, ...o }) });
	assert.deepEqual(liveSync('demo', file({})), { url: SYNC.url, trip: TRIP, token: TOKEN, key: KEY });
	assert.match(liveSync('demo', file({ approval: true })).off, /device approval/);
	assert.match(liveSync('demo', file({ writeToken: 'short' })).off, /incomplete/);
	assert.match(liveSync('demo', file({ url: 'http://example.org' })).off, /database url/);
	assert.match(
		liveSync('demo', {
			read: () => {
				throw new Error('ENOENT');
			},
		}).off,
		/no group sync/,
	);
	assert.ok(!JSON.stringify(liveSync('demo', file({ approval: true }))).includes(KEY), 'a refusal never carries the key');
});

test('a dry run’s line per record: its id and a short value, every kind, a cleared notice, nothing unprintable', async () => {
	const { recordLine } = await import('../../scripts/autopilot/live.mjs');
	const lines = toSend(liveRecords({ forecast: FC, warnings: WARN, notices: [notice()] }), {}).map(([rid, v]) => recordLine(rid, v));
	assert.deepEqual(lines.sort(), [
		'fc:2030-02-02: spot -7°/-2° snow 14.2',
		'fc:2030-02-03: spot -7°/-2°',
		'fcat: checked 2030-02-02 at 2030-02-01T20:30:00Z (tenki.jp)',
		'ntc:agent:hill:2030-02-02:notice: 2030-02-02 hill · notice (unconfirmed) · Test: the summit lift may stop in the afternoon',
		'warn: checked 2030-02-02T01:00:00.000Z: spot: Heavy snow warning (warning)',
	]);
	assert.equal(recordLine('ntc:agent:hill:2030-02-02:notice', null), 'ntc:agent:hill:2030-02-02:notice: cleared');
	assert.equal(
		recordLine('warn', { checked: '2030-02-02T01:00:00.000Z', spots: { spot: [] } }),
		'warn: checked 2030-02-02T01:00:00.000Z: none in force',
	);
	const odd = recordLine('ntc:x', { ...notice(), owner: true, text: ['', `Lift‮ shut\u0007 ${'z'.repeat(200)}`] });
	assert.ok(!odd.includes('‮') && !odd.includes('\u0007'), 'direction and control characters dropped');
	assert.ok(odd.endsWith('…') && odd.length < 160, 'long text cut');
	assert.ok(!odd.includes('(unconfirmed)'), 'the place’s own word is not marked unconfirmed');
});

test('a run’s live step: sends what changed and remembers it; a failure is tried again, and the second in a row alerts once', async () => {
	const { liveStep, FAIL_ALERT } = await import('../../scripts/autopilot/live.mjs');
	assert.equal(FAIL_ALERT, 2);
	const records = liveRecords({ forecast: FC, warnings: WARN, notices: [notice()] });
	const alerts = [];
	const alert = async (stage) => alerts.push(stage);
	let calls = 0;
	const up = async () => (calls++, { ok: true, status: 200 });
	const down = async () => (calls++, { ok: false, status: 503 });

	const first = await liveStep({ sync: SYNC, records, mem: {}, alert, fetch: up, now: 1000 });
	assert.equal(first.ok, true);
	assert.equal(first.n, 5);
	assert.deepEqual(Object.keys(first.mem.sent).sort(), Object.keys(records).sort(), 'what was sent is remembered');
	assert.equal(first.mem.failures, 0);

	const same = await liveStep({ sync: SYNC, records, mem: first.mem, alert, fetch: up, now: 2000 });
	assert.equal(same.n, 0);
	assert.equal(calls, 1, 'nothing changed: no request at all');

	// the database is down for three runs, then back
	const changed = { ...records, fcat: { ...records.fcat, at: '2030-02-02T05:00:00Z' } };
	const f1 = await liveStep({ sync: SYNC, records: changed, mem: first.mem, alert, fetch: down, now: 3000 });
	assert.equal(f1.ok, false);
	assert.match(f1.why, /503/);
	assert.deepEqual(f1.mem.sent, first.mem.sent, 'a failed send changes nothing remembered, so the next run sends it again');
	assert.deepEqual(alerts, [], 'one failure: no alert yet');
	const f2 = await liveStep({ sync: SYNC, records: changed, mem: f1.mem, alert, fetch: down, now: 4000 });
	assert.equal(f2.mem.failures, 2);
	assert.deepEqual(alerts, ['live updates failed'], 'the second in a row alerts');
	const f3 = await liveStep({ sync: SYNC, records: changed, mem: f2.mem, alert, fetch: down, now: 5000 });
	assert.equal(alerts.length, 1, 'and only once');
	const back = await liveStep({ sync: SYNC, records: changed, mem: f3.mem, alert, fetch: up, now: 6000 });
	assert.equal(back.ok, true);
	assert.equal(back.n, 1, 'the change that waited goes now');
	assert.equal(back.mem.failures, 0);

	// a dry run seals, sends nothing, remembers nothing; a record too long is a problem it reports, not a crash
	const before = calls;
	const said = [];
	const dry = await liveStep({ sync: SYNC, records: changed, mem: first.mem, dry: true, alert, fetch: up, log: (s) => said.push(s) });
	assert.equal(dry.ok, true);
	assert.equal(dry.mem, first.mem);
	assert.equal(calls, before);
	assert.deepEqual(
		said.filter((s) => s.startsWith('    ')),
		['    fcat: checked 2030-02-02 at 2030-02-02T05:00:00Z (tenki.jp)'],
		'a dry run lists each record it would send, by id and a short value',
	);
	const tooLong = { 'fc:2030-02-02': Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`spot${i}`, day()])) };
	const bad = await liveStep({ sync: SYNC, records: tooLong, mem: {}, dry: true, alert, fetch: up });
	assert.equal(bad.ok, false);
	assert.match(bad.why, /over the 4096/);
});

test('on the phone: live records go into a state of their own, a cleared notice stays as null, and none is ever sent back', async () => {
	const { applyRecords, recordsOf } = await import('../../engine/src/core/sync.mjs');
	const st = applyRecords(
		{},
		[
			['fcat', { checked: '2030-02-02', at: null, source: 'tenki.jp' }],
			[`ntc:${notice().id}`, cleanLive(`ntc:${notice().id}`, notice())],
		],
		() => false,
	);
	assert.deepEqual(Object.keys(st.live).sort(), ['fcat', `ntc:${notice().id}`]);
	const cleared = applyRecords(st, [[`ntc:${notice().id}`, null]], () => false);
	assert.equal(cleared.live[`ntc:${notice().id}`], null, 'kept as cleared');
	assert.ok(`ntc:${notice().id}` in cleared.live);
	assert.deepEqual(
		recordsOf(cleared, () => false),
		{},
		'a phone never sends these records back',
	);
});

test('what the page shows: the newer check wins between the built copy and the live records', async () => {
	const { withLive, closedPairs } = await import('../../engine/src/core/notice.mjs');
	const built = {
		forecast: {
			checked: '2030-02-02',
			at: '2030-02-01T20:30:00Z',
			source: 'tenki.jp',
			days: { '2030-02-02': { spot: day() }, '2030-02-03': { spot: day() } },
		},
		warnings: WARN,
		notices: [notice(), notice({ id: 'agent:inn:2030-02-03:closed', kind: 'closed', owner: true, place: 'inn', date: '2030-02-03' })],
	};
	assert.deepEqual(withLive(built, {}), { ...built }, 'nothing live: the built copy');
	// a newer live forecast: its check, its days over the built ones
	const fresh = withLive(built, {
		fcat: { checked: '2030-02-02', at: '2030-02-02T05:00:00Z', source: 'tenki.jp' },
		'fc:2030-02-03': { spot: day({ tmax: 4 }) },
	});
	assert.equal(fresh.forecast.at, '2030-02-02T05:00:00Z');
	assert.equal(fresh.forecast.days['2030-02-03'].spot.tmax, 4);
	assert.deepEqual(fresh.forecast.days['2030-02-02'], built.forecast.days['2030-02-02'], 'a day it didn’t send keeps the built one');
	// an older live forecast (a fresh publish came after it) never overrules the built copy
	const stale = withLive(built, {
		fcat: { checked: '2030-02-01', at: '2030-02-01T05:00:00Z', source: 'x' },
		'fc:2030-02-03': { spot: day({ tmax: 9 }) },
	});
	assert.equal(stale.forecast, built.forecast);
	// warnings: the newer check
	const lifted = { checked: '2030-02-02T03:00:00Z', reported: null, spots: { spot: [] } };
	assert.deepEqual(withLive(built, { warn: lifted }).warnings, lifted);
	assert.equal(withLive(built, { warn: { ...lifted, checked: '2030-02-01T00:00:00Z' } }).warnings, WARN);
	// notices: a new one joins, a cleared one hides the built copy, an older one doesn't replace a newer built one
	const added = notice({ id: 'jr:stn:2030-02-02', place: 'stn', checked: '2030-02-02' });
	const n1 = withLive(built, { [`ntc:${added.id}`]: added, [`ntc:${notice().id}`]: null });
	assert.deepEqual(n1.notices.map((n) => n.id).sort(), ['agent:inn:2030-02-03:closed', added.id]);
	const n2 = withLive(built, { [`ntc:${notice().id}`]: notice({ checked: '2030-02-01', text: ['旧', 'old'] }) });
	assert.equal(n2.notices.find((n) => n.id === notice().id).text[1], notice().text[1]);
	// the closed days the notices make
	assert.deepEqual(closedPairs(n1.notices), [['inn', '2030-02-03']]);
	assert.deepEqual(closedPairs(withLive(built, { 'ntc:agent:inn:2030-02-03:closed': null }).notices), []);
});
