// What the page learned since the trip's data was written, as it shows it (ADR-20261129-autopilot): the autopilot's
// notices (notices.json: a place closed, its hours that day, or a short line), the official weather warnings in force
// (warnings.json) and the forecast's snow and wind. Pure: no imports, no DOM, no trip globals.

const KINDS = new Set(['closed', 'hours', 'notice']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const pair = (v) => Array.isArray(v) && v.length === 2 && v.every((s) => typeof s === 'string' && s.trim() !== '');

/** a notice the page can show: a known kind, a place, a date, and its words in both languages */
export const usable = (n) =>
	!!n && typeof n === 'object' && KINDS.has(n.kind) && typeof n.place === 'string' && DATE.test(n.date || '') && pair(n.text);

/** the owner's own word (the business, its official account or the tourist board), not a report from someone else */
export const confirmed = (n) => !!n && n.owner === true;

/**
 * what a notice does on the page: 'closed' (the shut state, which the build already folded into closed_dates) and
 * 'hours' (that day's hours) only on the owner's word; anything else is a short 'line' under the place, softer while
 * it's unconfirmed
 */
export function role(n) {
	if (confirmed(n) && n.kind === 'closed') return 'closed';
	if (confirmed(n) && n.kind === 'hours' && pair(n.hours)) return 'hours';
	return 'line';
}

/**
 * the notices for one place (a PLACES key, or a food option's name_trad) on one date, or on every date when `date` is
 * null: the owner's word first, then by date, then by id, so the line a stop shows is the surest one
 */
export function forPlace(notices, place, date = null) {
	if (!place || !Array.isArray(notices)) return [];
	return notices
		.filter((n) => usable(n) && n.place === place && (date == null || n.date === date))
		.sort(
			(a, b) => Number(confirmed(b)) - Number(confirmed(a)) || a.date.localeCompare(b.date) || String(a.id || '').localeCompare(String(b.id || '')),
		);
}

/** a link the page may open: http or https only (a notice's source comes from a page an agent read) */
export const safeHref = (url) => (typeof url === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(url) ? url : '');

/** a link's host, for its label ("tenki.jp", "example.org"); '' for anything safeHref refuses */
export function host(url) {
	const m = /^https?:\/\/(?:www\.)?([^/:?#\s]+)/i.exec(safeHref(url));
	return m ? m[1].toLowerCase() : '';
}

/** a warning's levels, weakest first: the strongest in force sets the banner's emphasis */
export const LEVELS = ['advisory', 'warning', 'emergency'];
const rank = (lv) => Math.max(0, LEVELS.indexOf(lv));

/** minutes from a check to now, both { date, mins } on the trip's clock */
const minutesSince = (then, now) => {
	const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
	return (day(now.date) - day(then.date)) * 1440 + now.mins - then.mins;
};

/** a check older than this many hours says nothing about now: a warning lifted since may still be in the file */
export const WARN_MAX_AGE_H = 24;

/**
 * the official warnings in force at a day's forecast spot, for the banner by that day's weather: only on today (`day`
 * is the day viewed, `now` and `checked` are { date, mins } on the trip's clock), only while the check is under
 * WARN_MAX_AGE_H hours old (either way: a clock set back to plan the day reads the same file), strongest first.
 * Returns { list: [{ code, zh, ja, en, level }], level } or null when nothing is drawn
 */
export function warningsFor(warnings, spot, { day, now, checked, maxAgeH = WARN_MAX_AGE_H } = {}) {
	if (!warnings || !warnings.spots || !spot || !now || !checked || day !== now.date) return null;
	if (!DATE.test(now.date || '') || !DATE.test(checked.date || '')) return null;
	if (Math.abs(minutesSince(checked, now)) > maxAgeH * 60) return null;
	const raw = Array.isArray(warnings.spots[spot]) ? warnings.spots[spot] : [];
	const seen = new Set();
	const list = [];
	for (const w of raw) {
		const key = w && (w.code || w.en || w.zh);
		if (!key || !(w.zh || w.en) || seen.has(key)) continue; // the same warning twice is said once
		seen.add(key);
		list.push({ ...w, level: LEVELS.includes(w.level) ? w.level : 'advisory' });
	}
	list.sort((a, b) => rank(b.level) - rank(a.level));
	return list.length ? { list, level: list[0].level } : null;
}

/**
 * how old the forecast is, for the weather line: `checked` and `now` are { date, mins } on the trip's clock (`mins`
 * null when only the date is known). { when: 'today', mins } on the day it was checked, { when: 'yesterday' } the day
 * after, { when: 'date', date } before that, and null with nothing to say (no check, or a check after `now`, as when
 * planning ahead on a clock set back)
 */
export function forecastAge(checked, now) {
	if (!checked || !now || !DATE.test(checked.date || '') || !DATE.test(now.date || '')) return null;
	const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
	const gap = day(now.date) - day(checked.date);
	if (gap < 0) return null;
	if (gap === 0) return Number.isFinite(checked.mins) ? { when: 'today', mins: checked.mins } : { when: 'today', mins: null };
	return gap === 1 ? { when: 'yesterday' } : { when: 'date', date: checked.date };
}

/** snow (cm in the day) from this much, and wind (its strongest, m/s) from this much, are worth a word on the weather line */
export const SNOW_MIN = 1;
export const WIND_MIN = 8;

/** a day's forecast extras worth a word: { snow, wind }, each a whole number or null below its threshold */
export function wxExtras(f) {
	const n = (v, min) => (typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.round(v) : null);
	return { snow: f ? n(f.snow, SNOW_MIN) : null, wind: f ? n(f.wind, WIND_MIN) : null };
}

/** a source's name as it is credited: Open-Meteo by its own spelling, any other as the forecast names it */
export const sourceName = (s) => (!s || /^open-?meteo$/i.test(s) ? 'Open-Meteo' : String(s));

/**
 * who a spot-day's forecast comes from: a day laid over by another source (`src`, written with the forecast's top-level
 * `source`) is credited to that source, every other day to Open-Meteo, the refresh's own
 */
export function daySource(fc, f) {
	if (f && f.src) return sourceName(fc && fc.source && !/^open-?meteo$/i.test(fc.source) ? fc.source : f.src);
	return sourceName(null);
}

/** every source the forecast's days use, the one laid over first: what the Weather view credits */
export function sources(fc) {
	const out = new Set();
	for (const spots of Object.values((fc && fc.days) || {}))
		for (const f of Object.values(spots || {})) if (f && typeof f === 'object') out.add(daySource(fc, f));
	return [...out].sort((a, b) => Number(a === 'Open-Meteo') - Number(b === 'Open-Meteo'));
}

/** the [place, date] pairs a set of notices closes: a closed notice on the owner's word (the build and the page fold these) */
export const closedPairs = (notices) =>
	(notices || []).filter((n) => n && n.kind === 'closed' && n.owner === true && DATE.test(n.date || '') && n.place).map((n) => [n.place, n.date]);

/** a check time as milliseconds: an ISO time, or a date (its start, UTC); 0 when there's none */
const when = (s) => {
	const t = Date.parse(DATE.test(s || '') ? `${s}T00:00:00Z` : s || '');
	return Number.isFinite(t) ? t : 0;
};

/**
 * The page's forecast, warnings and notices once the autopilot's live records are laid over what the page was built with
 * (ADR-20261129-live-trip-data). built = { forecast, warnings, notices } (window.FORECAST, WARNINGS, NOTICES); live =
 * { record id: value } as group sync keeps them (a cleared notice is null). The newer check wins, per record:
 *  - the forecast: fcat's check against the built one's (its `at`, else its date); the live days lie over the built ones;
 *  - the warnings: warn's check against the built one's;
 *  - a notice: by id, the live one unless the built one was checked later; a cleared one hides the built one.
 */
export function withLive(built, live) {
	const b = built || {};
	const L = live && typeof live === 'object' ? live : {};
	let forecast = b.forecast || null;
	const fcat = L.fcat;
	if (fcat && when(fcat.at || fcat.checked) > when(forecast && (forecast.at || forecast.checked))) {
		const days = { ...((forecast && forecast.days) || {}) };
		for (const [rid, v] of Object.entries(L)) if (rid.startsWith('fc:') && v) days[rid.slice(3)] = v;
		forecast = { checked: fcat.checked, at: fcat.at || null, source: fcat.source || '', days };
	}
	let warnings = b.warnings || null;
	if (L.warn && when(L.warn.checked) > when(warnings && warnings.checked)) warnings = L.warn;
	const byId = new Map((b.notices || []).filter((n) => n && n.id).map((n) => [n.id, n]));
	const loose = (b.notices || []).filter((n) => n && !n.id);
	for (const [rid, v] of Object.entries(L)) {
		if (!rid.startsWith('ntc:')) continue;
		const id = rid.slice(4);
		const old = byId.get(id);
		if (v === null) byId.delete(id);
		else if (!old || when(v.checked) >= when(old.checked)) byId.set(id, v);
	}
	return { forecast, warnings, notices: [...loose, ...byId.values()].filter(usable) };
}
