// The autopilot's live records (ADR-20261129-live-trip-data): on a trip with group sync, what the autopilot read (the
// forecast, today's official warnings and the notices) goes to the phones as group-sync records instead of a publish.
//  - liveRecords: the three side files as records: fc:<date> (one trip day's forecast for every forecast spot), fcat
//    (when the forecast was checked and its source), warn (the warnings and their check) and ntc:<id> (one notice).
//  - toSend: only the records that changed since the last send, and a cleared (null) record for a notice that's gone.
//  - liveBody: the changes sealed and named as the page seals them (engine/src/core/sync.mjs), each carrying the trip's
//    write token, as one all-or-nothing PATCH; sendLive sends it.
// A token trip only: on a trip with device approval only a signed-in, approved device may write, so the autopilot keeps
// publishing there. The sync file (~/.config/relaxjer/sync/<slug>.json) is read here and never printed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { canon, changes, cleanLive, recordHid, recordKeys, sealRecord } from '../../engine/src/core/sync.mjs';

/** the device the autopilot writes as: a fixed sync id, so its records sort and read the same from every run */
export const LIVE_DEV = 'autopilot';
/** a sealed record's text may be at most this long (scripts/sync/database.rules.json, `c`) */
export const MAX_C = 4096;

/** the trip's sync settings for live records, or why it has none ({ off: reason }) */
export function liveSync(slug, { dir = path.join(os.homedir(), '.config', 'relaxjer', 'sync'), read = fs.readFileSync } = {}) {
	let s;
	try {
		s = JSON.parse(read(path.join(dir, `${slug}.json`), 'utf8'));
	} catch {
		return { off: 'no group sync for this trip' };
	}
	if (s.approval === true) return { off: 'the trip uses device approval: only a signed-in device may write' };
	if (!/^https:\/\/[a-z0-9-]+\.([a-z0-9-]+\.firebasedatabase\.app|firebaseio\.com)\/?$/.test(s.url || ''))
		return { off: 'the sync file has no database url' };
	if (!/^[A-Za-z0-9_-]{16,}$/.test(s.trip || '') || !/^[A-Za-z0-9_-]{32,}$/.test(s.writeToken || '') || !/^[A-Za-z0-9_-]{43}$/.test(s.syncKey || ''))
		return { off: 'the sync file is incomplete' };
	return { url: s.url.replace(/\/$/, ''), trip: s.trip, token: s.writeToken, key: s.syncKey };
}

/**
 * The live records the side files make, by record id, each value cleaned as the page will clean it (a value that
 * doesn't fit is left out, so the page never drops what was sent). forecast = forecast.json, warnings = warnings.json,
 * notices = notices.json's list (already checked against the agent's limits by the run); onDrop(record id) hears of
 * each one left out, so the run can say so.
 */
export function liveRecords({ forecast = null, warnings = null, notices = [], onDrop = () => {} } = {}) {
	const out = {};
	const put = (rid, v) => {
		const c = cleanLive(rid, v);
		if (c != null) out[rid] = c;
		else onDrop(rid);
	};
	for (const [date, spots] of Object.entries((forecast && forecast.days) || {})) put(`fc:${date}`, spots);
	if (forecast && forecast.checked) put('fcat', { checked: forecast.checked, at: forecast.at || null, source: forecast.source || '' });
	if (warnings && warnings.checked) put('warn', { checked: warnings.checked, reported: warnings.reported || null, spots: warnings.spots || {} });
	for (const n of Array.isArray(notices) ? notices : []) if (n && n.id) put(`ntc:${n.id}`, n);
	return out;
}

/**
 * [record id, value or null] for what changed since `sent` (the records the last successful send carried). A notice
 * gone from the list is sent once as null, which the phones take as removed; a day's forecast is never cleared (a
 * past day stops showing on its own).
 */
export function toSend(records, sent = {}) {
	return changes(sent, records).filter(([rid, v]) => v !== null || rid.startsWith('ntc:'));
}

/** what the last send leaves to remember: the records as sent, cleared notices dropped */
export function afterSend(sent, list) {
	const next = { ...sent };
	for (const [rid, v] of list) {
		if (v === null) delete next[rid];
		else next[rid] = v;
	}
	return next;
}

/**
 * The PATCH body for a list of changes: { <record name>: { c, u, d, k } }, sealed as the page seals (the trip and the
 * name bound in), each a strictly newer version (u, the time of this send). Throws when a record is too long for the
 * rules, naming it, so nothing half-goes.
 */
