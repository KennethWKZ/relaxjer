// Timeline rules. Pure; times are minutes after midnight. Wrapped as `Plan` inside the page script.
//  - Fixed items (flights, a show, a pickup, checkout) never move.
//  - Flight-tied items (`rel`) follow the flight: offsets after landing, or before take-off.
//  - A push-back ("running late") moves a stop only when no fixed item sits between the push's start and the stop.

/** a take-off time as minutes from the departure day's midnight: an after-midnight flight counts as the next day */
export const depMinutes = (dep) => (dep < 12 * 60 ? dep + 1440 : dep);

/**
 * A flight-tied item's start and end in minutes. arr = landing, dep = take-off (from depMinutes); lastDay = the item
 * is on the day of an after-midnight take-off, so its clock starts a day later.
 */
export function relMinutes(rel, arr, dep, lastDay) {
	const base = rel.arr ? arr : dep - (lastDay ? 1440 : 0);
	const o = rel.arr || rel.dep;
	let a = o[0] == null ? null : base + o[0];
	const b = o[1] == null ? null : base + o[1];
	if (a != null && rel.min != null) a = Math.max(a, rel.min);
	return { a, b };
}

/** minutes a planned start s0 moves: every push that begins at or before it, with no fixed start in between */
export function shiftAt(fixedStarts, s0, pushes) {
	if (s0 == null || !pushes.length) return 0;
	return pushes.reduce((m, g) => (g.from <= s0 && !fixedStarts.some((f) => f > g.from && f <= s0) ? m + g.min : m), 0);
}

/**
 * Where an added stop at minute m goes among a day's rows ({ s, e }: start and end minutes, null when the row has no
 * clock time, like "Evening: back to the hotel"). It goes before the first row that starts after m. A row with no
 * time starts when the row before it ends; one after the day's last timed row closes the day and stays last.
 */
export function slotFor(rows, m) {
	const t = minuteOn(rows, m);
	const at = effectiveRows(rows).findIndex((r) => (r.closes ? Infinity : r.s) != null && (r.closes ? Infinity : r.s) > t);
	return at < 0 ? rows.length : at;
}

/**
 * The time "+" under a stop suggests, so the new stop lands right after it: the stop's end (else its start + 60, else
 * 30 min before the next), on a quarter hour, kept before the next row's start (next) and after the stop's own
 * (start). Minutes, or null when nothing around it has a time.
 */
export function gapTime(start, end, next) {
	let t = end != null ? end : start != null ? start + 60 : next != null ? next - 30 : null;
	if (t == null) return null;
	t = Math.ceil(t / 15) * 15;
	if (next != null && t >= next) {
		const lo = start != null ? start : next - 60;
		t = next - 15 > lo ? next - 15 : Math.floor((lo + next) / 2);
	}
	return Math.max(0, Math.min(t, 23 * 60 + 45));
}

/**
 * A day's rows on one clock: a start more than 6 h before the one above it is after midnight (+24 h), like the last
 * day's 00:45 flight after a 21:00 check-in; an end before its start is the next morning too. rows = [{ s, e }].
 */
export function onOneClock(rows) {
	let prev = null;
	let add = 0;
	return rows.map((r) => {
		if (r.s == null) return { ...r };
		if (prev != null && r.s + add < prev - 360) add += 1440;
		const s = r.s + add;
		let e = r.e != null ? r.e + add : null;
		if (e != null && e < s) e += 1440;
		prev = s;
		return { ...r, s, e };
	});
}

/** a time m on a day's clock: more than 6 h before the day's first start is after midnight */
export function minuteOn(rows, m) {
	const first = rows.find((r) => r.s != null);
	return first && m != null && m < first.s - 360 ? m + 1440 : m;
}

/**
 * A day's rows with the start each one counts as (on one clock): its own, or for a row with no time the end of the timed row before
 * it; a row after the day's last timed row closes the day (closes: true). rows = [{ s, e }].
 */
export function effectiveRows(rows) {
	const lastTimed = rows.reduce((k, r, i) => (r.s != null ? i : k), -1);
	let end = null;
	return onOneClock(rows).map((r, i) => {
		const out = { s: r.s != null ? r.s : end, e: r.s != null ? r.e : null, closes: lastTimed >= 0 && i > lastTimed };
		if (r.s != null) end = r.e != null ? r.e : r.s;
		return out;
	});
}

