// trips/<slug>/notices.json: what the autopilot learned since the trip's data was written (ADR-20261129-autopilot).
//   { "updated": "<ISO time>", "notices": [ {
//       "id": "<stable id>", "date": "YYYY-MM-DD", "place": "<PLACES key or a food slot's name_trad>",
//       "kind": "closed" | "hours" | "notice", "text": [zh, en], "hours": [zh, en] (kind hours only),
//       "source": "https://…", "owner": true (the business, its official account or the tourist board said so),
//       "checked": "YYYY-MM-DD", "by": "agent" | "status" } ] }
// The agent's limits are enforced here, not trusted: only these kinds, a source on every notice, and closing a place
// or changing its hours only on the owner's word. Anything else is dropped and reported.

const KINDS = new Set(['closed', 'hours', 'notice']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const pair = (v) => Array.isArray(v) && v.length === 2 && v.every((s) => typeof s === 'string' && s.trim() && s.length <= 300);

/** the notices that keep the rules, and why each other one was dropped */
export function validNotices(list, { placeKeys, tripDates }) {
	const kept = [];
	const dropped = [];
	for (const n of Array.isArray(list) ? list : []) {
		const why =
			(!n || typeof n !== 'object' ? 'not an object' : null) ||
			(!KINDS.has(n.kind) ? `kind ${n.kind} isn't closed, hours or notice` : null) ||
			(!DATE.test(n.date || '') || !tripDates.includes(n.date) ? `date ${n.date} isn't a trip date` : null) ||
			(!placeKeys.has(n.place) ? `place ${n.place} isn't in the trip` : null) ||
			(!pair(n.text) ? 'text must be [zh, en], each under 300 characters' : null) ||
			(!/^https?:\/\//.test(n.source || '') ? 'no source link' : null) ||
			(!DATE.test(n.checked || '') ? 'no checked date' : null) ||
			((n.kind === 'closed' || n.kind === 'hours') && n.owner !== true ? `${n.kind} needs the owner's own word (owner: true)` : null) ||
			(n.kind === 'hours' && !pair(n.hours) ? 'hours must be [zh, en]' : null);
		if (why) dropped.push({ id: n && n.id, why });
		else kept.push({ ...n, id: n.id || `${n.by || 'agent'}:${n.place}:${n.date}:${n.kind}` });
	}
	return { kept, dropped };
}

/** status notices replace the same place-and-day's earlier status notice; agent notices stay as the agent left them */
export function mergeNotices(agentNotices, statusNotices) {
	const byId = new Map();
	for (const n of agentNotices) byId.set(n.id, n);
	for (const n of statusNotices) byId.set(n.id, n);
	return [...byId.values()].sort((a, b) => (a.date + a.place + a.id).localeCompare(b.date + b.place + b.id));
}

/** a stable fingerprint of the notices, for "did anything change?" (the checked date alone is no change) */
export function noticesKey(list) {
	return (list || [])
		.map(({ checked: _c, ...n }) => JSON.stringify(n))
		.sort()
		.join('\n');
}