export async function liveBody(sync, list, { now = Date.now(), keys = null } = {}) {
	const k = keys || (await recordKeys(sync.key));
	const body = {};
	for (const [rid, v] of list) {
		const hid = await recordHid(k.mac, rid);
		const c = await sealRecord(k.enc, sync.trip, hid, { r: rid, v, n: 'Autopilot' });
		if (c.length > MAX_C) throw new Error(`record ${rid.split(':')[0]} is ${c.length} characters, over the ${MAX_C} the database takes`);
		body[hid] = { c, u: now, d: LIVE_DEV, k: sync.token };
	}
	return body;
}

/** send the body; resolves to { ok, status }. fetch is the caller's (tests pass a stand-in) */
export async function sendLive(sync, body, { fetch: f = fetch } = {}) {
	if (!Object.keys(body).length) return { ok: true, status: 0 };
	const r = await f(`${sync.url}/trips/${sync.trip}/r.json?print=silent`, { method: 'PATCH', body: JSON.stringify(body) });
	return { ok: r.ok, status: r.status };
}

/**
 * One record of a send as a line for the run's log: its id and a short value, worded as `pnpm sync live` words them
 * (scripts/sync/sync.mjs liveReport). Values are cleaned records (cleanLive); text in them came from outside pages, so
 * control and direction characters are dropped and long text is cut.
 */
export function recordLine(rid, v) {
	const clip = (s, n = 90) => {
		const t = String(s ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '');
		return t.length > n ? `${t.slice(0, n - 1)}…` : t;
	};
	if (v === null) return `${rid}: cleared`;
	const kind = String(rid).split(':')[0];
	if (kind === 'fc')
		return `${rid}: ${clip(
			Object.entries(v)
				.map(([spot, d]) => `${spot} ${d.tmin}°/${d.tmax}°${d.snow ? ` snow ${d.snow}` : ''}`)
				.join(', '),
			160,
		)}`;
	if (kind === 'fcat') return `fcat: checked ${v.checked}${v.at ? ` at ${v.at}` : ''} (${clip(v.source, 40) || 'no source'})`;
	if (kind === 'warn') {
		const list = Object.entries(v.spots || {}).flatMap(([spot, ws]) => ws.map((w) => `${spot}: ${clip(w.en, 60)} (${w.level})`));
		return `warn: checked ${v.checked}: ${list.length ? clip(list.join('; '), 200) : 'none in force'}`;
	}
	if (kind === 'ntc')
		return `${rid}: ${v.date} ${clip(v.place, 40)} · ${v.kind}${v.owner ? '' : ' (unconfirmed)'} · ${clip(Array.isArray(v.text) ? v.text[1] : v.text)}`;
	return `${rid}: ${clip(JSON.stringify(v))}`;
}

/** after this many runs in a row that couldn't send, the planner gets a push (one, until a send works again) */
export const FAIL_ALERT = 2;

/**
 * One run's live step, in place of a publish: work out what changed since the last send (`mem.sent`), seal it and send
 * it. A send that works remembers what it carried; one that fails leaves the memory as it was, so the next run sends
 * the same changes again, and the FAIL_ALERT-th failure in a row pushes one alert. A dry run seals (so a record too long
 * still shows) and lists each record it would send (recordLine), but sends nothing and remembers nothing. Returns { ok, n (records in this send), mem (to save) }.
 */
export async function liveStep({ sync, records, mem = {}, dry = false, log = () => {}, alert = async () => {}, now = Date.now(), fetch: f = fetch }) {
	const sent = mem.sent || {};
	const failures = mem.failures || 0;
	const list = toSend(records, sent);
	const cleared = list.filter(([, v]) => v === null).length;
	log(`  live: ${list.length} record${list.length === 1 ? '' : 's'} changed${cleared ? ` (${cleared} cleared)` : ''}`);
	try {
		const body = await liveBody(sync, list, { now });
		if (dry) {
			for (const [rid, v] of list) log(`    ${recordLine(rid, v)}`);
			log('  dry run: sealed, not sent');
			return { ok: true, n: list.length, mem };
		}
		const r = await sendLive(sync, body, { fetch: f });
		if (!r.ok) throw new Error(`the database answered ${r.status}`);
		if (list.length) log(`  live: sent ${list.length}`);
		return { ok: true, n: list.length, mem: { sent: afterSend(sent, list), failures: 0, at: new Date(now).toISOString() } };
	} catch (e) {
		if (dry) {
			log(`  live: would not send (${e.message})`);
			return { ok: false, n: list.length, mem, why: e.message };
		}
		const next = { ...mem, sent, failures: failures + 1 };
		log(`  live: not sent (${e.message}); the next run tries again`);
		if (next.failures === FAIL_ALERT)
			await alert('live updates failed', `${FAIL_ALERT} runs in a row couldn't send the page's updates; the phones show the last ones they got.`);
		return { ok: false, n: list.length, mem: next, why: e.message };
	}
}

/** two record sets carry the same values (key order aside) */
export const sameRecords = (a, b) => canon(a) === canon(b);