/**
 * Which rows can take a stop right after them ("+" under the stop): not the row that closes the day, and not a row
 * with no length when the next one starts at the same minute (10:30 Arrive, then 10:30–12:15 Old Street): there's no
 * time between them, so the next row's "+" is the one to use. rows = [{ s, e }]; returns [true | false].
 */
export function roomAfter(rows) {
	const eff = effectiveRows(rows);
	return eff.map((r, i) => {
		if (r.closes) return false;
		const next = eff[i + 1];
		return !(next && next.s != null && r.s != null && next.s <= r.s && (r.e == null || r.e <= r.s));
	});
}

/** the stored moves for a day that are valid ({ from, min }): a push back is min > 0, a pull earlier after a skipped stop
 *  min < 0 (ADR-20261128-skip-planned-stops); a move of 0 or not a number is dropped */
export const validPushes = (list) =>
	Array.isArray(list) ? list.filter((x) => x && x.from != null && typeof x.min === 'number' && Number.isFinite(x.min) && x.min !== 0) : [];

/** the fixed item an added stop at minute m runs into: from 45 min before it until its end (or 30 min after start) */
export function nearFixed(m, fixed) {
	return fixed.find((x) => m >= x.s - 45 && m <= (x.e != null ? x.e : x.s + 30)) || null;
}

/**
 * Which day does what, read from the trip itself (any number of days, ids d1…dN):
 *   arrive: the first day
 *   leave:  the day the group leaves the hotel for the airport: the evening before an after-midnight take-off (before
 *           12:00), else the flight's own day
 *   flight: a day after `leave` that holds only that early take-off (no stops to add), else null
 *   free:   the day marked `freeFrom` (its free time gets the ideas list), else the leave day
 */
export function dayRoles(days, ret) {
	const [h, m] = String(ret.dep).split(':').map(Number);
	const eve = h * 60 + m < 12 * 60 ? new Date(Date.parse(ret.date) - 864e5).toISOString().slice(0, 10) : ret.date;
	const leave = (days.find((d) => d.date === eve) || days[days.length - 1]).id;
	const flight = (days.find((d) => d.date === ret.date && d.id !== leave) || {}).id || null;
	const free = (days.find((d) => d.freeFrom) || days.find((d) => d.id === leave)).id;
	return { arrive: days[0].id, leave, flight, free };
}

/**
 * The prefix a trip's page stores its state under (checklist, added stops, language…): TRIP.storageKey, else one per
 * trip start date, so two trips opened from the same site never share state.
 */
export const storeKey = (trip) => trip.storageKey || `rj.${trip.start}.`;

/**
 * Each day's hotel (place id): one hotel for the whole trip (TRIP.hotel, default 'hotel'), or DAYS[i].hotel from the
 * night the group moves; a day without one keeps the night before's. → { d1: 'hotel', d2: 'hotel', d3: 'onsen', … }
 */
export function hotelsByDay(days, tripHotel) {
	let h = tripHotel || 'hotel';
	return Object.fromEntries(days.map((d) => [d.id, (h = d.hotel || h)]));
}

/**
 * Does an added stop's time work with getting there and getting on (the add sheet's "Getting there" check)?
 * at: the stop's time; from: { start, end } of where the group is before it (null: nothing timed before); go and
 * onward: { walk, taxi, mrt } minutes there and to the next timed row (a mode is null when it doesn't apply); next:
 * that row's start, null for none. A stop set during the row before (a shop in the middle of an afternoon there) is
 * reached from that row's start; one after it, from its end. Times in minutes. Returns { best: { mode, min },
 * earliest, short (minutes too few to get there, over 5), onBest, leaveBy (to make the next row), tight (true when the next
 * row can't be made even leaving at once) }.
 */
export function legCheck({ at, from, go, next, onward }) {
	const fastest = (m) =>
		m
			? Object.entries(m)
					.filter(([, v]) => v != null && Number.isFinite(v))
					.map(([mode, v]) => ({ mode, min: Math.max(1, Math.round(v)) }))
					.sort((a, b) => a.min - b.min)[0] || null
			: null;
	const best = fastest(go);
	const depart = from ? (from.end != null && at >= from.start && at < from.end ? from.start : (from.end ?? from.start)) : null;
	const earliest = best && depart != null ? depart + best.min : null;
	const short = earliest != null && at < earliest - 5 ? earliest - at : 0; // a few minutes either way isn't worth a word
	const onBest = fastest(onward);
	const leaveBy = onBest && next != null ? next - onBest.min : null;
	return { best, earliest, short, onBest, leaveBy, tight: leaveBy != null && leaveBy < Math.max(at, earliest ?? at) };
}

