// The autopilot's notices at build time (ADR-20261129-autopilot): a place closed on a date folds into the closed_dates
// the page already honours (a food option drops out of that day's list, a stop shows as shut); every notice also ships
// to the page as window.NOTICES for the notice line, and JMA's warnings as window.WARNINGS.

/** fold `closed` notices into extra.food[].closed_dates and geo.places[key].closed_dates; returns how many applied */
export function applyNotices(notices, extra, geo) {
	let n = 0;
	const add = (obj, date) => {
		obj.closed_dates = [...new Set([...(obj.closed_dates || []), date])].sort();
		n++;
	};
	for (const nt of notices || []) {
		if (nt.kind !== 'closed' || nt.owner !== true) continue;
		const food = (extra?.food || []).filter((f) => f.name_trad === nt.place);
		for (const f of food) add(f, nt.date);
		const place = geo?.places?.[nt.place];
		if (place) add(place, nt.date);
	}
	return n;
}
