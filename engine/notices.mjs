// The autopilot's notices at build time (ADR-20261129-autopilot): a place closed on a date folds into the closed_dates
// the page already honours (a food option drops out of that day's list, a stop shows as shut); every notice also ships
// to the page as window.NOTICES for the notice line, and JMA's warnings as window.WARNINGS.

/**
 * fold `closed` notices into extra.food[].closed_dates and geo.places[key].closed_dates. Returns the [place, date] pairs
 * a notice added (not those the data already had), which ship as window.NOTICE_FOLDS: a phone that later hears a notice
 * was cleared takes back only what a notice put there (ADR-20261129-live-trip-data)
 */
export function applyNotices(notices, extra, geo) {
	const added = [];
	const add = (obj, place, date) => {
		if ((obj.closed_dates || []).includes(date)) return;
		obj.closed_dates = [...(obj.closed_dates || []), date].sort();
		if (!added.some(([p, d]) => p === place && d === date)) added.push([place, date]);
	};
	for (const nt of notices || []) {
		if (nt.kind !== 'closed' || nt.owner !== true) continue;
		const food = (extra?.food || []).filter((f) => f.name_trad === nt.place);
		for (const f of food) add(f, nt.place, nt.date);
		const place = geo?.places?.[nt.place];
		if (place) add(place, nt.place, nt.date);
	}
	return added;
}
