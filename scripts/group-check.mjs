// Before a publish: does this build change a stop the group already acted on? (ADR-20261129-live-trip-data)
// A skip is keyed to a planned stop as written (its time, name and place: Plan.stopKeys), a push-back starts from a
// planned stop's start, and an added stop sits between two planned ones. Edit one of those in data.js and, once the new
// page is live, the skip quietly stops matching, the push-back starts from nothing, or the added stop's neighbours
// move. This reads the group's records from the trip's group sync and warns, naming the day and the stop; it never
// stops the publish (the planner may mean it). A token trip only: an approval trip's records open only to a signed-in
// device. The plans compared are the inert JSON each page carries, never its script. Pure parts (planOf, groupTouches) are tested in tests/unit/group-check.test.mjs.
import { cleanRecord, openRecord, recordKeys } from '../engine/src/core/sync.mjs';
import { stopKeys } from '../engine/src/core/plan.mjs';

/**
 * the plan a built page carries: its stops as the build ships them, inert JSON (<script type="application/json"
 * id="rj-plan">), parsed and never run, since the live copy comes from the host and code in it must not run on the
 * planner's laptop. { DAYS } or null for a page built before the block existed, or one that doesn't parse
 */
export function planOf(html) {
	const m = /<script type="application\/json" id="rj-plan">([\s\S]*?)<\/script>/.exec(String(html || ''));
	if (!m) return null;
	try {
		const days = JSON.parse(m[1]);
		return Array.isArray(days) ? { DAYS: days } : null;
	} catch {
		return null;
	}
}

const en = (v) => (Array.isArray(v) ? v[1] || v[0] : v) || '';
const startOf = (t) => {
	const m = /(\d{1,2}):(\d{2})/.exec(en(t) || (Array.isArray(t) ? t[0] : ''));
	return m ? +m[1] * 60 + +m[2] : null;
};
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** each day's planned stops: { key, start, name } in schedule order */
function stopsOf(days) {
	const out = {};
	for (const d of days || []) {
		const keys = stopKeys(d);
		out[d.id] = {
			date: d.date,
			stops: (d.schedule || []).map((it, i) => ({ key: keys[i], start: startOf(it.t), name: en(it.what) })),
		};
	}
	return out;
}

/**
 * What the new plan changes under the group's own changes. oldDays / newDays = the live page's and the build's DAYS
 * (oldDays may be null when the live copy couldn't be read: then only skips are checked), records = { record id: value }
 * from group sync. Returns ["Day 2 · 10:00 Museum: …"] lines, one per thing worth a look.
 */
export function groupTouches({ oldDays, newDays, records }) {
	const NEW = stopsOf(newDays);
	const OLD = oldDays ? stopsOf(oldDays) : null;
	const newKeys = new Set(Object.values(NEW).flatMap((d) => d.stops.map((s) => s.key)));
	const oldStop = (key) => {
		for (const [id, d] of Object.entries(OLD || {})) {
			const s = d.stops.find((x) => x.key === key);
			if (s) return { day: id, ...s };
		}
		return null;
	};
	const label = (day, s) => `${day.replace(/^d/, 'Day ')} · ${s.start != null ? `${hhmm(s.start)} ` : ''}${s.name}`;
	const out = [];
	for (const [rid, v] of Object.entries(records || {})) {
		const [kind, ...rest] = rid.split(':');
		const id = rest.join(':');
		if (kind === 'skip' && v && !newKeys.has(id)) {
			const was = oldStop(id);
			out.push(
				was
					? `${label(was.day, was)}: the group skipped it, and this build changes its time, name or place, so it comes back on every phone`
					: `a stop the group skipped (${id}) isn't in this build as written: it comes back on every phone if it's still in the plan`,
			);
		}
		if (kind === 'shift' && Array.isArray(v) && OLD) {
			const dayId = Object.keys(NEW).find((k) => NEW[k].date === id) || Object.keys(OLD).find((k) => OLD[k].date === id);
			if (!dayId) continue;
			for (const p of v) {
				const before = (OLD[dayId] ? OLD[dayId].stops : []).find((s) => s.start === p.from);
				const after = (NEW[dayId] ? NEW[dayId].stops : []).find((s) => s.start === p.from);
				if (before && (!after || after.key !== before.key))
					out.push(
						`${label(dayId, before)}: the group moved the day by ${p.min > 0 ? '+' : ''}${p.min} min from here, and this build changes this stop`,
					);
			}
		}
		if (kind === 'stop' && v && OLD && OLD[v.day]) {
			const t = startOf(v.t);
			if (t == null) continue;
			const plan = OLD[v.day].stops.filter((s) => s.start != null);
			const prev = [...plan].reverse().find((s) => s.start <= t);
			const next = plan.find((s) => s.start > t);
			const gone = [prev, next].filter((s) => s && !newKeys.has(s.key));
			for (const s of gone)
				out.push(`${label(v.day, s)}: the group added "${v.name || 'a stop'}" at ${v.t} beside it, and this build changes this stop`);
		}
	}
	return [...new Set(out)].sort();
}

/**
 * the group's records for a token trip ({ record id: value }), read and opened with its key; null with a reason when
 * there's nothing to read (no sync, device approval, the database out of reach)
 */
export async function groupRecords(sync, { fetch: f = fetch } = {}) {
	if (!sync) return { records: null, why: 'no group sync' };
	if (sync.approval === true) return { records: null, why: 'the trip uses device approval: its records open only to a signed-in device' };
	try {
		const r = await f(`${String(sync.url).replace(/\/$/, '')}/trips/${sync.trip}/r.json`);
		if (!r.ok) return { records: null, why: `the database answered ${r.status}` };
		const keys = await recordKeys(sync.syncKey);
		const out = {};
		for (const [hid, rec] of Object.entries((await r.json()) || {})) {
			const got = await openRecord(keys, sync.trip, hid, rec, cleanRecord);
			if (got) out[got[0]] = got[1].v;
		}
		return { records: out };
	} catch {
		// never the error's own words: they can carry the database path, which holds the trip's id
		return { records: null, why: 'the database is out of reach' };
	}
}