/**
 * The key prefix a route's legs are stored under in geo.json `legs`: the day's id for the day's own route (`d3:0`,
 * `d3:1`…), and `<day>:<k>` for a decide option's (`d3:b:0`…). The data refresh writes the same keys (pipeline/lib/trip.py).
 */
export const legScope = (day, k) => (k == null ? day : `${day}:${k}`);

/**
 * A route leg's stored times (geo.json legs["<day>:<i>"], or legs["<day>:<k>:<i>"] for a decide option's route, written by the data refresh) for the leg the day has now, only
 * while a stored leg of that day still joins the same two places the same way. One stored at another position counts
 * too, so removing or adding a stop earlier in the day keeps the later legs' times. A leg the day didn't have at the
 * refresh shows no time until the next one, never another leg's. A leg stored before the refresh recorded its ends (no
 * `from`) is taken as it is, at its own position only. A leg Google can't time (a train in Japan) shows the minutes the
 * trip gives it, the number at the end of the route leg (`[from, to, mode, 'HH:MM'?, minutes?]`), as `{ min, own: true }`.
 * `scope` is the day's id for the day's own route, or `legScope(day, k)` for a decide option's (ADR-20261127-decide-option-route):
 * the fallback only reads keys of that scope followed by a bare leg number, so a day never takes an option's leg, nor
 * an option the day's or another option's.
 */
export function storedLeg(legs, scope, i, [from, to, mode, ...rest]) {
	const same = (t) => t.from === from && t.to === to && t.mode === mode;
	const t = legs && legs[`${scope}:${i}`];
	if (t && (t.from == null || same(t))) return t;
	const pre = `${scope}:`;
	for (const [k, o] of Object.entries(legs || {})) if (k.startsWith(pre) && /^\d+$/.test(k.slice(pre.length)) && o.from != null && same(o)) return o;
	const own = rest.find((x) => typeof x === 'number');
	return own > 0 ? { min: own, own: true } : null;
}

/** a day's one-line name when its data gives none (days[].short; ADR-20261128-progressive-disclosure): the first place
 *  of its title's route and how many there are, never a word cut in half: "小樽运河等3处", "Otaru Canal +2 more". A title
 *  with no route is its own name */
export function shortFromTitle(title, lang) {
	const t = String(title || '').trim();
	const parts = t
		.split(/\s*→\s*/)
		.map((x) => x.trim())
		.filter(Boolean);
	if (parts.length < 2) return t;
	return lang === 'en' ? `${parts[0]} +${parts.length - 1} more` : `${parts[0]}等${parts.length}处`;
}

/** a repeated hint (the location ask, the header's Install; ADR-20261128-progressive-disclosure): in full the first
 *  time this phone shows it, one line on every later page view, and never again once dismissed. `seen` is what the phone
 *  keeps for it ('seen', 'gone' or nothing); `fullNow` that it already showed in full in this page view, so a redraw a
 *  minute later doesn't shrink it under the reader's eyes */
export function hintForm(seen, fullNow) {
	if (seen === 'gone') return 'gone';
	return !seen || fullNow ? 'full' : 'line';
}

/** the kinds a stop can be drawn as on its string (DAYS[].schedule[].icon, ADR-20261128-progressive-disclosure): each an
 *  icon the page has. The page reads the kind from the stop when the data names none */
export const stopKinds = ['food', 'train', 'bus', 'car', 'van', 'walk', 'bike', 'plane', 'bed', 'bag', 'sight', 'ticket', 'coffee', 'star'];

