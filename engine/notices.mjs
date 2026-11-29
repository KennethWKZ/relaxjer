// The autopilot's notices at build time (ADR-20261129-autopilot): a place closed on a date folds into the closed_dates
// the page already honours (a food option drops out of that day's list, a stop shows as shut); every notice also ships
// to the page as window.NOTICES for the notice line, and JMA's warnings as window.WARNINGS.

/**
 * fold `closed` notices into extra.food[].closed_dates and geo.places[key].closed_dates. Returns [place, date, where]
 * for each date a notice added, `where` naming which of them it went into ('food', 'geo'; not where the data already
 * had it). They ship as window.NOTICE_FOLDS: a phone that later hears a notice was cleared takes back only what a
 * notice put there, from only those (ADR-20261129-live-trip-data)
 */
export function applyNotices(notices, extra, geo) {
	const added = [];
	const add = (obj, place, date, where) => {
		if ((obj.closed_dates || []).includes(date)) return;
		obj.closed_dates = [...(obj.closed_dates || []), date].sort();
		let fold = added.find(([p, d]) => p === place && d === date);
		if (!fold) added.push((fold = [place, date, []]));
		if (!fold[2].includes(where)) fold[2].push(where);
	};
	for (const nt of notices || []) {
		if (nt.kind !== 'closed' || nt.owner !== true) continue;
		const food = (extra?.food || []).filter((f) => f.name_trad === nt.place);
		for (const f of food) add(f, nt.place, nt.date, 'food');
		const place = geo?.places?.[nt.place];
		if (place) add(place, nt.place, nt.date, 'geo');
	}
	return added;
}