// words of the page's own two languages, never a place's name. A ride names its vehicle (地铁, taxi) or says how it goes
// (搭, 坐, take, leave for). A meal never matches a bare 饭: 饭店 is a hotel. A move (到, 回, to, back) reads as a ride
// only after the meal and the hotel, and a bare "go" (去) says nothing: 去吃饭 is a meal, 回饭店休息 the hotel
const VEHICLES = [
	['train', /地铁|电车|列车|火车|高铁|轻轨|\btrain\b|\bmetro\b|\bsubway\b|\btram\b|\bexpress\b/i],
	['bus', /巴士|公交|公车|大巴|客运|\bbus\b|\bcoach\b|\bshuttle\b/i],
	['car', /出租车|计程车|的士|打车|叫车|包车|开车|自驾|\btaxi\b|\bcab\b|\bcharter\b|\bdrive\b/i],
	['bike', /骑车|单车|自行车|\bbike\b|\bcycl/i],
];
const RIDE_RE = /搭|坐|乘|转乘|前往|出发|返回|接送|\bride\b|\btake\b|\btransfer\b|\bcatch\b|\bhead (?:to|back)\b|\bleave for\b/i;
const MEAL_RE = /餐|[早午晚吃便盒]饭|饭局|吃|夜市|小吃|breakfast|brunch|lunch|dinner|supper|meal|\beat\b|food|market/i;
const WALK_RE = /散步|走走|步行|walk|stroll/i;
const MOVE_RE = /到|回|往|\bto\b|\bback\b/i;
const SHOP_RE = /购物|买|逛街|shop/i;

/** a stop's kind, read from its words when the data names none (Plan.stopKinds, plus 'route' for a ride that names no
 *  vehicle on a leg the day's route doesn't ride). `zh` / `en` are its what; `terminal` that its place is an airport
 *  terminal and `booked` that it is fixed or tied to a flight; `hotel` that its place is the group's hotel; `mealHere`
 *  that the day's mealAt names it; `rideMode` the kind of the day's leg (not on foot) that reaches or leaves its place,
 *  else null; `metro` the city's own [zh, en] name for its metro (the pack's "捷运" / "MRT"). A ride is read before a
 *  meal or the hotel, so "taxi back to the hotel" is a ride and "lunch at the hotel" a meal */
export function stopKind(zh, en, { terminal = false, booked = false, hotel = false, mealHere = false, rideMode = null, metro = null } = {}) {
	const z = String(zh || '');
	const e = String(en || '');
	const has = (re) => re.test(z) || re.test(e);
	if (terminal && booked) return 'plane';
	if (metro && ((metro[0] && z.includes(metro[0])) || (metro[1] && new RegExp(`\\b${metro[1].replace(/\W/g, '\\$&')}\\b`, 'i').test(e))))
		return 'train';
	const named = VEHICLES.find(([, re]) => has(re));
	if (named) return named[0];
	if (has(RIDE_RE)) return rideMode || 'route';
	if (has(MEAL_RE)) return 'food';
	if (hotel) return 'bed';
	if (mealHere) return 'food';
	if (has(WALK_RE)) return 'walk';
	if (has(MOVE_RE)) return rideMode || 'route';
	if (has(SHOP_RE)) return 'bag';
	return 'sight';
}

/* ── skipping a planned stop (ADR-20261128-skip-planned-stops) ── */

// FNV-1a, 32 bits, in base 36: a short, stable fingerprint of a stop as the data writes it
const fnv = (s) => {
	let h = 0x811c9dc5;
	for (const c of String(s)) {
		h ^= c.codePointAt(0);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h.toString(36);
};
const side = (x, i) => (Array.isArray(x) ? String(x[i] ?? '') : String(x ?? ''));

/**
 * Each planned stop's key, for a skip: its day and a fingerprint of its planned time, its name (both languages) and its
 * place, as the data writes them (before a flight change or a push-back moves a time). A planner who republishes with
 * that stop changed leaves an old skip on nothing, never on another stop; two stops written the same in one day get
 * -2, -3… → ['d3-1x9k2a', …], one per `day.schedule` row.
 */
export function stopKeys(day) {
	const seen = new Map();
	return (day.schedule || []).map((it) => {
		const base = `${day.id}-${fnv([side(it.t, 0), side(it.t, 1), side(it.what, 0), side(it.what, 1), it.place || ''].join('|'))}`;
		const n = (seen.get(base) || 0) + 1;
		seen.set(base, n);
		return n > 1 ? `${base}-${n}` : base;
	});
}
/** the shape of a skip's key: a day id, its fingerprint, and the -N of a repeated stop */
export const SKIP_KEY = /^d\d{1,3}-[a-z0-9]{1,8}(?:-\d{1,2})?$/;

/**
 * Can the group skip this planned stop? Every stop can, except what the trip can't do without: a flight and the
 * lodging. Not skippable:
 *  - a stop that follows a flight (`rel`): landing, immigration and bags, leaving for the airport, check-in;
 *  - a stop at an airport terminal (`terminals`: AIRPORT.terminals[].place);
 *  - a stop at one of the trip's hotels (`hotels`: TRIP.hotel and every DAYS[i].hotel): check-in, check-out, back to the
 *    hotel, a pickup at its door, breakfast there; it's where the group sleeps and keeps its bags;
 *  - a stop whose kind is a flight or a bed (`icon: 'plane' | 'bed'`), so a planner marks one with no place;
 *  - every row of the day that holds only the flight home (`flightDay`).
 * The page doesn't read the stop's words: "back to the hotel" with no place is skippable unless its `icon` says bed.
 */
export function skippable(it, { hotels = [], terminals = [], flightDay = false } = {}) {
	if (!it || flightDay || it.rel) return false;
	if (it.icon === 'plane' || it.icon === 'bed') return false;
	if (it.place && (hotels.includes(it.place) || terminals.includes(it.place))) return false;
	return true;
}

/** is a place shut on a date? The data refresh writes the trip dates it's closed (geo.json places[id].closed_dates) */
export const closedOn = (geoPlace, date) => !!(geoPlace && date && Array.isArray(geoPlace.closed_dates) && geoPlace.closed_dates.includes(date));

/**
 * After a stop is skipped, how much earlier the stops after it could start: a suggestion the group taps or doesn't,
 * never a move by itself. rows = the day's rows in order on one clock ({ s, e, fixed, skip, still }: start and end as
 * they stand now, a fixed time, skipped, `still` for a row that never moves: a flight-tied one or a numbered step);
 * i = the skipped row; now = minutes now when the day is today, else null.
 * The next row the group still goes to moves to about when the skipped one began: by the skipped row's length, or to its
 * start when it has no end, but never before the row before it ends, never into the past, at most 3 h, in whole
 * 5 minutes. Returns { at: that row's index, min } or null: nothing after it, the next is fixed (a fixed time never
 * moves) or flight-tied, or less than 10 minutes to gain.
 */
export function pullEarlier(rows, i, now = null) {
	const sk = rows[i];
	if (!sk || sk.s == null) return null;
	const at = rows.findIndex((r, k) => k > i && !r.skip && r.s != null);
	if (at < 0) return null;
	const next = rows[at];
	if (next.fixed || next.still || next.s <= sk.s) return null;
	let min = (sk.e != null && sk.e > sk.s ? Math.min(sk.e, next.s) : next.s) - sk.s;
	const prev = rows
		.slice(0, i)
		.reverse()
		.find((r) => !r.skip && r.s != null);
	if (prev) min = Math.min(min, next.s - (prev.e != null && prev.e > prev.s ? prev.e : prev.s));
	if (now != null) min = Math.min(min, next.s - now);
	min = Math.floor(Math.min(min, 180) / 5) * 5;
	return min >= 10 ? { at, min } : null;
}

/**
 * A day's route without the places the group skips (gone: a Set of place ids every stop of that day at which is
 * skipped): the legs a→b and b→c become one leg a→c, by the way of the first leg that isn't on foot (a ride's the safe
 * guess for a longer way), else on foot. Such a leg is new, so it shows no minutes until the next data refresh
 * (storedLeg). A leg's own minutes and set-off time go with it, since they were for the old way. Returns new legs.
 */
export function routeWithout(legs, gone) {
	if (!Array.isArray(legs) || !gone || !gone.size) return legs;
	const out = [];
	let carry = null; // where the group was before a skipped place ({ from, at: the skipped place, modes }), waiting for where it goes next
	for (const leg of legs) {
		const [a, b, mode] = leg;
		if (carry && a !== carry.at) carry = null; // the route doesn't go on from there: it ends where the group was
		if (carry) {
			const modes = [...carry.modes, mode];
			if (gone.has(b)) {
				carry = { from: carry.from, at: b, modes };
				continue;
			}
			if (carry.from !== b) out.push([carry.from, b, modes.find((m) => m !== 'walking') || 'walking']);
			carry = null;
			continue;
		}
		if (gone.has(a)) continue; // a route that starts at a skipped place starts at the next one
		if (gone.has(b)) {
			carry = { from: a, at: b, modes: [mode] };
			continue;
		}
		out.push(leg);
	}
	return out;
}
